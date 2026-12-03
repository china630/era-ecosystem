package outbox

import (
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"sync"
	"time"

	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/store"
)

// SenderDeps provides credentials for staff/machine send.
type SenderDeps struct {
	StaffJWT        func() string
	MachineTok      func() (token, base string)
	APIBase         func() string
	OnHeld          func(labOrderID, reason string)
	OnRevoked       func()
	PromoteWaiting  func()
	ConnectorActive func() bool
	Offline         func() bool
}

// Worker drains PENDING outbox rows.
type Worker struct {
	DB   *store.DB
	Deps SenderDeps
	mu   sync.Mutex
	stop chan struct{}
}

func NewWorker(db *store.DB, deps SenderDeps) *Worker {
	return &Worker{DB: db, Deps: deps, stop: make(chan struct{})}
}

func (w *Worker) Start(ctx context.Context) {
	go func() {
		_ = w.DB.ResetSendingOnStart(ctx)
		t := time.NewTicker(3 * time.Second)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-w.stop:
				return
			case <-t.C:
				w.tick(ctx)
			}
		}
	}()
}

func (w *Worker) Stop() {
	select {
	case <-w.stop:
	default:
		close(w.stop)
	}
}

func (w *Worker) tick(ctx context.Context) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.Deps.PromoteWaiting != nil {
		w.Deps.PromoteWaiting()
	}
	rows, err := w.DB.ClaimDueOutbox(ctx, 20)
	if err != nil || len(rows) == 0 {
		return
	}
	for _, r := range rows {
		if !w.maySendRow(r) {
			continue
		}
		_ = w.DB.MarkOutboxSending(ctx, r.ID)
		if err := w.sendOne(ctx, r); err != nil {
			slog.Warn("outbox send", "id", r.ID, "err", err)
		}
	}
}

func (w *Worker) maySendRow(r store.OutboxFull) bool {
	switch r.Status {
	case "WAITING_SESSION":
		if w.Deps.StaffJWT == nil || w.Deps.StaffJWT() == "" {
			_ = w.DB.MarkOutboxWaiting(context.Background(), r.ID, "WAITING_SESSION", "awaiting_login", time.Now().UTC().Add(30*time.Second))
			return false
		}
	case "WAITING_NETWORK":
		if w.Deps.Offline != nil && w.Deps.Offline() {
			_ = w.DB.MarkOutboxWaiting(context.Background(), r.ID, "WAITING_NETWORK", "offline", time.Now().UTC().Add(30*time.Second))
			return false
		}
	case "WAITING_APPROVAL":
		if w.Deps.ConnectorActive == nil || !w.Deps.ConnectorActive() {
			_ = w.DB.MarkOutboxWaiting(context.Background(), r.ID, "WAITING_APPROVAL", "awaiting_approval", time.Now().UTC().Add(60*time.Second))
			return false
		}
	}
	if r.Channel == "machine" && (w.Deps.ConnectorActive == nil || !w.Deps.ConnectorActive()) {
		_ = w.DB.MarkOutboxWaiting(context.Background(), r.ID, "WAITING_APPROVAL", "not_paired", time.Now().UTC().Add(60*time.Second))
		return false
	}
	if r.Status == "WAITING_APPROVAL" {
		_ = w.DB.MarkOutboxWaiting(context.Background(), r.ID, "WAITING_APPROVAL", "awaiting_approval", time.Now().UTC().Add(60*time.Second))
		return false
	}
	return true
}

func (w *Worker) sendOne(ctx context.Context, r store.OutboxFull) error {
	payload, err := w.DB.DecryptOutboxPayload(r.PayloadCipher)
	if err != nil {
		_ = w.DB.MarkOutboxFailed(ctx, r.ID, "decrypt", err.Error())
		return err
	}
	switch r.Channel {
	case "machine":
		return w.sendMachine(ctx, r, payload)
	case "held", "defer_match":
		// Local hold / unmatched — never transmit.
		_ = w.DB.MarkOutboxHeld(ctx, r.ID, r.ServerState, r.ServerHeldReason)
		return nil
	default:
		return w.sendStaff(ctx, r, payload)
	}
}

func payloadIsRawResults(payload []byte) bool {
	var probe struct {
		Schema string `json:"schema"`
	}
	if json.Unmarshal(payload, &probe) == nil && probe.Schema == "raw-results" {
		return true
	}
	var linesOnly struct {
		Lines []map[string]any `json:"lines"`
	}
	if json.Unmarshal(payload, &linesOnly) != nil || len(linesOnly.Lines) == 0 {
		return false
	}
	if _, ok := linesOnly.Lines[0]["valueRaw"]; ok {
		return true
	}
	return false
}

