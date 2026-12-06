package unmatched

import (
	"context"
	"database/sql"
	"strconv"
	"strings"
	"time"
)

// JournalEntry is one diagnostic journal row (possibly aggregated).
type JournalEntry struct {
	At       string `json:"at"`
	AtEnd    string `json:"atEnd,omitempty"`
	Device   string `json:"device"`
	Kind     string `json:"kind"`
	Summary  string `json:"summary"`
	PacketID string `json:"packetId,omitempty"`
	Count    int    `json:"count"`
}

// AppendDiagnosticJournal inserts a new journal row, or bumps count/at_end on the
// latest row when device+kind match (consecutive repeat dedup).
func AppendDiagnosticJournal(ctx context.Context, db *sql.DB, at time.Time, device, kind, summary, packetID string) error {
	if db == nil {
		return nil
	}
	if at.IsZero() {
		at = time.Now().UTC()
	} else {
		at = at.UTC()
	}
	device = strings.TrimSpace(device)
	kind = strings.TrimSpace(kind)
	if device == "" {
		device = "—"
	}
	if kind == "" {
		kind = "event"
	}
	atStr := at.Format(time.RFC3339Nano)

	var id int64
	var lastDevice, lastKind string
	var count int
	err := db.QueryRowContext(ctx, `
		SELECT id, device, frame_kind, COALESCE(count, 1)
		FROM diagnostic_journal
		ORDER BY id DESC LIMIT 1`).Scan(&id, &lastDevice, &lastKind, &count)
	if err == nil && lastDevice == device && lastKind == kind {
		if count < 1 {
			count = 1
		}
		_, err = db.ExecContext(ctx, `
			UPDATE diagnostic_journal
			SET count = ?, at_end = ?, summary = ?, packet_id = COALESCE(?, packet_id)
			WHERE id = ?`,
			count+1, atStr, summary, nullStr(packetID), id)
		return err
	}
	if err != nil && err != sql.ErrNoRows {
		// Table may lack count on very old DBs mid-migration — fall through to insert.
		if !strings.Contains(err.Error(), "no such column") {
			return err
		}
	}

	_, err = db.ExecContext(ctx, `
		INSERT INTO diagnostic_journal(at, device, frame_kind, summary, packet_id, count, at_end)
		VALUES (?,?,?,?,?,?,?)`,
		atStr, device, kind, summary, nullStr(packetID), 1, atStr,
	)
	if err != nil && strings.Contains(err.Error(), "no such column") {
		_, err = db.ExecContext(ctx, `
			INSERT INTO diagnostic_journal(at, device, frame_kind, summary, packet_id)
			VALUES (?,?,?,?,?)`,
			atStr, device, kind, summary, nullStr(packetID),
		)
	}
	return err
}

// ListDiagnosticJournal returns newest-first journal rows with dedup metadata.
func ListDiagnosticJournal(ctx context.Context, db *sql.DB, limit int) ([]JournalEntry, error) {
	if db == nil {
		return nil, nil
	}
	if limit <= 0 {
		limit = 100
	}
	rows, err := db.QueryContext(ctx, `
		SELECT at, COALESCE(at_end, at), device, frame_kind, summary, packet_id, COALESCE(count, 1)
		FROM diagnostic_journal ORDER BY id DESC LIMIT ?`, limit)
	if err != nil {
		// Pre-v5 schema fallback.
		if strings.Contains(err.Error(), "no such column") {
			return listDiagnosticJournalLegacy(ctx, db, limit)
		}
		return nil, err
	}
	defer rows.Close()
	var out []JournalEntry
	for rows.Next() {
		var e JournalEntry
		var packetID sql.NullString
		if err := rows.Scan(&e.At, &e.AtEnd, &e.Device, &e.Kind, &e.Summary, &packetID, &e.Count); err != nil {
			return nil, err
		}
		if e.Count < 1 {
			e.Count = 1
		}
		if packetID.Valid {
			e.PacketID = packetID.String
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func listDiagnosticJournalLegacy(ctx context.Context, db *sql.DB, limit int) ([]JournalEntry, error) {
	rows, err := db.QueryContext(ctx, `
		SELECT at, device, frame_kind, summary, packet_id
		FROM diagnostic_journal ORDER BY id DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []JournalEntry
	for rows.Next() {
		var e JournalEntry
		var packetID sql.NullString
		if err := rows.Scan(&e.At, &e.Device, &e.Kind, &e.Summary, &packetID); err != nil {
			return nil, err
		}
		e.AtEnd = e.At
		e.Count = 1
		if packetID.Valid {
			e.PacketID = packetID.String
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

// JournalEntryMaps adapts entries to the legacy string-map shape used by older UI.
func JournalEntryMaps(entries []JournalEntry) []map[string]string {
	out := make([]map[string]string, 0, len(entries))
	for _, e := range entries {
		row := map[string]string{
			"at": e.At, "device": e.Device, "kind": e.Kind, "summary": e.Summary,
			"count": strconv.Itoa(e.Count),
		}
		if e.AtEnd != "" && e.AtEnd != e.At {
			row["atEnd"] = e.AtEnd
		}
		if e.PacketID != "" {
			row["packetId"] = e.PacketID
		}
		out = append(out, row)
	}
	return out
}
