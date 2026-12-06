package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/store"
)

// LisPolicyJSON returns GET /api/lis/policy for staff session (includes sendPolicy).
func (s *ConnectorService) LisPolicyJSON() json.RawMessage {
	tok := s.sessionJWT()
	if tok == "" {
		return json.RawMessage(`{"error":"unauthorized"}`)
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()
	raw, err := client.FetchUnmatchedPolicy(ctx)
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	return raw
}

// EnqueueSendPanelJSON queues POST /api/lis/patients/:ref/send via outbox channel send_panel.
func (s *ConnectorService) EnqueueSendPanelJSON(patientRef, bodyJSON string) ActionResult {
	if err := s.ensureStore(); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	var body map[string]any
	if json.Unmarshal([]byte(bodyJSON), &body) != nil {
		return ActionResult{OK: false, Code: "bad_json"}
	}
	ref := strings.TrimSpace(patientRef)
	ref = strings.TrimPrefix(strings.ToUpper(ref), "P-")
	ref = strings.TrimPrefix(ref, "P")
	installID, ierr := s.installID()
	if ierr != nil || installID == "" {
		installID = "local"
	}
	key, _ := body["idempotencyKey"].(string)
	if strings.TrimSpace(key) == "" {
		key = panelSendKeyFromBody(installID, body)
		body["idempotencyKey"] = key
	}
	id := key
	if len(id) > 32 {
		id = id[:32]
	}
	if tok := s.sessionJWT(); tok != "" && !s.IsOffline() {
		client := eraapi.NewStaffClient(s.apiBase(), tok)
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		_, postErr := client.PostSendPanels(ctx, ref, body)
		if postErr == nil {
			s.auditEvent("panel_sent", map[string]string{"patientRef": ref, "idempotencyKey": key, "mode": "direct"})
			return ActionResult{OK: true, Message: id}
		}
		var gate *eraapi.GateError
		if errors.As(postErr, &gate) && gate.Code == "PARTIAL_REQUIRES_CONFIRM" {
			return ActionResult{OK: false, Code: gate.Code, Message: gate.Body}
		}
	}
	payload := map[string]any{
		"schema":     "send_panel",
		"patientRef": ref,
		"body":       body,
	}
	err := s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: "send_panel",
		PatientID: ref,
		Payload:   payload,
	})
	if err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	s.auditEvent("panel_sent", map[string]string{"patientRef": ref, "idempotencyKey": key})
	return ActionResult{OK: true, Message: id}
}

// EnqueueCorrectPanelJSON queues POST /api/lis/patients/:ref/correct.
func (s *ConnectorService) EnqueueCorrectPanelJSON(patientRef, bodyJSON string) ActionResult {
	if err := s.ensureStore(); err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	var body map[string]any
	if json.Unmarshal([]byte(bodyJSON), &body) != nil {
		return ActionResult{OK: false, Code: "bad_json"}
	}
	ref := strings.TrimSpace(patientRef)
	ref = strings.TrimPrefix(strings.ToUpper(ref), "P-")
	ref = strings.TrimPrefix(ref, "P")
	key, _ := body["idempotencyKey"].(string)
	if strings.TrimSpace(key) == "" {
		raw := ref + "|" + strings.TrimSpace(mapStr(body, "rawResultId")) + "|" + strings.TrimSpace(mapStr(body, "labResultId"))
		h := sha256.Sum256([]byte(raw))
		key = hex.EncodeToString(h[:])
		body["idempotencyKey"] = key
	}
	id := key
	if len(id) > 32 {
		id = id[:32]
	}
	payload := map[string]any{
		"schema":     "correct_panel",
		"patientRef": ref,
		"body":       body,
	}
	err := s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: "send_panel",
		PatientID: ref,
		Payload:   payload,
	})
	if err != nil {
		return ActionResult{OK: false, Message: err.Error()}
	}
	s.auditEvent("result_corrected", map[string]string{
		"patientRef": ref, "rawResultId": mapStr(body, "rawResultId"), "idempotencyKey": key,
	})
	return ActionResult{OK: true, Message: id}
}

func panelSendKeyFromBody(installID string, body map[string]any) string {
	items, _ := body["items"].([]any)
	if len(items) == 0 {
		h := sha256.Sum256([]byte(installID + "|empty"))
		return hex.EncodeToString(h[:])
	}
	it0, _ := items[0].(map[string]any)
	itemID := mapStr(it0, "labOrderItemId")
	var pairs []string
	for _, raw := range items {
		m, _ := raw.(map[string]any)
		ids, _ := m["rawResultIds"].([]any)
		for _, rid := range ids {
			if s, ok := rid.(string); ok && s != "" {
				pairs = append(pairs, s+":")
			}
		}
	}
	return outbox.PanelSendIdempotencyKey(installID, itemID, pairs)
}

func mapStr(m map[string]any, key string) string {
	if m == nil {
		return ""
	}
	s, _ := m[key].(string)
	return strings.TrimSpace(s)
}
