package store

import (
	"database/sql"
	"fmt"
	"strings"
)

const schemaVersionV5 = 5

var migrateV5 = []string{
	`ALTER TABLE diagnostic_journal ADD COLUMN count INTEGER NOT NULL DEFAULT 1`,
	`ALTER TABLE diagnostic_journal ADD COLUMN at_end TEXT`,
}

func migrateToV5(db *sql.DB, ver int) error {
	if ver >= schemaVersionV5 {
		return nil
	}
	for _, stmt := range migrateV5 {
		if _, err := db.Exec(stmt); err != nil {
			if !strings.Contains(strings.ToLower(err.Error()), "duplicate column") {
				return fmt.Errorf("migrate v5: %w (%s)", err, stmt)
			}
		}
	}
	if _, err := db.Exec(`UPDATE diagnostic_journal SET at_end = at WHERE at_end IS NULL OR at_end = ''`); err != nil {
		return fmt.Errorf("migrate v5 backfill at_end: %w", err)
	}
	_, err := db.Exec(`INSERT OR REPLACE INTO schema_migrations(version, applied_at) VALUES (?, datetime('now'))`, schemaVersionV5)
	return err
}
