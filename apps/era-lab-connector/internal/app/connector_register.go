package app

import (
	"context"
	"log/slog"
	"os"
	"strings"
	"sync"
	"time"

	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/secrets"
)

const (
	connectorPollInterval = 15 * time.Second
)

func (s *ConnectorService) installID() (string, error) {
	return secrets.LoadOrCreateInstallID(s.dataRoot)
}

func (s *ConnectorService) connectorStatusLocked() (status, reason string) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.connectorStatus, s.connectorStatusReason
}

func (s *ConnectorService) setConnectorStatus(status, reason string) {
	s.mu.Lock()
	s.connectorStatus = strings.ToUpper(strings.TrimSpace(status))
	s.connectorStatusReason = strings.TrimSpace(reason)
	s.mu.Unlock()
}

// ConnectorCanSend returns true when the desktop connector is ACTIVE for ERA auto/machine send.
func (s *ConnectorService) ConnectorCanSend() bool {
	st, _ := s.connectorStatusLocked()
	conn, err := s.secretsStore().LoadConnector()
	if err != nil || conn.Token == "" {
		return false
	}
	if st == "" {
		st = strings.ToUpper(strings.TrimSpace(conn.Status))
	}
	if st == "" {
		st = "ACTIVE" // legacy pair flow before status field
	}
	return st == "ACTIVE"
}

func (s *ConnectorService) ConnectorAwaitingApproval() bool {
	st, _ := s.connectorStatusLocked()
	return strings.EqualFold(st, "PENDING")
}

func (s *ConnectorService) ConnectorCaptureOnly() bool {
	st, _ := s.connectorStatusLocked()
	return strings.EqualFold(st, "REJECTED") || strings.EqualFold(st, "REVOKED")
}

func (s *ConnectorService) registerAfterLogin() {
	tok := s.sessionJWT()
	if tok == "" {
		return
	}
	installID, err := s.installID()
	if err != nil {
		slog.Warn("install id", "err", err)
		return
	}
	fp, err := secrets.MachineFingerprint()
	if err != nil {
		slog.Warn("fingerprint", "err", err)
		return
	}
	host, _ := os.Hostname()
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	res, err := client.RegisterConnector(ctx, eraapi.ConnectorRegisterBody{
		InstallID:          installID,
		MachineFingerprint: fp,
		Hostname:           host,
		AppVersion:         s.Version(),
	})
	if err != nil {
		slog.Warn("connector register", "err", err)
		// Do not keep a fake PENDING banner when the server never created the row.
		s.applyConnectorRegistration("", "", "", host, "")
		return
	}
	s.applyConnectorRegistration(res.ConnectorID, res.Status, res.StatusReason, host, "")
	s.pollConnectorStatusOnce()
}

func (s *ConnectorService) applyConnectorRegistration(id, status, reason, host, token string) {
	st := strings.ToUpper(strings.TrimSpace(status))
	s.setConnectorStatus(st, reason)
	stStore, _ := s.secretsStore().LoadConnector()
	if id != "" {
		stStore.ConnectorID = id
	}
	stStore.Status = st
	stStore.StatusReason = reason
	if host != "" {
		stStore.Hostname = host
	}
	if token != "" {
		stStore.Token = token
	}
	if st == "PENDING" && token == "" {
		stStore.Token = ""
	}
	if st == "REJECTED" || st == "REVOKED" {
		stStore.Token = ""
		_ = s.secretsStore().SaveConnector(stStore)
		s.SetPaired(false)
		return
	}
	_ = s.secretsStore().SaveConnector(stStore)
	s.SetPaired(strings.EqualFold(st, "ACTIVE") && stStore.Token != "")
}

var connectorPollMu sync.Mutex

func (s *ConnectorService) pollConnectorStatusOnce() {
	if !connectorPollMu.TryLock() {
		return
	}
	defer connectorPollMu.Unlock()

	tok := s.sessionJWT()
	if tok == "" {
		return
	}
	installID, err := s.installID()
	if err != nil {
		return
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	me, err := client.ConnectorMe(ctx, installID)
	if err != nil {
		if err == eraapi.ErrUnauthorized {
			_ = s.secretsStore().ClearSession()
		}
		// Stale local PENDING after failed register / wiped server row — clear banner.
		if err == eraapi.ErrNotFound || strings.Contains(err.Error(), "not_registered") {
			s.applyConnectorRegistration("", "", "", "", "")
		}
		slog.Warn("connector me", "err", err)
		return
	}
	s.applyConnectorRegistration(me.ConnectorID, me.Status, me.StatusReason, me.Hostname, me.Token)
	if me.Token != "" {
		s.auditEvent("lab_paired", map[string]string{"connectorId": me.ConnectorID, "via": "register_me"})
		go func() { _ = s.RefreshEraConfig() }()
	}
	if strings.EqualFold(me.Status, "ACTIVE") {
		s.promoteOutboxAfterApproval()
		go s.SyncPendingCodeMaps()
	}
}

func (s *ConnectorService) startConnectorPoll(ctx context.Context) {
	go func() {
		t := time.NewTicker(connectorPollInterval)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				s.pollConnectorStatusOnce()
			}
		}
	}()
}

func (s *ConnectorService) onNetworkRestored() {
	s.pollConnectorStatusOnce()
}

func (s *ConnectorService) promoteOutboxAfterApproval() {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	_ = s.db.PromoteWaitingOutbox(context.Background(), true, !s.IsOffline(), true)
}
