package app

import (
	"context"
	"encoding/json"
	"log/slog"
	"path/filepath"
	"time"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/configcache"
	"era/lab-connector/internal/core/eraapi"
)

// StartRuntimeLoops boots JWT refresh, network ping, heartbeat, and config pull.
// Safe to call once; subsequent calls are no-ops while loopsCtx is live.
func (s *ConnectorService) StartRuntimeLoops() {
	s.mu.Lock()
	if s.loopsCancel != nil {
		s.mu.Unlock()
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	s.loopsCancel = cancel
	s.mu.Unlock()

	_ = s.ensureStore()
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		s.setConnectorStatus(conn.Status, conn.StatusReason)
	}
	_ = s.secretsStore().ClearSession()
	s.RefreshNetworkFlag()
	if sess := s.sessionJWT(); sess != "" {
		s.pollConnectorStatusOnce()
	}
	s.startConnectorPoll(ctx)
	_ = s.RefreshEraConfig()

	go s.loopEvery(ctx, 30*time.Second, func() {
		prev := s.IsOffline()
		s.RefreshNetworkFlag()
		if prev && !s.IsOffline() {
			s.onNetworkRestored()
		}
	})
	go s.loopEvery(ctx, 60*time.Second, func() { s.ReprocessDeferredMatches() })
	go s.loopEvery(ctx, 60*time.Minute, func() { s.tryRefreshSession(false) })
	go s.loopEvery(ctx, 60*time.Second, func() { s.sendHeartbeat() })
	go s.loopEvery(ctx, 5*time.Minute, func() { _ = s.RefreshEraConfig() })
	go s.loopEvery(ctx, 6*time.Hour, func() { s.runUpdateCheck(false) })
	go s.runUpdateCheck(false)
	go s.loopEvery(ctx, time.Hour, func() { s.runUnmatchedMaintenance() })
	s.runUnmatchedMaintenance()
}

func (s *ConnectorService) StopRuntimeLoops() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.loopsCancel != nil {
		s.loopsCancel()
		s.loopsCancel = nil
	}
}

func (s *ConnectorService) loopEvery(ctx context.Context, d time.Duration, fn func()) {
	t := time.NewTicker(d)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			fn()
		}
	}
}

func (s *ConnectorService) tryRefreshSession(forceIfSoon bool) {
	st := s.secretsStore()
	sess, err := st.LoadSession()
	if err != nil || sess.JWT == "" {
		return
	}
	until := time.Until(sess.Exp)
	if until <= 0 {
		_ = st.ClearSession()
		s.auditEvent("session_expired", map[string]string{"reason": "exp"})
		return
	}
	if !forceIfSoon && until < 5*time.Minute {
		return
	}
	if !forceIfSoon && until > 3*time.Hour+30*time.Minute {
		return
	}
	// Refresh when less than 60 min left, or forceIfSoon on startup with >5 min left.
	if !forceIfSoon && until > 60*time.Minute {
		return
	}
	if forceIfSoon && until <= 5*time.Minute {
		return
	}
	client := eraapi.NewStaffClient(s.apiBase(), sess.JWT)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	tok, err := client.RefreshSession(ctx)
	if err != nil {
		if err == eraapi.ErrUnauthorized {
			_ = st.ClearSession()
			s.auditEvent("session_expired", map[string]string{"reason": "401"})
		}
		slog.Warn("session refresh", "err", err)
		return
	}
	exp := time.Now().UTC().Add(4 * time.Hour)
	if e := jwtExp(tok); !e.IsZero() {
		exp = e
	}
	sess.JWT = tok
	sess.Exp = exp
	_ = st.SaveSession(sess)
}

func (s *ConnectorService) sendHeartbeat() {
	conn, err := s.secretsStore().LoadConnector()
	if err != nil || conn.Token == "" {
		return
	}
	s.mu.RLock()
	eraByName := map[string]string{}
	for _, l := range s.captureCfg.Listeners {
		if l.EraDeviceID != "" {
			eraByName[l.Name] = l.EraDeviceID
		}
	}
	devs := []map[string]any{}
	if s.engine != nil {
		for _, d := range s.engine.ListDevices() {
			id := eraByName[d.Name]
			if id == "" {
				id = d.Name
			}
			entry := map[string]any{"id": id, "state": d.Status}
			if d.LastPacketAt != "" {
				entry["lastMessageAt"] = d.LastPacketAt
			}
			if d.LastError != "" {
				entry["lastError"] = d.LastError
			}
			devs = append(devs, entry)
		}
	}
	cfgVer := ""
	if snap, err := configcache.Load(s.dataRoot); err == nil {
		cfgVer = snap.ConfigVersion
	}
	s.mu.RUnlock()
	q := s.QueueSummary().Pending
	payload := map[string]any{
		"appVersion":    s.Version(),
		"version":       s.Version(),
		"devices":       devs,
		"queueDepth":    q,
		"configVersion": cfgVer,
		"updateStatus":  s.UpdateStatusForHeartbeat(),
	}
	client := eraapi.NewMachineClient(s.apiBase(), conn.Token)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.Heartbeat(ctx, payload)
	if err != nil {
		now := time.Now().UTC()
		s.mu.Lock()
		wasDown := s.lastHeartbeatErr != ""
		s.lastHeartbeatErr = err.Error()
		s.lastHeartbeatErrAt = now
		s.mu.Unlock()
		if err == eraapi.ErrRevoked {
			_ = s.secretsStore().ClearConnector()
			s.SetPaired(false)
			s.auditEvent("lab_unpaired", map[string]string{"reason": "revoked"})
		}
		slog.Warn("heartbeat", "err", err)
		s.auditEvent("heartbeat_fail", map[string]string{"err": err.Error()})
		if !wasDown {
			s.appendDiag(now, "ERA", "era_unavailable", err.Error(), "")
		}
		s.appendDiag(now, "ERA", "heartbeat_fail", err.Error(), "")
		return
	}
	s.mu.Lock()
	wasDown := s.lastHeartbeatErr != ""
	s.lastHeartbeatOKAt = time.Now().UTC()
	s.lastHeartbeatErr = ""
	s.lastHeartbeatErrAt = time.Time{}
	s.mu.Unlock()
	if wasDown {
		s.appendDiag(time.Now().UTC(), "ERA", "era_restored", "", "")
	}
	var resp struct {
		ConfigVersion string `json:"configVersion"`
	}
	_ = json.Unmarshal(raw, &resp)
	if resp.ConfigVersion != "" && resp.ConfigVersion != cfgVer {
		_ = s.RefreshEraConfig()
	}
}

