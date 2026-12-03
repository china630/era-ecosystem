package store_test

import (
	"context"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/store"
)

func TestReviewFlagPersists(t *testing.T) {
	p := filepath.Join(t.TempDir(), "c.db")
	db, err := store.Open(p, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	if err := db.SetReviewed(ctx, store.ReviewKindPacket, "pkt1", true, "tech1"); err != nil {
		t.Fatal(err)
	}
	ok, err := db.IsReviewed(ctx, store.ReviewKindPacket, "pkt1")
	if err != nil || !ok {
		t.Fatalf("reviewed=%v err=%v", ok, err)
	}
	db2, err := store.Open(p, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	defer db2.Close()
	ok, err = db2.IsReviewed(ctx, store.ReviewKindPacket, "pkt1")
	if err != nil || !ok {
		t.Fatalf("after reopen reviewed=%v err=%v", ok, err)
	}
}
