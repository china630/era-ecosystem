package unmatched

import (
	"context"
	"database/sql"
	"time"
)

func AppendDiagnosticJournal(ctx context.Context, db *sql.DB, at time.Time, device, kind, summary, packetID string) error {
	if db == nil {
		return nil
	}
	_, err := db.ExecContext(ctx, `
		INSERT INTO diagnostic_journal(at, device, frame_kind, summary, packet_id)
		VALUES (?,?,?,?,?)`,
		at.UTC().Format(time.RFC3339Nano), device, kind, summary, nullStr(packetID),
	)
	return err
}

func ListDiagnosticJournal(ctx context.Context, db *sql.DB, limit int) ([]map[string]string, error) {
	if db == nil {
		return nil, nil
	}
	if limit <= 0 {
		limit = 100
	}
	rows, err := db.QueryContext(ctx, `
		SELECT at, device, frame_kind, summary, packet_id
		FROM diagnostic_journal ORDER BY at DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []map[string]string
	for rows.Next() {
		var at, device, kind, summary string
		var packetID sql.NullString
		if err := rows.Scan(&at, &device, &kind, &summary, &packetID); err != nil {
			return nil, err
		}
		row := map[string]string{
			"at": at, "device": device, "kind": kind, "summary": summary,
		}
		if packetID.Valid {
			row["packetId"] = packetID.String
		}
		out = append(out, row)
	}
	return out, rows.Err()
}
