package app

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"time"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/audit"
	"era/lab-connector/internal/core/configcache"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/rules"
	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/unmatched"
)

func (s *ConnectorService) ensureStore() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.db != nil {
		return nil
	}
	key, err := loadOrCreateLocalKey(filepath.Join(s.dataRoot, "keys", "capture.key.dpapi"))
	if err != nil {
		return err
	}
	if err := os.MkdirAll(s.dataRoot, 0o700); err != nil {
		return err
	}
	dbPath := filepath.Join(s.dataRoot, "connector.db")
	db, err := store.Open(dbPath, key)
	if err != nil {
		return err
	}
	s.db = db
	s.audit = audit.NewChain()
	if tip, err := db.LoadAuditChainTail(context.Background()); err == nil {
		s.audit.Restore(tip)
	}
	s.worker = outbox.NewWorker(db, outbox.SenderDeps{
		StaffJWT: s.sessionJWT,
		MachineTok: func() (string, string) {
			conn, err := s.secretsStore().LoadConnector()
			if err != nil {
				return "", ""
			}
			return conn.Token, s.apiBase()
		},
		APIBase: s.apiBase,
		Offline: s.IsOffline,
		ConnectorActive: func() bool {
			return s.ConnectorCanSend()
		},
		PromoteWaiting: func() {
			if err := s.ensureStore(); err != nil || s.db == nil {
				return
			}
			_ = s.db.PromoteWaitingOutbox(context.Background(),
				s.sessionJWT() != "",
				!s.IsOffline(),
				s.ConnectorCanSend(),
			)
		},
		OnRevoked: func() {
			_ = s.secretsStore().ClearConnector()
			s.setConnectorStatus("REVOKED", "revoked")
			s.SetPaired(false)
		},
		OnHeld: func(labOrderID, reason string) {
			s.auditEvent("results_held", map[string]string{"labOrderId": labOrderID, "reason": reason})
			s.mu.Lock()
			s.attentionPulse = time.Now().UTC()
			s.mu.Unlock()
		},
	})
	ctx, cancel := context.WithCancel(context.Background())
	s.workerCancel = cancel
	s.worker.Start(ctx)
	return nil
}

func (s *ConnectorService) auditEvent(action string, meta map[string]string) {
	if err := s.ensureStore(); err != nil || s.db == nil || s.audit == nil {
		return
	}
	actor := "system"
	if meta == nil {
		meta = map[string]string{}
	}
	if sess, err := s.secretsStore().LoadSession(); err == nil && sess.Login != "" {
		actor = sess.Login
		if meta["userId"] == "" {
			meta["userId"] = sess.UserID
		}
		if meta["login"] == "" {
			meta["login"] = sess.Login
		}
	}
	_ = s.db.AppendAudit(context.Background(), s.audit, actor, action, meta)
}

type QueueSummary struct {
	Pending   int `json:"pending"`
	Delivered int `json:"delivered"`
	Attention int `json:"attention"`
}

func (s *ConnectorService) QueueSummary() QueueSummary {
	if err := s.ensureStore(); err != nil {
		return QueueSummary{}
	}
	ctx := context.Background()
	pending, _ := s.db.CountOutboxPending(ctx)
	delivered, _ := s.db.CountOutboxDelivered(ctx)
	attention, _ := s.db.CountOutboxAttention(ctx)
	return QueueSummary{Pending: pending, Delivered: delivered, Attention: attention}
}

func (s *ConnectorService) ListQueueJSON() json.RawMessage {
	if err := s.ensureStore(); err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	rows, err := s.db.ListOutbox(context.Background(), 200)
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	type row struct {
		ID             string `json:"id"`
		IdempotencyKey string `json:"idempotencyKey"`
		Channel        string `json:"channel"`
		LabOrderID     string `json:"labOrderId"`
		DeviceID       string `json:"deviceId"`
		Status         string `json:"status"`
		Attempts       int    `json:"attempts"`
		LastError      string `json:"lastError"`
		ServerState    string `json:"serverState"`
		HeldReason     string `json:"heldReason"`
		CreatedAt      string `json:"createdAt"`
		ActorLogin     string `json:"actorLogin"`
	}
	out := make([]row, 0, len(rows))
	for _, r := range rows {
		out = append(out, row{
			ID: r.ID, IdempotencyKey: r.IdempotencyKey, Channel: r.Channel,
			LabOrderID: r.LabOrderID, DeviceID: r.DeviceID, Status: r.Status,
			Attempts: r.Attempts, LastError: r.LastError, ServerState: r.ServerState,
			HeldReason: r.ServerHeldReason, CreatedAt: r.CreatedAt, ActorLogin: r.ActorLogin,
		})
	}
	b, _ := json.Marshal(map[string]any{"items": out})
	return b
}

