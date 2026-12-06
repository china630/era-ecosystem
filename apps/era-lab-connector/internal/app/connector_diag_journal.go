package app

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"era/lab-connector/internal/core/unmatched"
)

func (s *ConnectorService) appendDiag(at time.Time, device, kind, summary, packetID string) {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	if at.IsZero() {
		at = time.Now().UTC()
	}
	_ = unmatched.AppendDiagnosticJournal(context.Background(), s.db.SQL(), at, device, kind, summary, packetID)
}

func (s *ConnectorService) onCaptureDeviceEvent(name, kind, message string) {
	s.appendDiag(time.Now().UTC(), name, kind, message, "")
}

// diagnosticCurrentStatus returns live errors (not journal history).
func (s *ConnectorService) diagnosticCurrentStatus() []map[string]string {
	out := make([]map[string]string, 0, 8)
	if e := s.eng(); e != nil {
		for _, d := range e.ListDevices() {
			if strings.TrimSpace(d.LastError) == "" {
				continue
			}
			at := d.LastPacketAt
			if at == "" {
				at = d.LastControlAt
			}
			out = append(out, map[string]string{
				"device":  d.Name,
				"kind":    "device_error",
				"summary": d.LastError,
				"at":      at,
			})
		}
	}
	s.mu.RLock()
	hbErr := strings.TrimSpace(s.lastHeartbeatErr)
	hbErrAt := s.lastHeartbeatErrAt
	offline := s.offline
	s.mu.RUnlock()
	if hbErr != "" {
		at := ""
		if !hbErrAt.IsZero() {
			at = hbErrAt.Format(time.RFC3339Nano)
		}
		out = append(out, map[string]string{
			"device":  "ERA",
			"kind":    "era_unavailable",
			"summary": hbErr,
			"at":      at,
		})
	} else if offline {
		out = append(out, map[string]string{
			"device":  "ERA",
			"kind":    "era_unavailable",
			"summary": "network_offline",
			"at":      "",
		})
	}
	return out
}

// ListDiagnosticJournalJSON returns { journal, currentStatus } for Hadisə jurnalı.
func (s *ConnectorService) listDiagnosticJournalPayload() json.RawMessage {
	journal := []unmatched.JournalEntry{}
	if err := s.ensureStore(); err == nil && s.db != nil {
		if list, err := unmatched.ListDiagnosticJournal(context.Background(), s.db.SQL(), 200); err == nil && list != nil {
			journal = list
		}
	}
	b, err := json.Marshal(map[string]any{
		"journal":       journal,
		"currentStatus": s.diagnosticCurrentStatus(),
	})
	if err != nil {
		return json.RawMessage(`{"journal":[],"currentStatus":[]}`)
	}
	return b
}
