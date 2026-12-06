package store

import (
	"database/sql"
	"fmt"
	"strings"
)

const schemaVersion = 2

var migrations = []string{
	`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`,
	`CREATE TABLE IF NOT EXISTS inbound_message (
		id TEXT PRIMARY KEY,
		device_id TEXT NOT NULL,
		received_at TEXT NOT NULL,
		raw_cipher BLOB NOT NULL,
		remote_ip TEXT,
		protocol TEXT
	)`,
	`CREATE TABLE IF NOT EXISTS result_set (
		id TEXT PRIMARY KEY,
		inbound_id TEXT NOT NULL,
		barcode TEXT,
		device_sample_id TEXT,
		kind TEXT NOT NULL,
		observed_at TEXT,
		state TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS result_line (
		id TEXT PRIMARY KEY,
		result_set_id TEXT NOT NULL,
		device_code TEXT,
		analyte_code TEXT,
		value TEXT,
		units TEXT,
		flags TEXT
	)`,
	`CREATE TABLE IF NOT EXISTS outbox (
		id TEXT PRIMARY KEY,
		idempotency_key TEXT NOT NULL UNIQUE,
		payload_cipher BLOB NOT NULL,
		status TEXT NOT NULL,
		attempts INTEGER NOT NULL DEFAULT 0,
		next_attempt_at TEXT,
		created_at TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS audit (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		at TEXT NOT NULL,
		actor TEXT,
		action TEXT NOT NULL,
		meta_json TEXT,
		prev_hash TEXT,
		row_hash TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS worklist_cache (
		barcode TEXT PRIMARY KEY,
		specimen_id TEXT,
		container_type TEXT,
		lab_order_id TEXT,
		order_status TEXT,
		rejected INTEGER NOT NULL DEFAULT 0,
		updated_at TEXT NOT NULL,
		payload_cipher BLOB
	)`,
	`CREATE TABLE IF NOT EXISTS print_history (
		id TEXT PRIMARY KEY,
		barcode TEXT NOT NULL,
		container_type TEXT,
		printed_at TEXT NOT NULL,
		status TEXT NOT NULL,
		error TEXT
	)`,
	`CREATE TABLE IF NOT EXISTS device (
		id TEXT PRIMARY KEY,
		display_name TEXT,
		profile_key TEXT,
		active INTEGER NOT NULL DEFAULT 1
	)`,
	`CREATE TABLE IF NOT EXISTS setting (
		key TEXT PRIMARY KEY,
		value_cipher BLOB NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS staff_cache (
		id TEXT PRIMARY KEY,
		login_hash TEXT NOT NULL,
		pin_pbkdf2 TEXT NOT NULL,
		updated_at TEXT NOT NULL
	)`,
}

func Migrate(db *sql.DB) error {
	if err := applyPragmas(db); err != nil {
		return err
	}
	ver, err := currentVersion(db)
	if err != nil {
		return err
	}
	if ver < 1 {
		for _, stmt := range migrations {
			if _, err := db.Exec(stmt); err != nil {
				return fmt.Errorf("migrate: %w", err)
			}
		}
		if _, err = db.Exec(`INSERT OR REPLACE INTO schema_migrations(version, applied_at) VALUES (?, datetime('now'))`, 1); err != nil {
			return err
		}
		ver = 1
	}
	if err := migrateToV2(db, ver); err != nil {
		return err
	}
	ver, err = currentVersion(db)
	if err != nil {
		return err
	}
	if err := migrateToV3(db, ver); err != nil {
		return err
	}
	ver, err = currentVersion(db)
	if err != nil {
		return err
	}
	if err := migrateToV4(db, ver); err != nil {
		return err
	}
	ver, err = currentVersion(db)
	if err != nil {
		return err
	}
	return migrateToV5(db, ver)
}

func applyPragmas(db *sql.DB) error {
	for _, p := range []string{
		`PRAGMA journal_mode=WAL`,
		`PRAGMA synchronous=FULL`,
	} {
		if _, err := db.Exec(p); err != nil {
			return err
		}
	}
	return nil
}

func currentVersion(db *sql.DB) (int, error) {
	var n int
	err := db.QueryRow(`SELECT COUNT(1) FROM sqlite_master WHERE type='table' AND name='schema_migrations'`).Scan(&n)
	if err != nil {
		return 0, err
	}
	if n == 0 {
		return 0, nil
	}
	var ver int
	err = db.QueryRow(`SELECT COALESCE(MAX(version), 0) FROM schema_migrations`).Scan(&ver)
	return ver, err
}

func IsUniqueViolation(err error) bool {
	return err != nil && strings.Contains(err.Error(), "UNIQUE constraint failed")
}
