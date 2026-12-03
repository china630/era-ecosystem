package secrets_test

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/secrets"
)

func TestInstallIDStable(t *testing.T) {
	dir := t.TempDir()
	a, err := secrets.LoadOrCreateInstallID(dir)
	if err != nil || len(a) < 8 {
		t.Fatalf("first: %v %q", err, a)
	}
	b, err := secrets.LoadOrCreateInstallID(dir)
	if err != nil || a != b {
		t.Fatalf("stable: %q vs %q err=%v", a, b, err)
	}
	if _, err := os.Stat(filepath.Join(dir, "install.id")); err != nil {
		t.Fatal(err)
	}
}
