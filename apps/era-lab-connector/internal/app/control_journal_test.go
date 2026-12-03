package app

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/unmatched"

	_ "modernc.org/sqlite"
)

func TestControlFrameJournalNoUnmatchedRow(t *testing.T) {
	dir := t.TempDir()
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i)
	}
	dbPath := filepath.Join(dir, "connector.db")
	db, err := store.Open(dbPath, key)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := &ConnectorService{dataRoot: dir, db: db, umPolicyStore: unmatched.NewPolicyStore(dir)}
	meta := capture.PacketMeta{
		ID: "ctrl-1", Device: "mythic", Kind: "connect", ReceivedAt: time.Now().UTC().Format(time.RFC3339Nano),
	}
	s.recordControlJournal(meta)
	repo := unmatched.NewRepo(db.SQL())
	n, _ := repo.ListByStatus(context.Background(), unmatched.StatusOpen, 10)
	if len(n) != 0 {
		t.Fatalf("unmatched open rows=%d want 0", len(n))
	}
	var cnt int
	err = db.SQL().QueryRow(`SELECT COUNT(1) FROM diagnostic_journal`).Scan(&cnt)
	if err != nil || cnt == 0 {
		t.Fatalf("journal count=%d err=%v", cnt, err)
	}
}
