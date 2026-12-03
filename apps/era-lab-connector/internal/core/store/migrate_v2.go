package store

import (
	"database/sql"
	"fmt"
)

// schemaVersion bumped for 0.3 outbox deepen (additive columns only).
const schemaVersionV2 = 2

var migrateV2 = []string{
	`ALTER TABLE outbox ADD COLUMN channel TEXT`,
	`ALTER TABLE outbox ADD COLUMN lab_order_id TEXT`,
	`ALTER TABLE outbox ADD COLUMN device_id TEXT`,
	`ALTER TABLE outbox ADD COLUMN patient_id TEXT`,
	`ALTER TABLE outbox ADD COLUMN last_error TEXT`,
	`ALTER TABLE outbox ADD COLUMN server_state TEXT`,
	`ALTER TABLE outbox ADD COLUMN server_held_reason TEXT`,
	`ALTER TABLE outbox ADD COLUMN delivered_at TEXT`,
	`ALTER TABLE outbox ADD COLUMN actor_user_id TEXT`,
	`ALTER TABLE outbox ADD COLUMN actor_login TEXT`,
}

func migrateToV2(db *sql.DB, ver int) error {
	if ver >= schemaVersionV2 {
		return nil
	}
	for _, stmt := range migrateV2 {
		if _, err := db.Exec(stmt); err != nil {
			// SQLite: duplicate column name on re-run — ignore
			if !isDupColumn(err) {
				return fmt.Errorf("migrate v2: %w (%s)", err, stmt)
			}
		}
	}
	_, err := db.Exec(`INSERT OR REPLACE INTO schema_migrations(version, applied_at) VALUES (?, datetime('now'))`, schemaVersionV2)
	return err
}

func isDupColumn(err error) bool {
	if err == nil {
		return false
	}
	s := err.Error()
	return containsFold(s, "duplicate column")
}

func containsFold(s, sub string) bool {
	return len(s) >= len(sub) && (s == sub || len(sub) == 0 ||
		(len(s) > 0 && containsFoldSlow(s, sub)))
}

func containsFoldSlow(s, sub string) bool {
	ls, lsub := len(s), len(sub)
	for i := 0; i+lsub <= ls; i++ {
		ok := true
		for j := 0; j < lsub; j++ {
			a, b := s[i+j], sub[j]
			if a >= 'A' && a <= 'Z' {
				a += 32
			}
			if b >= 'A' && b <= 'Z' {
				b += 32
			}
			if a != b {
				ok = false
				break
			}
		}
		if ok {
			return true
		}
	}
	return false
}
