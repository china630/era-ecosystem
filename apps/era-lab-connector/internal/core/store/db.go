package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	_ "modernc.org/sqlite"

	"era/lab-connector/internal/core/audit"
)

type DB struct {
	sql    *sql.DB
	cipher *Cipher
}

func Open(path string, key []byte) (*DB, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err := Migrate(db); err != nil {
		_ = db.Close()
		return nil, err
	}
	cipher, err := NewCipher(key)
	if err != nil {
		_ = db.Close()
		return nil, err
	}
	return &DB{sql: db, cipher: cipher}, nil
}

func (d *DB) SQL() *sql.DB {
	if d == nil {
		return nil
	}
	return d.sql
}

func (d *DB) Close() error {
	if d == nil || d.sql == nil {
		return nil
	}
	return d.sql.Close()
}

func (d *DB) InsertInbound(ctx context.Context, id, deviceID, remoteIP, proto string, raw []byte) error {
	blob, err := d.cipher.Encrypt(raw)
	if err != nil {
		return err
	}
	_, err = d.sql.ExecContext(ctx,
		`INSERT INTO inbound_message(id, device_id, received_at, raw_cipher, remote_ip, protocol) VALUES (?,?,?,?,?,?)`,
		id, deviceID, time.Now().UTC().Format(time.RFC3339Nano), blob, remoteIP, proto)
	return err
}

// RawWithoutKey reads the ciphertext blob with no decryption key (proves AES at rest).
func (d *DB) RawWithoutKey(path string, id string) ([]byte, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	defer db.Close()
	var blob []byte
	err = db.QueryRow(`SELECT raw_cipher FROM inbound_message WHERE id=?`, id).Scan(&blob)
	if err != nil {
		return nil, err
	}
	return blob, nil
}

type OutboxRow struct {
	ID             string
	IdempotencyKey string
	Status         string
	Attempts       int
}

func (d *DB) EnqueueOutbox(ctx context.Context, id, idemKey string, payload any) error {
	b, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	blob, err := d.cipher.Encrypt(b)
	if err != nil {
		return err
	}
	_, err = d.sql.ExecContext(ctx,
		`INSERT INTO outbox(id, idempotency_key, payload_cipher, status, attempts, next_attempt_at, created_at)
		 VALUES (?,?,?,?,0,?,?)`,
		id, idemKey, blob, "PENDING", time.Now().UTC().Format(time.RFC3339Nano), time.Now().UTC().Format(time.RFC3339Nano))
	return err
}

func (d *DB) ClaimOutboxPending(ctx context.Context) ([]OutboxRow, error) {
	rows, err := d.sql.QueryContext(ctx,
		`SELECT id, idempotency_key, status, attempts FROM outbox WHERE status IN ('PENDING','SENDING') ORDER BY created_at LIMIT 100`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []OutboxRow
	for rows.Next() {
		var r OutboxRow
		if err := rows.Scan(&r.ID, &r.IdempotencyKey, &r.Status, &r.Attempts); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func (d *DB) MarkOutbox(ctx context.Context, id, status string) error {
	_, err := d.sql.ExecContext(ctx, `UPDATE outbox SET status=? WHERE id=?`, status, id)
	return err
}

func (d *DB) ResetSendingOnStart(ctx context.Context) error {
	_, err := d.sql.ExecContext(ctx, `UPDATE outbox SET status='PENDING' WHERE status='SENDING'`)
	return err
}

func (d *DB) AppendAudit(ctx context.Context, chain *audit.Chain, actor, action string, meta map[string]string) error {
	if chain == nil {
		return errors.New("nil chain")
	}
	rec := chain.Next(actor, action, meta)
	_, err := d.sql.ExecContext(ctx,
		`INSERT INTO audit(at, actor, action, meta_json, prev_hash, row_hash) VALUES (?,?,?,?,?,?)`,
		rec.At, rec.Actor, rec.Action, rec.MetaJSON, rec.PrevHash, rec.RowHash)
	return err
}

func (d *DB) UpsertWorklist(ctx context.Context, barcode string, rejected bool, updatedAt time.Time) error {
	_, err := d.sql.ExecContext(ctx,
		`INSERT INTO worklist_cache(barcode, rejected, updated_at) VALUES (?,?,?)
		 ON CONFLICT(barcode) DO UPDATE SET rejected=excluded.rejected, updated_at=excluded.updated_at`,
		barcode, boolToInt(rejected), updatedAt.UTC().Format(time.RFC3339Nano))
	return err
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
