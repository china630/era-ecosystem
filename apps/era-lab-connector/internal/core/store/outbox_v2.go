package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"time"
)

// OutboxFull is a rich outbox row for the 0.3 worker/UI.
type OutboxFull struct {
	ID               string
	IdempotencyKey   string
	Channel          string
	LabOrderID       string
	DeviceID         string
	PatientID        string
	PayloadCipher    []byte
	Status           string
	Attempts         int
	NextAttemptAt    string
	LastError        string
	ServerState      string
	ServerHeldReason string
	CreatedAt        string
	DeliveredAt      string
	ActorUserID      string
	ActorLogin       string
}

type EnqueueArgs struct {
	ID             string
	IdempotencyKey string
	Channel        string
	LabOrderID     string
	DeviceID       string
	PatientID      string
	Payload        any
	ActorUserID    string
	ActorLogin     string
	Status         string // default PENDING; use HELD for local unmatched
	HeldReason     string
	ServerState    string
}

func (d *DB) EnqueueOutboxV2(ctx context.Context, a EnqueueArgs) error {
	b, err := json.Marshal(a.Payload)
	if err != nil {
		return err
	}
	blob, err := d.cipher.Encrypt(b)
	if err != nil {
		return err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	status := a.Status
	if status == "" {
		status = "PENDING"
	}
	_, err = d.sql.ExecContext(ctx, `
INSERT INTO outbox(
  id, idempotency_key, payload_cipher, status, attempts, next_attempt_at, created_at,
  channel, lab_order_id, device_id, patient_id, actor_user_id, actor_login,
  server_state, server_held_reason, last_error
) VALUES (?,?,?,?,0,?,?,?,?,?,?,?,?,?,?,?)
ON CONFLICT(idempotency_key) DO NOTHING`,
		a.ID, a.IdempotencyKey, blob, status, now, now,
		a.Channel, a.LabOrderID, a.DeviceID, a.PatientID, a.ActorUserID, a.ActorLogin,
		a.ServerState, a.HeldReason, a.HeldReason)
	return err
}

func (d *DB) ClaimDueOutbox(ctx context.Context, limit int) ([]OutboxFull, error) {
	if limit <= 0 {
		limit = 20
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	rows, err := d.sql.QueryContext(ctx, `
SELECT id, idempotency_key, COALESCE(channel,''), COALESCE(lab_order_id,''), COALESCE(device_id,''),
       COALESCE(patient_id,''), payload_cipher, status, attempts, COALESCE(next_attempt_at,''),
       COALESCE(last_error,''), COALESCE(server_state,''), COALESCE(server_held_reason,''),
       COALESCE(created_at,''), COALESCE(delivered_at,''), COALESCE(actor_user_id,''), COALESCE(actor_login,'')
FROM outbox
WHERE status='PENDING' AND (next_attempt_at IS NULL OR next_attempt_at='' OR next_attempt_at<=?)
ORDER BY created_at LIMIT ?`, now, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanOutbox(rows)
}

func (d *DB) ListOutbox(ctx context.Context, limit int) ([]OutboxFull, error) {
	if limit <= 0 {
		limit = 100
	}
	rows, err := d.sql.QueryContext(ctx, `
SELECT id, idempotency_key, COALESCE(channel,''), COALESCE(lab_order_id,''), COALESCE(device_id,''),
       COALESCE(patient_id,''), payload_cipher, status, attempts, COALESCE(next_attempt_at,''),
       COALESCE(last_error,''), COALESCE(server_state,''), COALESCE(server_held_reason,''),
       COALESCE(created_at,''), COALESCE(delivered_at,''), COALESCE(actor_user_id,''), COALESCE(actor_login,'')
FROM outbox ORDER BY created_at DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanOutbox(rows)
}

func scanOutbox(rows *sql.Rows) ([]OutboxFull, error) {
	var out []OutboxFull
	for rows.Next() {
		var r OutboxFull
		if err := rows.Scan(&r.ID, &r.IdempotencyKey, &r.Channel, &r.LabOrderID, &r.DeviceID,
			&r.PatientID, &r.PayloadCipher, &r.Status, &r.Attempts, &r.NextAttemptAt,
			&r.LastError, &r.ServerState, &r.ServerHeldReason, &r.CreatedAt, &r.DeliveredAt,
			&r.ActorUserID, &r.ActorLogin); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func (d *DB) CountOutboxPending(ctx context.Context) (int, error) {
	var n int
	err := d.sql.QueryRowContext(ctx, `SELECT COUNT(*) FROM outbox WHERE status IN (
		'PENDING','SENDING','WAITING_SESSION','WAITING_NETWORK','WAITING_APPROVAL'
	)`).Scan(&n)
	return n, err
}

func (d *DB) CountOutboxDelivered(ctx context.Context) (int, error) {
	var n int
	err := d.sql.QueryRowContext(ctx, `SELECT COUNT(*) FROM outbox WHERE status IN ('DELIVERED','DELIVERED_PARTIAL')`).Scan(&n)
	return n, err
}

func (d *DB) CountOutboxAttention(ctx context.Context) (int, error) {
	var n int
	err := d.sql.QueryRowContext(ctx, `SELECT COUNT(*) FROM outbox WHERE status IN ('HELD','FAILED_PERMANENT')`).Scan(&n)
	return n, err
}

func (d *DB) MarkOutboxWaiting(ctx context.Context, id, status, reason string, next time.Time) error {
	if next.IsZero() {
		next = time.Now().UTC()
	}
	_, err := d.sql.ExecContext(ctx,
		`UPDATE outbox SET status=?, next_attempt_at=?, last_error=?, server_held_reason=? WHERE id=?`,
		status, next.UTC().Format(time.RFC3339Nano), reason, reason, id)
	return err
}

func (d *DB) MarkOutboxDeliveredPartial(ctx context.Context, id, state, skippedReason string) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	_, err := d.sql.ExecContext(ctx,
		`UPDATE outbox SET status='DELIVERED_PARTIAL', server_state=?, server_held_reason=?, delivered_at=?, last_error=? WHERE id=?`,
		state, "rejected_code", now, skippedReason, id)
	return err
}

func (d *DB) ListDeferredMatch(ctx context.Context, limit int) ([]OutboxFull, error) {
	if limit <= 0 {
		limit = 50
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	rows, err := d.sql.QueryContext(ctx, `
SELECT id, idempotency_key, COALESCE(channel,''), COALESCE(lab_order_id,''), COALESCE(device_id,''),
       COALESCE(patient_id,''), payload_cipher, status, attempts, COALESCE(next_attempt_at,''),
       COALESCE(last_error,''), COALESCE(server_state,''), COALESCE(server_held_reason,''),
       COALESCE(created_at,''), COALESCE(delivered_at,''), COALESCE(actor_user_id,''), COALESCE(actor_login,'')
FROM outbox
WHERE channel='defer_match' AND status IN ('WAITING_SESSION','WAITING_NETWORK','PENDING')
  AND (next_attempt_at IS NULL OR next_attempt_at='' OR next_attempt_at<=?)
ORDER BY created_at LIMIT ?`, now, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanOutbox(rows)
}

func (d *DB) MarkOutboxDone(ctx context.Context, id string) error {
	_, err := d.sql.ExecContext(ctx, `DELETE FROM outbox WHERE id=? AND channel='defer_match'`, id)
	return err
}

// PromoteWaitingOutbox moves WAITING_* rows to PENDING when prerequisites are met.
func (d *DB) PromoteWaitingOutbox(ctx context.Context, sessionOK, networkOK, approvalOK bool) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	if sessionOK {
		if _, err := d.sql.ExecContext(ctx, `
UPDATE outbox SET status='PENDING', next_attempt_at=?, last_error=''
WHERE status='WAITING_SESSION' AND channel NOT IN ('held','defer_match')`, now); err != nil {
			return err
		}
	}
	if networkOK {
		if _, err := d.sql.ExecContext(ctx, `
UPDATE outbox SET status='PENDING', next_attempt_at=?, last_error=''
WHERE status='WAITING_NETWORK' AND channel NOT IN ('held','defer_match')`, now); err != nil {
			return err
		}
	}
	if approvalOK {
		if _, err := d.sql.ExecContext(ctx, `
UPDATE outbox SET status='PENDING', next_attempt_at=?, last_error=''
WHERE status='WAITING_APPROVAL' AND channel NOT IN ('held','defer_match')`, now); err != nil {
			return err
		}
	}
	return nil
}

func (d *DB) MarkOutboxSending(ctx context.Context, id string) error {
	_, err := d.sql.ExecContext(ctx, `UPDATE outbox SET status='SENDING' WHERE id=?`, id)
	return err
}

func (d *DB) MarkOutboxPending(ctx context.Context, id string, attempts int, next time.Time, lastErr string) error {
	_, err := d.sql.ExecContext(ctx,
		`UPDATE outbox SET status='PENDING', attempts=?, next_attempt_at=?, last_error=? WHERE id=?`,
		attempts, next.UTC().Format(time.RFC3339Nano), lastErr, id)
	return err
}

func (d *DB) MarkOutboxDelivered(ctx context.Context, id, state, held string) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	_, err := d.sql.ExecContext(ctx,
		`UPDATE outbox SET status='DELIVERED', server_state=?, server_held_reason=?, delivered_at=?, last_error='' WHERE id=?`,
		state, held, now, id)
	return err
}

func (d *DB) MarkOutboxHeld(ctx context.Context, id, state, reason string) error {
	_, err := d.sql.ExecContext(ctx,
		`UPDATE outbox SET status='HELD', server_state=?, server_held_reason=?, last_error=? WHERE id=?`,
		state, reason, reason, id)
	return err
}

func (d *DB) MarkOutboxFailed(ctx context.Context, id, code, msg string) error {
	_, err := d.sql.ExecContext(ctx,
		`UPDATE outbox SET status='FAILED_PERMANENT', last_error=? WHERE id=?`,
		code+": "+msg, id)
	return err
}

func (d *DB) RetryOutbox(ctx context.Context, id string) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	_, err := d.sql.ExecContext(ctx,
		`UPDATE outbox SET status='PENDING', next_attempt_at=?, last_error='' WHERE id=? AND status IN ('HELD','FAILED_PERMANENT','PENDING')`,
		now, id)
	return err
}

func (d *DB) DeleteOutboxPermanent(ctx context.Context, id string) error {
	_, err := d.sql.ExecContext(ctx, `DELETE FROM outbox WHERE id=? AND status='FAILED_PERMANENT'`, id)
	return err
}

func (d *DB) DecryptOutboxPayload(cipher []byte) ([]byte, error) {
	return d.cipher.Decrypt(cipher)
}

type AuditRow struct {
	At       string `json:"at"`
	Actor    string `json:"actor"`
	Action   string `json:"action"`
	MetaJSON string `json:"metaJson"`
	PrevHash string `json:"prevHash"`
	RowHash  string `json:"rowHash"`
}

func (d *DB) ListAudit(ctx context.Context, limit int) ([]AuditRow, error) {
	if limit <= 0 {
		limit = 200
	}
	rows, err := d.sql.QueryContext(ctx,
		`SELECT at, actor, action, meta_json, prev_hash, row_hash FROM audit ORDER BY at DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AuditRow
	for rows.Next() {
		var r AuditRow
		if err := rows.Scan(&r.At, &r.Actor, &r.Action, &r.MetaJSON, &r.PrevHash, &r.RowHash); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func (d *DB) LoadAuditChainTail(ctx context.Context) (string, error) {
	var h sql.NullString
	err := d.sql.QueryRowContext(ctx, `SELECT row_hash FROM audit ORDER BY at DESC LIMIT 1`).Scan(&h)
	if err == sql.ErrNoRows {
		return "genesis", nil
	}
	if err != nil {
		return "genesis", err
	}
	if !h.Valid || h.String == "" {
		return "genesis", nil
	}
	return h.String, nil
}

func (d *DB) VerifyAuditChain(ctx context.Context) (ok bool, brokenAt string, err error) {
	rows, err := d.sql.QueryContext(ctx, `SELECT at, actor, action, meta_json, prev_hash, row_hash FROM audit ORDER BY at ASC`)
	if err != nil {
		return false, "", err
	}
	defer rows.Close()
	prev := "genesis"
	for rows.Next() {
		var r AuditRow
		if err := rows.Scan(&r.At, &r.Actor, &r.Action, &r.MetaJSON, &r.PrevHash, &r.RowHash); err != nil {
			return false, "", err
		}
		if r.PrevHash != prev {
			return false, r.At, nil
		}
		prev = r.RowHash
	}
	return true, "", rows.Err()
}