func (w *Worker) sendStaff(ctx context.Context, r store.OutboxFull, payload []byte) error {
	tok := ""
	if w.Deps.StaffJWT != nil {
		tok = w.Deps.StaffJWT()
	}
	if tok == "" {
		_ = w.DB.MarkOutboxWaiting(ctx, r.ID, "WAITING_SESSION", "awaiting_login", time.Now().UTC().Add(30*time.Second))
		return nil
	}
	if payloadIsRawResults(payload) {
		var body map[string]any
		if err := json.Unmarshal(payload, &body); err != nil {
			_ = w.DB.MarkOutboxFailed(ctx, r.ID, "bad_payload", err.Error())
			return err
		}
		client := eraapi.NewStaffClient(w.Deps.APIBase(), tok)
		out, err := client.PostRawResults(ctx, body)
		if err == eraapi.ErrNotFound {
			return w.sendStaffLegacy(ctx, r, payload)
		}
		if err != nil {
			return w.handleErr(ctx, r, err)
		}
		state := "BUFFERED"
		if out != nil && out.Accepted == 0 && out.Duplicates > 0 {
			state = "DUPLICATE"
		}
		return w.DB.MarkOutboxDelivered(ctx, r.ID, state, "")
	}
	return w.sendStaffLegacy(ctx, r, payload)
}

func (w *Worker) sendStaffLegacy(ctx context.Context, r store.OutboxFull, payload []byte) error {
	tok := ""
	if w.Deps.StaffJWT != nil {
		tok = w.Deps.StaffJWT()
	}
	var body struct {
		LabOrderID     string           `json:"labOrderId"`
		Lines          []map[string]any `json:"lines"`
		IdempotencyKey string           `json:"idempotencyKey"`
		Source         *struct {
			Kind         string `json:"kind"`
			DeviceName   string `json:"deviceName"`
			PacketSHA256 string `json:"packetSha256"`
		} `json:"source"`
	}
	if err := json.Unmarshal(payload, &body); err != nil {
		_ = w.DB.MarkOutboxFailed(ctx, r.ID, "bad_payload", err.Error())
		return err
	}
	client := eraapi.NewStaffClient(w.Deps.APIBase(), tok)
	opts := &eraapi.WriteResultsOpts{IdempotencyKey: body.IdempotencyKey}
	if body.Source != nil {
		opts.SourceKind = body.Source.Kind
		opts.DeviceName = body.Source.DeviceName
		opts.PacketSHA256 = body.Source.PacketSHA256
	} else {
		opts.SourceKind = "LIS"
	}
	out, err := client.WriteResultsOpts(ctx, body.LabOrderID, body.Lines, opts)
	if err != nil {
		return w.handleErr(ctx, r, err)
	}
	if len(out.SkippedCodes) > 0 {
		msg := "rejected_code: " + strings.Join(out.SkippedCodes, ",")
		_ = w.DB.MarkOutboxDeliveredPartial(ctx, r.ID, "APPLIED_PARTIAL", msg)
		return nil
	}
	return w.DB.MarkOutboxDelivered(ctx, r.ID, "APPLIED", "")
}

func (w *Worker) sendMachine(ctx context.Context, r store.OutboxFull, payload []byte) error {
	tok, base := "", ""
	if w.Deps.MachineTok != nil {
		tok, base = w.Deps.MachineTok()
	}
	if tok == "" {
		_ = w.DB.MarkOutboxWaiting(ctx, r.ID, "WAITING_APPROVAL", "not_paired", time.Now().UTC().Add(60*time.Second))
		return nil
	}
	client := eraapi.NewMachineClient(base, tok)
	if payloadIsRawResults(payload) {
		raw, err := client.PostRawResults(ctx, json.RawMessage(payload))
		if err == eraapi.ErrNotFound {
			raw, err = client.PostResultSet(ctx, json.RawMessage(payload))
		}
		if err != nil {
			return w.handleErr(ctx, r, err)
		}
		var resp struct {
			Accepted   int `json:"accepted"`
			Duplicates int `json:"duplicates"`
		}
		_ = json.Unmarshal(raw, &resp)
		state := "BUFFERED"
		if resp.Duplicates > 0 && resp.Accepted == 0 {
			state = "DUPLICATE"
		}
		return w.DB.MarkOutboxDelivered(ctx, r.ID, state, "")
	}
	raw, err := client.PostResultSet(ctx, json.RawMessage(payload))
	if err != nil {
		return w.handleErr(ctx, r, err)
	}
	var resp struct {
		State      string `json:"state"`
		HeldReason string `json:"heldReason"`
		Duplicate  bool   `json:"duplicate"`
	}
	_ = json.Unmarshal(raw, &resp)
	// B1 not deployed / barcode-only server: fall back to staff WriteResults when we already matched an order.
	if r.LabOrderID != "" && (resp.State == "UNMATCHED" || resp.State == "HELD") &&
		(resp.HeldReason == "INVALID_BARCODE" || strings.Contains(strings.ToUpper(resp.HeldReason), "INVALID_BARCODE")) {
		if err := w.fallbackStaffFromMachine(ctx, r, payload); err == nil {
			return nil
		}
	}
	if resp.State == "HELD" || resp.State == "UNMATCHED" {
		_ = w.DB.MarkOutboxHeld(ctx, r.ID, resp.State, resp.HeldReason)
		if w.Deps.OnHeld != nil {
			w.Deps.OnHeld(r.LabOrderID, resp.HeldReason)
		}
		return nil
	}
	return w.DB.MarkOutboxDelivered(ctx, r.ID, resp.State, resp.HeldReason)
}

