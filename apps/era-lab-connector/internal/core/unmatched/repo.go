package unmatched

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

type Repo struct {
	db *sql.DB
}

func NewRepo(db *sql.DB) *Repo {
	return &Repo{db: db}
}

func (r *Repo) Upsert(ctx context.Context, in UpsertInput) error {
	if r == nil || r.db == nil {
		return errors.New("no db")
	}
	if in.ID == "" {
		return errors.New("id required")
	}
	now := time.Now().UTC()
	rx := in.ReceivedAt
	if rx.IsZero() {
		rx = now
	}
	pid := in.PidCurrent
	if pid == "" {
		pid = in.PidRaw
	}
	_, err := r.db.ExecContext(ctx, `
		INSERT INTO unmatched_items(
			id, packet_id, outbox_id, device, remote_ip, received_at,
			pid_raw, pid_current, reason, status, last_action_at
		) VALUES (?,?,?,?,?,?,?,?,?,?,?)
		ON CONFLICT(id) DO UPDATE SET
			packet_id=COALESCE(excluded.packet_id, unmatched_items.packet_id),
			outbox_id=COALESCE(excluded.outbox_id, unmatched_items.outbox_id),
			device=excluded.device,
			remote_ip=COALESCE(excluded.remote_ip, unmatched_items.remote_ip),
			received_at=excluded.received_at,
			pid_raw=COALESCE(excluded.pid_raw, unmatched_items.pid_raw),
			pid_current=COALESCE(excluded.pid_current, unmatched_items.pid_current),
			reason=excluded.reason,
			last_action_at=excluded.last_action_at`,
		in.ID, nullStr(in.PacketID), nullStr(in.OutboxID), in.Device, nullStr(in.RemoteIP),
		rx.Format(time.RFC3339Nano), nullStr(in.PidRaw), nullStr(pid), in.Reason, StatusOpen,
		now.Format(time.RFC3339Nano),
	)
	return err
}

func nullStr(s string) any {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return s
}

func (r *Repo) Get(ctx context.Context, id string) (Item, error) {
	var it Item
	var received, lastAction string
	var packetID, outboxID, remoteIP, pidRaw, pidCurrent sql.NullString
	var closeReason, closeComment, closedBy sql.NullString
	var closedAt, archivedAt sql.NullString
	var autoArch, delivered int
	err := r.db.QueryRowContext(ctx, `
		SELECT id, packet_id, outbox_id, device, remote_ip, received_at,
			pid_raw, pid_current, reason, status, close_reason, close_comment,
			closed_by, closed_at, auto_archived, archived_at, last_action_at, delivered_era
		FROM unmatched_items WHERE id=?`, id,
	).Scan(
		&it.ID, &packetID, &outboxID, &it.Device, &remoteIP, &received,
		&pidRaw, &pidCurrent, &it.Reason, &it.Status, &closeReason, &closeComment,
		&closedBy, &closedAt, &autoArch, &archivedAt, &lastAction, &delivered,
	)
	if err == nil {
		it.PacketID = packetID.String
		it.OutboxID = outboxID.String
		it.RemoteIP = remoteIP.String
		it.PidRaw = pidRaw.String
		it.PidCurrent = pidCurrent.String
		it.CloseReason = closeReason.String
		it.CloseComment = closeComment.String
		it.ClosedBy = closedBy.String
	}
	if err != nil {
		return it, err
	}
	it.ReceivedAt = parseTime(received)
	it.LastActionAt = parseTime(lastAction)
	it.AutoArchived = autoArch != 0
	it.DeliveredERA = delivered != 0
	if closedAt.Valid {
		t := parseTime(closedAt.String)
		it.ClosedAt = &t
	}
	if archivedAt.Valid {
		t := parseTime(archivedAt.String)
		it.ArchivedAt = &t
	}
	return it, nil
}

func (r *Repo) ListByStatus(ctx context.Context, status string, limit int) ([]Item, error) {
	if limit <= 0 {
		limit = 500
	}
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, packet_id, outbox_id, device, remote_ip, received_at,
			pid_raw, pid_current, reason, status, close_reason, close_comment,
			closed_by, closed_at, auto_archived, archived_at, last_action_at, delivered_era
		FROM unmatched_items WHERE status=? ORDER BY received_at DESC LIMIT ?`, status, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanItems(rows)
}

func (r *Repo) ListArchive(ctx context.Context, f ArchiveFilter) ([]Item, error) {
	limit := f.Limit
	if limit <= 0 {
		limit = 200
	}
	q := `%` + strings.TrimSpace(f.Query) + `%`
	args := []any{StatusArchived}
	where := `status=?`
	if strings.TrimSpace(f.Query) != "" {
		where += ` AND (pid_raw LIKE ? OR pid_current LIKE ? OR device LIKE ? OR close_reason LIKE ? OR close_comment LIKE ?)`
		args = append(args, q, q, q, q, q)
	}
	if f.AutoOnly {
		where += ` AND auto_archived=1`
	}
	args = append(args, limit)
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT id, packet_id, outbox_id, device, remote_ip, received_at,
			pid_raw, pid_current, reason, status, close_reason, close_comment,
			closed_by, closed_at, auto_archived, archived_at, last_action_at, delivered_era
		FROM unmatched_items WHERE %s ORDER BY archived_at DESC, received_at DESC LIMIT ?`, where), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanItems(rows)
}

