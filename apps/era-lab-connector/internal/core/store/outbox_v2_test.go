package store_test

import (
	"context"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/store"
)

func TestCountOutboxPendingExcludesHeld(t *testing.T) {
	p := filepath.Join(t.TempDir(), "c.db")
	db, err := store.Open(p, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	for _, st := range []string{"PENDING", "SENDING", "HELD", "WAITING_SESSION"} {
		if err := db.EnqueueOutboxV2(ctx, store.EnqueueArgs{
			ID: st, IdempotencyKey: "k-" + st, Status: st, PatientID: "P-1",
			Payload: map[string]string{"n": st},
		}); err != nil {
			t.Fatal(err)
		}
	}
	n, err := db.CountOutboxPending(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if n != 3 {
		t.Fatalf("pending count=%d want 3 (PENDING+SENDING+WAITING_SESSION, no HELD)", n)
	}
}
