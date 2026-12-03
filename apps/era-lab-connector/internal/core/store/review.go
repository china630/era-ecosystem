package store

import (
	"context"
	"database/sql"
	"time"
)

const (
	ReviewKindPacket = "packet"
	ReviewKindOutbox = "outbox"
)

func (d *DB) SetReviewed(ctx context.Context, kind, id string, reviewed bool, byUser string) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	v := 0
	if reviewed {
		v = 1
	}
	_, err := d.sql.ExecContext(ctx, `
INSERT INTO review_flag(item_kind, item_id, reviewed, by_user, at)
VALUES (?,?,?,?,?)
ON CONFLICT(item_kind, item_id) DO UPDATE SET
  reviewed=excluded.reviewed,
  by_user=excluded.by_user,
  at=excluded.at`, kind, id, v, byUser, now)
	return err
}

func (d *DB) IsReviewed(ctx context.Context, kind, id string) (bool, error) {
	var v int
	err := d.sql.QueryRowContext(ctx,
		`SELECT reviewed FROM review_flag WHERE item_kind=? AND item_id=?`, kind, id).Scan(&v)
	if err == sql.ErrNoRows {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return v != 0, nil
}
