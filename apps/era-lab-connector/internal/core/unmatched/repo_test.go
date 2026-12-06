package unmatched_test

import (
	"context"
	"database/sql"
	"testing"
	"time"

	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/unmatched"

	_ "modernc.org/sqlite"
)

func openTestDB(t *testing.T) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Migrate(db); err != nil {
		t.Fatal(err)
	}
	return db
}

func TestUpsertIdempotent(t *testing.T) {
	db := openTestDB(t)
	defer db.Close()
	r := unmatched.NewRepo(db)
	ctx := context.Background()
	rx := time.Now().UTC()
	in := unmatched.UpsertInput{
		ID: "item-1", PacketID: "pkt-1", Device: "mythic", ReceivedAt: rx, Reason: "no_id",
	}
	if err := r.Upsert(ctx, in); err != nil {
		t.Fatal(err)
	}
	in.Reason = "bad_id"
	if err := r.Upsert(ctx, in); err != nil {
		t.Fatal(err)
	}
	got, err := r.Get(ctx, "item-1")
	if err != nil {
		t.Fatal(err)
	}
	if got.Reason != "bad_id" {
		t.Fatalf("reason=%q want bad_id", got.Reason)
	}
}

func TestCloseRequiresCommentForOther(t *testing.T) {
	if err := unmatched.ValidateClose(unmatched.CloseOther, ""); err == nil {
		t.Fatal("expected error for empty other comment")
	}
	if err := unmatched.ValidateClose(unmatched.CloseQC, ""); err != nil {
		t.Fatal(err)
	}
}

func TestAutoArchiveAndRestore(t *testing.T) {
	db := openTestDB(t)
	defer db.Close()
	r := unmatched.NewRepo(db)
	ctx := context.Background()
	old := time.Now().UTC().Add(-10 * 24 * time.Hour)
	_ = r.Upsert(ctx, unmatched.UpsertInput{
		ID: "a1", Device: "mythic", ReceivedAt: old, Reason: "no_id",
	})
	n, err := r.AutoArchive(ctx, time.Now().UTC().Add(-7*24*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("archived=%d want 1", n)
	}
	it, _ := r.Get(ctx, "a1")
	if it.Status != unmatched.StatusArchived || !it.AutoArchived {
		t.Fatalf("status=%s auto=%v", it.Status, it.AutoArchived)
	}
	if err := r.Restore(ctx, "a1", "tech"); err != nil {
		t.Fatal(err)
	}
	it, _ = r.Get(ctx, "a1")
	if it.Status != unmatched.StatusOpen {
		t.Fatalf("status=%s want OPEN", it.Status)
	}
}

func TestHighlightPolicy(t *testing.T) {
	pol := unmatched.DefaultPolicy()
	it := unmatched.Item{
		Status: unmatched.StatusOpen, ReceivedAt: time.Now().UTC().Add(-25 * time.Hour),
	}
	if !it.Highlighted(time.Now().UTC(), pol) {
		t.Fatal("expected highlight")
	}
	it.ReceivedAt = time.Now().UTC().Add(-1 * time.Hour)
	if it.Highlighted(time.Now().UTC(), pol) {
		t.Fatal("unexpected highlight")
	}
}

func TestArchiveMovedToBoard(t *testing.T) {
	db := openTestDB(t)
	defer db.Close()
	r := unmatched.NewRepo(db)
	ctx := context.Background()
	_ = r.Upsert(ctx, unmatched.UpsertInput{ID: "m1", Device: "x", ReceivedAt: time.Now().UTC(), Reason: "not_collected"})
	_ = r.Upsert(ctx, unmatched.UpsertInput{ID: "m2", Device: "x", ReceivedAt: time.Now().UTC(), Reason: "bad_id"})
	n, err := r.ArchiveMovedToBoard(ctx, []string{"not_collected", "no_matching_service", "no_patient_orders"})
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("archived=%d want 1", n)
	}
	moved, err := r.Get(ctx, "m1")
	if err != nil {
		t.Fatal(err)
	}
	if moved.Status != unmatched.StatusArchived || moved.CloseReason != "moved_to_board" || !moved.AutoArchived {
		t.Fatalf("moved row %+v", moved)
	}
	kept, err := r.Get(ctx, "m2")
	if err != nil {
		t.Fatal(err)
	}
	if kept.Status != unmatched.StatusOpen {
		t.Fatalf("bad_id status=%s", kept.Status)
	}
}

func TestRetentionPurge(t *testing.T) {
	db := openTestDB(t)
	defer db.Close()
	r := unmatched.NewRepo(db)
	ctx := context.Background()
	_ = r.Upsert(ctx, unmatched.UpsertInput{
		ID: "p1", Device: "x", ReceivedAt: time.Now().UTC().Add(-120 * 24 * time.Hour), Reason: "no_id",
	})
	_ = r.Close(ctx, "p1", "u", unmatched.CloseQC, "")
	oldArch := time.Now().UTC().Add(-100 * 24 * time.Hour).Format(time.RFC3339Nano)
	_, _ = db.Exec(`UPDATE unmatched_items SET archived_at=? WHERE id='p1'`, oldArch)
	n, err := r.PurgeRetention(ctx, time.Now().UTC().Add(-90*24*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("purged=%d want 1", n)
	}
}
