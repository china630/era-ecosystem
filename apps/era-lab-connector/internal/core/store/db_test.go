package store_test

import (
	"context"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/audit"
	"era/lab-connector/internal/core/store"
)

func TestMigrateIdempotent(t *testing.T) {
	p := filepath.Join(t.TempDir(), "c.db")
	key := make([]byte, 32)
	db, err := store.Open(p, key)
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db2, err := store.Open(p, key)
	if err != nil {
		t.Fatal(err)
	}
	defer db2.Close()
}

func TestEncryptedInbound(t *testing.T) {
	p := filepath.Join(t.TempDir(), "c.db")
	key := make([]byte, 32)
	key[0] = 9
	db, err := store.Open(p, key)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	raw := []byte("MSH|secretPID\r")
	if err := db.InsertInbound(context.Background(), "m1", "dev1", "127.0.0.1", "mllp", raw); err != nil {
		t.Fatal(err)
	}
	blob, err := db.RawWithoutKey(p, "m1")
	if err != nil {
		t.Fatal(err)
	}
	if string(blob) == string(raw) {
		t.Fatal("raw should be encrypted at rest")
	}
}

func TestOutboxAndAudit(t *testing.T) {
	p := filepath.Join(t.TempDir(), "c.db")
	db, err := store.Open(p, make([]byte, 32))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	if err := db.EnqueueOutbox(ctx, "o1", "idem1", map[string]string{"x": "1"}); err != nil {
		t.Fatal(err)
	}
	chain := audit.NewChain()
	if err := db.AppendAudit(ctx, chain, "u1", "MATCH", map[string]string{"barcode": "0000000001"}); err != nil {
		t.Fatal(err)
	}
	rows, err := db.ClaimOutboxPending(ctx)
	if err != nil || len(rows) != 1 {
		t.Fatal(rows, err)
	}
}
