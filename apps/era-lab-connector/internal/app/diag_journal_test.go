package app

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/unmatched"

	_ "modernc.org/sqlite"
)

func TestDeviceErrorRecoveryJournalSurvivesRestart(t *testing.T) {
	dir := t.TempDir()
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i + 3)
	}
	dbPath := filepath.Join(dir, "connector.db")

	t1 := time.Date(2026, 12, 6, 10, 0, 0, 0, time.UTC)
	t2 := time.Date(2026, 12, 6, 10, 5, 30, 0, time.UTC)

	db1, err := store.Open(dbPath, key)
	if err != nil {
		t.Fatal(err)
	}
	if err := unmatched.AppendDiagnosticJournal(context.Background(), db1.SQL(), t1, "mindray-1", "device_error", "bind: address already in use", ""); err != nil {
		t.Fatal(err)
	}
	if err := unmatched.AppendDiagnosticJournal(context.Background(), db1.SQL(), t2, "mindray-1", "device_recovered", "", ""); err != nil {
		t.Fatal(err)
	}
	if err := db1.Close(); err != nil {
		t.Fatal(err)
	}

	db2, err := store.Open(dbPath, key)
	if err != nil {
		t.Fatal(err)
	}
	defer db2.Close()

	list, err := unmatched.ListDiagnosticJournal(context.Background(), db2.SQL(), 50)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 {
		t.Fatalf("journal rows=%d want 2: %+v", len(list), list)
	}
	// Newest first.
	if list[0].Kind != "device_recovered" {
		t.Fatalf("newest kind=%q want device_recovered", list[0].Kind)
	}
	if list[1].Kind != "device_error" {
		t.Fatalf("older kind=%q want device_error", list[1].Kind)
	}
	if !stringsHasPrefixTime(list[1].At, t1) {
		t.Fatalf("error at=%q want %s", list[1].At, t1.Format(time.RFC3339Nano))
	}
	if !stringsHasPrefixTime(list[0].At, t2) {
		t.Fatalf("recovered at=%q want %s", list[0].At, t2.Format(time.RFC3339Nano))
	}
}

func TestDiagnosticJournalDedupConsecutive(t *testing.T) {
	dir := t.TempDir()
	key := make([]byte, 32)
	dbPath := filepath.Join(dir, "connector.db")
	db, err := store.Open(dbPath, key)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()

	t0 := time.Date(2026, 12, 6, 11, 0, 0, 0, time.UTC)
	for i := 0; i < 3; i++ {
		at := t0.Add(time.Duration(i) * time.Minute)
		if err := unmatched.AppendDiagnosticJournal(context.Background(), db.SQL(), at, "ERA", "heartbeat_fail", "timeout", ""); err != nil {
			t.Fatal(err)
		}
	}
	list, err := unmatched.ListDiagnosticJournal(context.Background(), db.SQL(), 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 {
		t.Fatalf("rows=%d want 1 after dedup: %+v", len(list), list)
	}
	if list[0].Count != 3 {
		t.Fatalf("count=%d want 3", list[0].Count)
	}
	if !stringsHasPrefixTime(list[0].At, t0) {
		t.Fatalf("first at=%q", list[0].At)
	}
	if !stringsHasPrefixTime(list[0].AtEnd, t0.Add(2*time.Minute)) {
		t.Fatalf("atEnd=%q", list[0].AtEnd)
	}
}

func stringsHasPrefixTime(got string, want time.Time) bool {
	prefix := want.UTC().Format(time.RFC3339)
	return len(got) >= len(prefix) && got[:len(prefix)] == prefix
}
