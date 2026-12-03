package store

import (
	"database/sql"
	"fmt"
)

const schemaVersionV3 = 3

var migrateV3 = []string{
	`CREATE TABLE IF NOT EXISTS review_flag (
		item_kind TEXT NOT NULL,
		item_id TEXT NOT NULL,
		reviewed INTEGER NOT NULL DEFAULT 0,
		by_user TEXT,
		at TEXT,
		PRIMARY KEY (item_kind, item_id)
	)`,
}

func migrateToV3(db *sql.DB, ver int) error {
	if ver >= schemaVersionV3 {
		return nil
	}
	for _, stmt := range migrateV3 {
		if _, err := db.Exec(stmt); err != nil {
			return fmt.Errorf("migrate v3: %w (%s)", err, stmt)
		}
	}
	_, err := db.Exec(`INSERT OR REPLACE INTO schema_migrations(version, applied_at) VALUES (?, datetime('now'))`, schemaVersionV3)
	return err
}