func scanItems(rows *sql.Rows) ([]Item, error) {
	var out []Item
	for rows.Next() {
		var it Item
		var received, lastAction string
		var packetID, outboxID, remoteIP, pidRaw, pidCurrent sql.NullString
		var closeReason, closeComment, closedBy sql.NullString
		var closedAt, archivedAt sql.NullString
		var autoArch, delivered int
		if err := rows.Scan(
			&it.ID, &packetID, &outboxID, &it.Device, &remoteIP, &received,
			&pidRaw, &pidCurrent, &it.Reason, &it.Status, &closeReason, &closeComment,
			&closedBy, &closedAt, &autoArch, &archivedAt, &lastAction, &delivered,
		); err != nil {
			return nil, err
		}
		it.PacketID = packetID.String
		it.OutboxID = outboxID.String
		it.RemoteIP = remoteIP.String
		it.PidRaw = pidRaw.String
		it.PidCurrent = pidCurrent.String
		it.CloseReason = closeReason.String
		it.CloseComment = closeComment.String
		it.ClosedBy = closedBy.String
		it.ReceivedAt = parseTime(received)
		it.LastActionAt = parseTime(lastAction)
		it.AutoArchived = autoArch != 0
		it.DeliveredERA = delivered != 0
		if closedAt.Valid {
			t := parseTime(closedAt.String)
			it.ClosedAt = &t
		}
		if archivedAt.Valid {
			t := parseTime(archivedAt.String)
			it.ArchivedAt = &t
		}
		out = append(out, it)
	}
	return out, rows.Err()
}

func (r *Repo) AppendEvent(ctx context.Context, itemID, by, kind, oldV, newV, comment string) error {
	_, err := r.db.ExecContext(ctx, `
		INSERT INTO unmatched_events(item_id, at, by_user, kind, old_val, new_val, comment)
		VALUES (?,?,?,?,?,?,?)`,
		itemID, time.Now().UTC().Format(time.RFC3339Nano), nullStr(by), kind, nullStr(oldV), nullStr(newV), nullStr(comment),
	)
	return err
}

func (r *Repo) SetPid(ctx context.Context, id, by, oldV, newV string) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	_, err := r.db.ExecContext(ctx, `
		UPDATE unmatched_items SET pid_current=?, last_action_at=? WHERE id=? AND delivered_era=0`,
		newV, now, id,
	)
	if err != nil {
		return err
	}
	return r.AppendEvent(ctx, id, by, "id_changed", oldV, newV, "")
}

func (r *Repo) Unbind(ctx context.Context, id, by string) error {
	it, err := r.Get(ctx, id)
	if err != nil {
		return err
	}
	if it.DeliveredERA {
		return errors.New("already delivered to ERA")
	}
	old := it.PidCurrent
	_, err = r.db.ExecContext(ctx, `
		UPDATE unmatched_items SET pid_current=NULL, last_action_at=? WHERE id=?`,
		time.Now().UTC().Format(time.RFC3339Nano), id,
	)
	if err != nil {
		return err
	}
	return r.AppendEvent(ctx, id, by, "unbind", old, "", "")
}

func (r *Repo) Close(ctx context.Context, id, by, reason, comment string) error {
	now := time.Now().UTC()
	_, err := r.db.ExecContext(ctx, `
		UPDATE unmatched_items SET status=?, close_reason=?, close_comment=?, closed_by=?, closed_at=?,
			archived_at=?, last_action_at=?, auto_archived=0
		WHERE id=? AND status='OPEN'`,
		StatusArchived, reason, comment, by, now.Format(time.RFC3339Nano),
		now.Format(time.RFC3339Nano), now.Format(time.RFC3339Nano), id,
	)
	if err != nil {
		return err
	}
	return r.AppendEvent(ctx, id, by, "closed", "", reason, comment)
}

