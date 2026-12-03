package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"time"

	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/unmatched"

	"gopkg.in/yaml.v3"
)

func (s *ConnectorService) writeDiagnosticsBundle(dir string) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	cfg := s.GetCaptureConfig()
	if e := s.eng(); e != nil {
		cfg = e.Config()
	}
	if b, err := yaml.Marshal(cfg); err == nil {
		_ = os.WriteFile(filepath.Join(dir, "config-effective.yaml"), b, 0o600)
	}
	st := s.GetSettings()
	redacted := st
	redacted.Service.ServicePIN = ""
	redacted.Service.AdminPINHash = ""
	redacted.ERA.Login = ""
	if b, err := yaml.Marshal(redacted); err == nil {
		_ = os.WriteFile(filepath.Join(dir, "settings.redacted.yaml"), b, 0o600)
	}
	_ = os.WriteFile(filepath.Join(dir, "connector.log"), []byte(s.TailLog(256_000)), 0o600)
	_ = os.WriteFile(filepath.Join(dir, "version.txt"), []byte(s.Version()+"\n"), 0o600)

	exePath := filepath.Join(s.exeDir, "era-lab-connector.exe")
	shaPath := exePath + ".sha256"
	if b, err := os.ReadFile(shaPath); err == nil {
		_ = os.WriteFile(filepath.Join(dir, "era-lab-connector.exe.sha256"), b, 0o600)
	} else if b, err := os.ReadFile(exePath); err == nil {
		sum := sha256.Sum256(b)
		line := hex.EncodeToString(sum[:]) + "  era-lab-connector.exe\n"
		_ = os.WriteFile(filepath.Join(dir, "era-lab-connector.exe.sha256"), []byte(line), 0o600)
	}

	sess, _ := s.secretsStore().LoadSession()
	conn, _ := s.secretsStore().LoadConnector()
	state := map[string]any{
		"loggedIn":      sess.Login != "" && sess.JWT != "",
		"paired":        s.IsPaired(),
		"hasMachineTok": conn.Token != "",
		"connectorId":   conn.ConnectorID,
		"offline":       s.IsOffline(),
	}
	if b, err := json.MarshalIndent(state, "", "  "); err == nil {
		_ = os.WriteFile(filepath.Join(dir, "session-state.json"), b, 0o600)
	}

	if err := s.ensureStore(); err == nil && s.db != nil {
		rows, _ := s.db.ListOutbox(context.Background(), 500)
		type obRow struct {
			ID         string `json:"id"`
			Status     string `json:"status"`
			HeldReason string `json:"heldReason,omitempty"`
			LastError  string `json:"lastError,omitempty"`
			Device     string `json:"device,omitempty"`
			Patient    string `json:"patientRef,omitempty"`
			LabOrderID string `json:"labOrderId,omitempty"`
			CreatedAt  string `json:"createdAt"`
		}
		out := make([]obRow, 0, len(rows))
		for _, r := range rows {
			pat := r.PatientID
			if pat != "" {
				pat = patientid.DisplayP(pat)
			}
			dev := s.heldRowDeviceName(s.eng(), r)
			out = append(out, obRow{
				ID: r.ID, Status: r.Status, HeldReason: r.ServerHeldReason, LastError: r.LastError,
				Device: dev, Patient: pat, LabOrderID: r.LabOrderID, CreatedAt: r.CreatedAt,
			})
		}
		if b, err := json.MarshalIndent(out, "", "  "); err == nil {
			_ = os.WriteFile(filepath.Join(dir, "outbox.json"), b, 0o600)
		}
		if repo := s.umRepo(); repo != nil {
			type umRow struct {
				ID          string `json:"id"`
				PacketID    string `json:"packetId,omitempty"`
				Device      string `json:"device"`
				Reason      string `json:"reason"`
				Status      string `json:"status"`
				PidRaw      string `json:"pidRaw,omitempty"`
				PidCurrent  string `json:"pidCurrent,omitempty"`
				CloseReason string `json:"closeReason,omitempty"`
				ReceivedAt  string `json:"receivedAt"`
				AutoArchive bool   `json:"autoArchived,omitempty"`
			}
			open, _ := repo.ListByStatus(context.Background(), unmatched.StatusOpen, 500)
			arch, _ := repo.ListByStatus(context.Background(), unmatched.StatusArchived, 500)
			combined := append(open, arch...)
			rowsOut := make([]umRow, 0, len(combined))
			for _, it := range combined {
				rowsOut = append(rowsOut, umRow{
					ID: it.ID, PacketID: it.PacketID, Device: it.Device, Reason: it.Reason, Status: it.Status,
					PidRaw: it.PidRaw, PidCurrent: it.PidCurrent, CloseReason: it.CloseReason,
					ReceivedAt: it.ReceivedAt.Format(time.RFC3339), AutoArchive: it.AutoArchived,
				})
			}
			if b, err := json.MarshalIndent(rowsOut, "", "  "); err == nil {
				_ = os.WriteFile(filepath.Join(dir, "unmatched_items.json"), b, 0o600)
			}
			pol := s.umPolicy()
			if b, err := json.MarshalIndent(pol, "", "  "); err == nil {
				_ = os.WriteFile(filepath.Join(dir, "unmatched_policy.json"), b, 0o600)
			}
		}
	}
	return nil
}

func (s *ConnectorService) exportCaptureDir() (string, error) {
	exportRoot := filepath.Join(s.exeDir, "capture-export")
	s.mu.RLock()
	if s.settings.Paths.ExportDir != "" {
		exportRoot = s.settings.Paths.ExportDir
	}
	s.mu.RUnlock()
	dir := filepath.Join(exportRoot, time.Now().UTC().Format("20060102-150405"))
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	e := s.eng()
	if e != nil {
		if pktDir, err := e.ExportAll(); err == nil {
			// copy packet export into unified bundle when ExportAll used a subdir
			_ = pktDir
		}
		// ExportAll writes its own timestamped dir; also export packets into this dir when present.
		for _, m := range e.ListPackets() {
			raw, err := e.Packets().ReadRaw(m.ID)
			if err != nil {
				continue
			}
			_ = os.WriteFile(filepath.Join(dir, m.ID+".bin"), raw, 0o600)
			mb, _ := json.MarshalIndent(m, "", "  ")
			_ = os.WriteFile(filepath.Join(dir, m.ID+".meta.json"), mb, 0o600)
		}
	}
	if err := s.writeDiagnosticsBundle(dir); err != nil {
		return dir, err
	}
	return dir, nil
}
