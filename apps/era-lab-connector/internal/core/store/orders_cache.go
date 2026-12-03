package store

import (
	"context"
	"database/sql"
	"time"
)

// CacheLabOrdersPage stores encrypted last ERA orders page for offline UI.
func (d *DB) CacheLabOrdersPage(ctx context.Context, pageJSON []byte) error {
	blob, err := d.cipher.Encrypt(pageJSON)
	if err != nil {
		return err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	_, err = d.sql.ExecContext(ctx,
		`INSERT INTO setting(key, value_cipher) VALUES('lab_orders_page', ?)
		 ON CONFLICT(key) DO UPDATE SET value_cipher=excluded.value_cipher`,
		blob)
	if err != nil {
		return err
	}
	_, err = d.sql.ExecContext(ctx,
		`INSERT INTO setting(key, value_cipher) VALUES('lab_orders_cached_at', ?)
		 ON CONFLICT(key) DO UPDATE SET value_cipher=excluded.value_cipher`,
		[]byte(now))
	return err
}

func (d *DB) LoadLabOrdersPage(ctx context.Context) (plain []byte, cachedAt string, err error) {
	var blob []byte
	err = d.sql.QueryRowContext(ctx, `SELECT value_cipher FROM setting WHERE key='lab_orders_page'`).Scan(&blob)
	if err == sql.ErrNoRows {
		return nil, "", nil
	}
	if err != nil {
		return nil, "", err
	}
	plain, err = d.cipher.Decrypt(blob)
	if err != nil {
		return nil, "", err
	}
	var atBlob []byte
	if e := d.sql.QueryRowContext(ctx, `SELECT value_cipher FROM setting WHERE key='lab_orders_cached_at'`).Scan(&atBlob); e == nil {
		cachedAt = string(atBlob)
	}
	return plain, cachedAt, nil
}