// ArchiveMovedToBoard closes open rows whose reason is now a board hint, not an operator hold.
func (r *Repo) ArchiveMovedToBoard(ctx context.Context, reasons []string) (int, error) {
	if r == nil || r.db == nil || len(reasons) == 0 {
		return 0, nil
	}
	want := map[string]struct{}{}
	for _, reason := range reasons {
		want[reason] = struct{}{}
	}
	rows, err := r.db.QueryContext(ctx, `SELECT id, reason FROM unmatched_items WHERE status=?`, StatusOpen)
	if err != nil {
		return 0, err
	}
	defer rows.Close()
	type hit struct{ id, reason string }
	var hits []hit
	for rows.Next() {
		var id, reason string
		if err := rows.Scan(&id, &reason); err != nil {
			return 0, err
		}
		if _, ok := want[reason]; ok {
			hits = append(hits, hit{id, reason})
		}
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	n := 0
	for _, it := range hits {
		res, err := r.db.ExecContext(ctx, `
			UPDATE unmatched_items SET status=?, close_reason=?, close_comment=?, closed_by=?, closed_at=?,
				archived_at=?, last_action_at=?, auto_archived=1
			WHERE id=? AND status='OPEN'`,
			StatusArchived, "moved_to_board", "moved to board", "system", now, now, now, it.id,
		)
		if err != nil {
			return n, err
		}
		aff, _ := res.RowsAffected()
		if aff == 0 {
			continue
		}
		n++
		_ = r.AppendEvent(ctx, it.id, "system", "auto_archived", it.reason, "moved_to_board", "moved to board")
	}
	return n, nil
}

func (r *Repo) AutoArchive(ctx context.Context, olderThan time.Time) (int, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT id FROM unmatched_items WHERE status='OPEN' AND received_at < ?`, olderThan.Format(time.RFC3339Nano))
	if err != nil {
		return 0, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return 0, err
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	now := time.Now().UTC().Format(time.RFC3339Nano)
	for _, id := range ids {
		_, err := r.db.ExecContext(ctx, `
			UPDATE unmatched_items SET status=?, auto_archived=1, archived_at=?, last_action_at=? WHERE id=? AND status='OPEN'`,
			StatusArchived, now, now, id,
		)
		if err != nil {
			return 0, err
		}
		_ = r.AppendEvent(ctx, id, "system", "auto_archived", StatusOpen, StatusArchived, "")
	}
	return len(ids), nil
}

func (r *Repo) PurgeRetention(ctx context.Context, olderThan time.Time) (int, error) {
	res, err := r.db.ExecContext(ctx, `
		DELETE FROM unmatched_items WHERE status=? AND archived_at IS NOT NULL AND archived_at < ?`,
		StatusArchived, olderThan.Format(time.RFC3339Nano),
	)
	if err != nil {
		return 0, err
	}
	n, _ := res.RowsAffected()
	return int(n), nil
}

func (r *Repo) Restore(ctx context.Context, id, by string) error {
	now := time.Now().UTC().Format(time.RFC3339Nano)
	_, err := r.db.ExecContext(ctx, `
		UPDATE unmatched_items SET status=?, close_reason=NULL, close_comment=NULL, closed_by=NULL,
			closed_at=NULL, auto_archived=0, archived_at=NULL, received_at=?, last_action_at=?
		WHERE id=? AND status=?`,
		StatusOpen, now, now, id, StatusArchived,
	)
	if err != nil {
		return err
	}
	return r.AppendEvent(ctx, id, by, "restored", StatusArchived, StatusOpen, "")
}

func (r *Repo) MarkDelivered(ctx context.Context, id string) error {
	_, err := r.db.ExecContext(ctx, `
		UPDATE unmatched_items SET delivered_era=1, last_action_at=? WHERE id=?`,
		time.Now().UTC().Format(time.RFC3339Nano), id,
	)
	return err
}

func (r *Repo) MarkClosedSuccess(ctx context.Context, id, by string) error {
	now := time.Now().UTC()
	_, err := r.db.ExecContext(ctx, `
		UPDATE unmatched_items SET status=?, closed_by=?, closed_at=?, last_action_at=? WHERE id=? AND status='OPEN'`,
		StatusClosed, by, now.Format(time.RFC3339Nano), now.Format(time.RFC3339Nano), id,
	)
	return err
}

func (r *Repo) Summary(ctx context.Context, pol Policy) (Summary, error) {
	var s Summary
	var oldest sql.NullString
	err := r.db.QueryRowContext(ctx, `SELECT COUNT(1), MIN(received_at) FROM unmatched_items WHERE status='OPEN'`).Scan(&s.Open, &oldest)
	if err != nil {
		return s, err
	}
	if oldest.Valid {
		s.OldestOpenAt = oldest.String
	}
	cutoff := time.Now().UTC().Add(-time.Duration(pol.HighlightHours) * time.Hour)
	_ = r.db.QueryRowContext(ctx, `SELECT COUNT(1) FROM unmatched_items WHERE status='OPEN' AND received_at < ?`, cutoff.Format(time.RFC3339Nano)).Scan(&s.OpenHighlighted)
	return s, nil
}

func parseTime(s string) time.Time {
	t, err := time.Parse(time.RFC3339Nano, s)
	if err != nil {
		t, _ = time.Parse(time.RFC3339, s)
	}
	return t.UTC()
}

func (it Item) Highlighted(now time.Time, pol Policy) bool {
	if it.Status != StatusOpen {
		return false
	}
	h := pol.HighlightHours
	if h <= 0 {
		h = 24
	}
	return now.Sub(it.ReceivedAt) >= time.Duration(h)*time.Hour
}