// RefreshEraConfigAndApply pulls machine config and applies listener changes.
func (s *ConnectorService) RefreshEraConfigAndApply() ActionResult {
	res := s.RefreshEraConfig()
	if !res.OK {
		return res
	}
	s.applyCachedConfigToEngine()
	return res
}

func (s *ConnectorService) applyCachedConfigToEngine() {
	snap, err := configcache.Load(s.dataRoot)
	if err != nil || len(snap.Raw) == 0 {
		return
	}
	var parsed struct {
		Devices []struct {
			ID       string          `json:"id"`
			Name     string          `json:"name"`
			Vendor   string          `json:"vendor"`
			Model    string          `json:"model"`
			Protocol string          `json:"protocol"`
			SendMode string          `json:"sendMode"`
			Config   json.RawMessage `json:"config"`
		} `json:"devices"`
	}
	if json.Unmarshal(snap.Raw, &parsed) != nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.engine == nil {
		return
	}
	cfg := s.captureCfg
	changed := false
	bindDevices := make([]eraBindDevice, 0, len(parsed.Devices))
	for _, d := range parsed.Devices {
		bindDevices = append(bindDevices, eraBindDevice{
			ID: d.ID, Name: d.Name, Vendor: d.Vendor, Model: d.Model, Protocol: d.Protocol,
		})
	}
	if next, bound := autoBindListeners(cfg.Listeners, bindDevices); bound {
		cfg.Listeners = next
		changed = true
	}
	for i := range cfg.Listeners {
		l := &cfg.Listeners[i]
		if l.EraDeviceID == "" {
			continue
		}
		for _, d := range parsed.Devices {
			if d.ID != l.EraDeviceID {
				continue
			}
			l.ServerSendMode = d.SendMode
			if len(d.Config) > 0 {
				var c struct {
					Addr      string   `json:"addr"`
					Transport string   `json:"transport"`
					Allow     []string `json:"allow"`
					Ack       string   `json:"ack"`
					Encoding  string   `json:"encoding"`
					Framer    string   `json:"framer"`
				}
				if json.Unmarshal(d.Config, &c) == nil {
					if c.Addr != "" && !l.LocalOverride {
						l.Addr = c.Addr
						changed = true
					}
					if c.Transport != "" && !l.LocalOverride {
						l.Transport = c.Transport
						changed = true
					}
					if c.Allow != nil && !l.LocalOverride {
						l.Allow = c.Allow
						changed = true
					}
					if c.Ack != "" && !l.LocalOverride {
						l.Ack = c.Ack
						changed = true
					}
					if c.Encoding != "" && !l.LocalOverride {
						l.Encoding = c.Encoding
						changed = true
					}
					if c.Framer != "" && !l.LocalOverride {
						l.Framer = c.Framer
						changed = true
					}
				}
			}
			changed = true
		}
	}
	if !changed {
		return
	}
	// Clear temporary service overrides when applying server config.
	for i := range cfg.Listeners {
		if cfg.Listeners[i].LocalOverride {
			cfg.Listeners[i].LocalOverride = false
		}
	}
	s.captureCfg = cfg
	_ = s.engine.ApplyConfig(cfg)
	if s.exeDir != "" {
		_ = appconfig.SaveCapture(filepath.Join(s.exeDir, "capture.yaml"), cfg, !s.captureSaved)
		s.captureSaved = true
	}
}

func (s *ConnectorService) ListStream() []StreamItem {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return nil
	}
	rows, err := s.db.ListOutbox(context.Background(), 50)
	if err != nil {
		return nil
	}
	out := make([]StreamItem, 0, len(rows))
	for _, r := range rows {
		if r.Status != "PENDING" && r.Status != "SENDING" && r.Status != "HELD" {
			continue
		}
		out = append(out, StreamItem{
			Barcode: r.LabOrderID,
			State:   r.Status,
			Kind:    r.Channel,
		})
	}
	return out
}