// fallbackStaffFromMachine posts staff /lab-orders/:id/results when machine match.labOrderId was rejected as barcode-only.
func (w *Worker) fallbackStaffFromMachine(ctx context.Context, r store.OutboxFull, payload []byte) error {
	tok := ""
	if w.Deps.StaffJWT != nil {
		tok = w.Deps.StaffJWT()
	}
	if tok == "" {
		_ = w.DB.MarkOutboxWaiting(ctx, r.ID, "WAITING_SESSION", "awaiting_login_b1_fallback", time.Now().UTC().Add(30*time.Second))
		return eraapi.ErrUnauthorized
	}
	var machine struct {
		Lines []map[string]any `json:"lines"`
	}
	if err := json.Unmarshal(payload, &machine); err != nil {
		return err
	}
	staffLines := make([]map[string]any, 0, len(machine.Lines))
	for _, ln := range machine.Lines {
		code, _ := ln["analyteCode"].(string)
		if code == "" {
			code, _ = ln["code"].(string)
		}
		if code == "" {
			continue
		}
		row := map[string]any{"code": code, "value": ln["value"]}
		if u, ok := ln["unit"]; ok {
			row["unit"] = u
		}
		if f, ok := ln["flag"]; ok {
			row["flag"] = f
		}
		staffLines = append(staffLines, row)
	}
	if len(staffLines) == 0 {
		return eraapi.ErrNetwork
	}
	client := eraapi.NewStaffClient(w.Deps.APIBase(), tok)
	opts := &eraapi.WriteResultsOpts{
		IdempotencyKey: r.IdempotencyKey,
		SourceKind:     "LIS",
		DeviceName:     "machine-fallback",
	}
	out, err := client.WriteResultsOpts(ctx, r.LabOrderID, staffLines, opts)
	if err != nil {
		return err
	}
	if len(out.SkippedCodes) > 0 {
		msg := "rejected_code: " + strings.Join(out.SkippedCodes, ",")
		_ = w.DB.MarkOutboxDeliveredPartial(ctx, r.ID, "APPLIED_PARTIAL", msg)
		return nil
	}
	return w.DB.MarkOutboxDelivered(ctx, r.ID, "APPLIED", "staff_fallback")
}

func (w *Worker) handleErr(ctx context.Context, r store.OutboxFull, err error) error {
	if err == eraapi.ErrUnauthorized {
		_ = w.DB.MarkOutboxWaiting(ctx, r.ID, "WAITING_SESSION", "unauthorized", time.Now().UTC().Add(30*time.Second))
		return err
	}
	if err == eraapi.ErrRevoked {
		_ = w.DB.MarkOutboxFailed(ctx, r.ID, "revoked", err.Error())
		if w.Deps.OnHeld != nil {
			w.Deps.OnHeld(r.LabOrderID, "revoked")
		}
		if w.Deps.OnRevoked != nil {
			w.Deps.OnRevoked()
		}
		return err
	}
	if eraapi.IsGate(err) {
		ce, ok := err.(*eraapi.GateError)
		if ok && ce.Status >= 400 && ce.Status < 500 && ce.Status != 408 && ce.Status != 429 {
			_ = w.DB.MarkOutboxFailed(ctx, r.ID, "gate", err.Error())
			if w.Deps.OnHeld != nil {
				w.Deps.OnHeld(r.LabOrderID, "gate")
			}
			return err
		}
		_ = w.DB.MarkOutboxHeld(ctx, r.ID, "GATE", err.Error())
		if w.Deps.OnHeld != nil {
			w.Deps.OnHeld(r.LabOrderID, err.Error())
		}
		return err
	}
	next := DefaultBackoff().Next(r.Attempts + 1)
	_ = w.DB.MarkOutboxPending(ctx, r.ID, r.Attempts+1, time.Now().UTC().Add(next), err.Error())
	return err
}