func (s *ConnectorService) RetryQueue(id string) ActionResult {
	if err := s.ensureStore(); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	if err := s.db.RetryOutbox(context.Background(), id); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	return ActionResult{OK: true}
}

func (s *ConnectorService) DeleteQueueItem(id string) ActionResult {
	return ActionResult{OK: false, Code: "pin_required", Message: "use DeleteQueueItemWithPIN"}
}

func (s *ConnectorService) DeleteQueueItemWithPIN(id, pin string) ActionResult {
	if err := s.ensureStore(); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	s.mu.RLock()
	stored := s.settings.Service.ServicePIN
	guard := s.pinGuard
	s.mu.RUnlock()
	if stored != "" {
		if pin == "" {
			return ActionResult{OK: false, Code: "pin_required"}
		}
		if guard == nil {
			return ActionResult{OK: false, Code: "pin_required"}
		}
		if err := guard.Check(stored, pin); err != nil {
			return ActionResult{OK: false, Code: "pin_wrong", Message: err.Error()}
		}
	}
	if err := s.db.DeleteOutboxPermanent(context.Background(), id); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	s.auditEvent("queue_item_deleted", map[string]string{"id": id})
	return ActionResult{OK: true}
}

func (s *ConnectorService) ListAuditJSON() json.RawMessage {
	return s.ListAuditFilteredJSON("", "", "")
}

func (s *ConnectorService) ListAuditFilteredJSON(dateFrom, user, orderID string) json.RawMessage {
	if err := s.ensureStore(); err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	rows, err := s.db.ListAudit(context.Background(), 1000)
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	out := make([]store.AuditRow, 0, len(rows))
	for _, r := range rows {
		if dateFrom != "" && r.At < dateFrom {
			continue
		}
		if user != "" && !strings.Contains(strings.ToLower(r.Actor), strings.ToLower(user)) {
			continue
		}
		if orderID != "" && !strings.Contains(r.MetaJSON, orderID) {
			continue
		}
		out = append(out, r)
	}
	b, _ := json.Marshal(map[string]any{"items": out})
	return b
}

func (s *ConnectorService) ExportAuditCSV(dateFrom, user, orderID string) string {
	raw := s.ListAuditFilteredJSON(dateFrom, user, orderID)
	var parsed struct {
		Items []store.AuditRow `json:"items"`
	}
	_ = json.Unmarshal(raw, &parsed)
	var b strings.Builder
	b.WriteString("at,actor,action,metaJson,prevHash,rowHash\n")
	for _, r := range parsed.Items {
		b.WriteString(csvEscape(r.At) + "," + csvEscape(r.Actor) + "," + csvEscape(r.Action) + "," +
			csvEscape(r.MetaJSON) + "," + csvEscape(r.PrevHash) + "," + csvEscape(r.RowHash) + "\n")
	}
	return b.String()
}

func csvEscape(s string) string {
	if strings.ContainsAny(s, ",\"\n") {
		return `"` + strings.ReplaceAll(s, `"`, `""`) + `"`
	}
	return s
}

func (s *ConnectorService) VerifyAuditChain() ActionResult {
	if err := s.ensureStore(); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	ok, at, err := s.db.VerifyAuditChain(context.Background())
	if err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	if !ok {
		return ActionResult{OK: false, Code: "broken", Message: at}
	}
	return ActionResult{OK: true, Message: "ok"}
}

