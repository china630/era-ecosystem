package store

import (
	"database/sql"
	"fmt"
)

const schemaVersionV4 = 4

var migrateV4 = []string{
	`CREATE TABLE IF NOT EXISTS unmatched_items (
		id TEXT PRIMARY KEY,
		packet_id TEXT,
		outbox_id TEXT,
		device TEXT NOT NULL,
		remote_ip TEXT,
		received_at TEXT NOT NULL,
		pid_raw TEXT,
		pid_current TEXT,
		reason TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'OPEN',
		close_reason TEXT,
		close_comment TEXT,
		closed_by TEXT,
		closed_at TEXT,
		auto_archived INTEGER NOT NULL DEFAULT 0,
		archived_at TEXT,
		last_action_at TEXT NOT NULL,
		delivered_era INTEGER NOT NULL DEFAULT 0
	)`,
	`CREATE INDEX IF NOT EXISTS idx_unmatched_items_status ON unmatched_items(status, received_at)`,
	`CREATE INDEX IF NOT EXISTS idx_unmatched_items_packet ON unmatched_items(packet_id)`,
	`CREATE TABLE IF NOT EXISTS unmatched_events (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		item_id TEXT NOT NULL,
		at TEXT NOT NULL,
		by_user TEXT,
		kind TEXT NOT NULL,
		old_val TEXT,
		new_val TEXT,
		comment TEXT
	)`,
	`CREATE INDEX IF NOT EXISTS idx_unmatched_events_item ON unmatched_events(item_id, at)`,
	`CREATE TABLE IF NOT EXISTS diagnostic_journal (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		at TEXT NOT NULL,
		device TEXT NOT NULL,
		frame_kind TEXT NOT NULL,
		summary TEXT NOT NULL,
		packet_id TEXT
	)`,
	`CREATE INDEX IF NOT EXISTS idx_diagnostic_journal_at ON diagnostic_journal(at)`,
}

func migrateToV4(db *sql.DB, ver int) error {
	if ver >= schemaVersionV4 {
		return nil
	}
	for _, stmt := range migrateV4 {
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("migrate v4: %w (%s)", err, stmt)
		}
	}
	_, err := db.Exec(`INSERT OR REPLACE INTO schema_migrations(version, applied_at) VALUES (?, datetime('now'))`, schemaVersionV4)
	return err
}