func (s *ConnectorService) BindDevice(listenerName, eraDeviceID string) ActionResult {
	s.mu.Lock()
	defer s.mu.Unlock()
	found := false
	for i := range s.captureCfg.Listeners {
		if s.captureCfg.Listeners[i].Name == listenerName {
			s.captureCfg.Listeners[i].EraDeviceID = eraDeviceID
			found = true
			break
		}
	}
	if !found {
		return ActionResult{OK: false, Code: "not_found"}
	}
	path := filepath.Join(s.exeDir, "capture.yaml")
	if err := appconfig.SaveCapture(path, s.captureCfg, !s.captureSaved); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	s.captureSaved = true
	go s.auditEvent("device_bound", map[string]string{"listener": listenerName, "deviceId": eraDeviceID})
	return ActionResult{OK: true}
}

func (s *ConnectorService) SetLocalSendMode(listenerName, mode string) ActionResult {
	s.mu.Lock()
	var (
		found  bool
		server string
		eff    string
		want   rules.Mode
	)
	for i := range s.captureCfg.Listeners {
		if s.captureCfg.Listeners[i].Name != listenerName {
			continue
		}
		found = true
		server = s.captureCfg.Listeners[i].ServerSendMode
		want = rules.NormalizeSendMode(mode)
		if !rules.ServerAllowsLocal(server, string(want)) {
			msg := string(rules.EffectiveSendMode(server, ""))
			s.mu.Unlock()
			return ActionResult{OK: false, Code: "server_policy", Message: msg}
		}
		// Persist the requested local mode (not only effective); EffectiveSendMode applies at runtime.
		s.captureCfg.Listeners[i].LocalSendMode = string(want)
		path := filepath.Join(s.exeDir, "capture.yaml")
		_ = appconfig.SaveCapture(path, s.captureCfg, !s.captureSaved)
		s.captureSaved = true
		eff = string(rules.EffectiveSendMode(server, string(want)))
		break
	}
	s.mu.Unlock()
	if !found {
		return ActionResult{OK: false, Code: "not_found"}
	}
	go s.auditEvent("send_mode_changed", map[string]string{
		"listener": listenerName, "local": string(want), "effective": eff, "server": server,
	})
	s.appendDiag(time.Now().UTC(), listenerName, "send_mode_changed", eff, "")
	return ActionResult{OK: true, Message: eff}
}

func (s *ConnectorService) RefreshEraConfig() ActionResult {
	conn, err := s.secretsStore().LoadConnector()
	if err != nil || conn.Token == "" {
		return ActionResult{OK: false, Code: "not_paired"}
	}
	client := eraapi.NewMachineClient(s.apiBase(), conn.Token)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	etag := ""
	if snap, err := configcache.Load(s.dataRoot); err == nil {
		etag = snap.ETag
	}
	cfg, newETag, err := client.Config(ctx, etag)
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	if cfg == nil {
		s.applyCachedConfigToEngine()
		return ActionResult{OK: true, Message: "not_modified"}
	}
	_ = configcache.Save(s.dataRoot, configcache.Snapshot{
		ETag:          newETag,
		ConfigVersion: cfg.ConfigVersion,
		FetchedAt:     time.Now().UTC().Format(time.RFC3339),
		Raw:           cfg.Raw,
	})
	if s.umPolicyStore == nil {
		s.umPolicyStore = unmatched.NewPolicyStore(s.dataRoot)
	}
	_ = s.umPolicyStore.Save(unmatched.ParsePolicyFromConfig(cfg.Raw))
	s.applyServerDevices(cfg.Devices)
	s.applyCachedConfigToEngine()
	s.mu.Lock()
	s.appliedCfgVer = cfg.ConfigVersion
	s.mu.Unlock()
	return ActionResult{OK: true, Message: cfg.ConfigVersion}
}

func (s *ConnectorService) applyServerDevices(devicesJSON json.RawMessage) {
	var devices []struct {
		ID       string `json:"id"`
		Name     string `json:"name"`
		SendMode string `json:"sendMode"`
	}
	if json.Unmarshal(devicesJSON, &devices) != nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	byID := map[string]string{}
	for _, d := range devices {
		byID[d.ID] = d.SendMode
	}
	changed := false
	for i := range s.captureCfg.Listeners {
		id := s.captureCfg.Listeners[i].EraDeviceID
		if id == "" {
			continue
		}
		if sm, ok := byID[id]; ok {
			s.captureCfg.Listeners[i].ServerSendMode = sm
			local := s.captureCfg.Listeners[i].LocalSendMode
			s.captureCfg.Listeners[i].LocalSendMode = string(rules.EffectiveSendMode(sm, local))
			changed = true
		}
	}
	if changed {
		path := filepath.Join(s.exeDir, "capture.yaml")
		_ = appconfig.SaveCapture(path, s.captureCfg, !s.captureSaved)
		s.captureSaved = true
	}
}

func (s *ConnectorService) GetEraConfigCachedJSON() json.RawMessage {
	snap, err := configcache.Load(s.dataRoot)
	if err != nil {
		return json.RawMessage(`{"cached":false}`)
	}
	b, _ := json.Marshal(map[string]any{
		"cached":        true,
		"etag":          snap.ETag,
		"configVersion": snap.ConfigVersion,
		"fetchedAt":     snap.FetchedAt,
		"raw":           json.RawMessage(snap.Raw),
	})
	return b
}

func (s *ConnectorService) EnqueueStaffResults(labOrderID, linesJSON string) ActionResult {
	if err := s.ensureStore(); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	var lines []map[string]any
	if err := json.Unmarshal([]byte(linesJSON), &lines); err != nil {
		return ActionResult{OK: false, Code: "bad_json", Message: err.Error()}
	}
	sess, _ := s.secretsStore().LoadSession()
	sorted := outbox.SortedCodeValues(lines)
	key := outbox.ManualIdempotencyKey(labOrderID, sess.UserID, sorted)
	id := key
	if len(id) > 32 {
		id = id[:32]
	}
	err := s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: "staff",
		LabOrderID: labOrderID,
		Payload: map[string]any{
			"labOrderId":     labOrderID,
			"lines":          lines,
			"idempotencyKey": key,
			"source":         map[string]any{"kind": "LIS", "deviceName": "manual-link"},
		},
		ActorUserID: sess.UserID, ActorLogin: sess.Login,
	})
	if err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	s.auditEvent("order_linked_manually", map[string]string{"labOrderId": labOrderID})
	return ActionResult{OK: true}
}

func (s *ConnectorService) EffectiveSendModeForListener(name string) string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, l := range s.captureCfg.Listeners {
		if l.Name == name {
			return string(rules.EffectiveSendMode(l.ServerSendMode, l.LocalSendMode))
		}
	}
	return string(rules.TechReview)
}

// ImportLocalListenersToServer uploads capture.yaml listeners when the paired connector has no devices.
func (s *ConnectorService) ImportLocalListenersToServer() ActionResult {
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	conn, err := s.secretsStore().LoadConnector()
	if err != nil || conn.ConnectorID == "" {
		return ActionResult{OK: false, Code: "not_paired"}
	}
	s.mu.RLock()
	listeners := s.captureCfg.Listeners
	s.mu.RUnlock()
	payload := make([]map[string]any, 0, len(listeners))
	for _, l := range listeners {
		payload = append(payload, map[string]any{
			"name": l.Name, "device": l.Device, "transport": l.Transport,
			"addr": l.Addr, "allow": l.Allow, "ack": l.Ack, "encoding": l.Encoding,
			"framer": l.Framer, "sendMode": string(rules.EffectiveSendMode(l.ServerSendMode, l.LocalSendMode)),
		})
	}
	if len(payload) == 0 {
		return ActionResult{OK: false, Code: "no_listeners"}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	raw, err := client.ImportDevices(ctx, conn.ConnectorID, payload)
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	s.auditEvent("devices_imported", map[string]string{"connectorId": conn.ConnectorID})
	go func() { _ = s.RefreshEraConfig() }()
	return ActionResult{OK: true, Message: string(raw)}
}

// MarkListenerOverride marks a listener as service-PIN temporary override (cleared on next config apply).
func (s *ConnectorService) MarkListenerOverride(name string) ActionResult {
	if !s.ServiceActive() {
		return ActionResult{OK: false, Code: "service_required"}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.captureCfg.Listeners {
		if s.captureCfg.Listeners[i].Name == name {
			s.captureCfg.Listeners[i].LocalOverride = true
			path := filepath.Join(s.exeDir, "capture.yaml")
			_ = appconfig.SaveCapture(path, s.captureCfg, !s.captureSaved)
			s.captureSaved = true
			return ActionResult{OK: true}
		}
	}
	return ActionResult{OK: false, Code: "not_found"}
}
