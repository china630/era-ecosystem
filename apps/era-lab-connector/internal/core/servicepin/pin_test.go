package servicepin_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/servicepin"
)

func TestHashAndVerify(t *testing.T) {
	h, err := servicepin.Hash("1234")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(h, servicepin.PrefixBcrypt) {
		t.Fatalf("prefix %q", h)
	}
	if strings.Contains(h, "1234") {
		t.Fatal("pin leaked into hash storage")
	}
	if err := servicepin.Verify(h, "1234"); err != nil {
		t.Fatal(err)
	}
	if err := servicepin.Verify(h, "9999"); err != servicepin.ErrWrongPIN {
		t.Fatalf("want wrong pin got %v", err)
	}
}

func TestMigratePlain(t *testing.T) {
	h, migrated, err := servicepin.MigratePlainIfNeeded("plain:5678")
	if err != nil || !migrated {
		t.Fatalf("%v migrated=%v", err, migrated)
	}
	if err := servicepin.Verify(h, "5678"); err != nil {
		t.Fatal(err)
	}
	h2, migrated2, err := servicepin.MigratePlainIfNeeded(h)
	if err != nil || migrated2 || h2 != h {
		t.Fatalf("idempotent bcrypt failed")
	}
}

func TestGuardLockout(t *testing.T) {
	h, err := servicepin.Hash("1111")
	if err != nil {
		t.Fatal(err)
	}
	g := servicepin.NewGuard()
	for i := 0; i < servicepin.MaxFails-1; i++ {
		if err := g.Check(h, "0000"); err != servicepin.ErrWrongPIN {
			t.Fatalf("attempt %d: %v", i, err)
		}
	}
	if err := g.Check(h, "0000"); err != servicepin.ErrLocked {
		t.Fatalf("want locked got %v", err)
	}
	ok, d := g.Locked()
	if !ok || d <= 0 {
		t.Fatalf("locked %v %v", ok, d)
	}
	// correct pin while locked still locked
	if err := g.Check(h, "1111"); err != servicepin.ErrLocked {
		t.Fatal(err)
	}
}

func TestSettingsMigrationNoPlainLeft(t *testing.T) {
	dir := t.TempDir()
	p := filepath.Join(dir, "settings.yaml")
	raw := "version: 1\nlanguage: az\ntimezone: Asia/Baku\nservice:\n  servicePin: \"plain:4242\"\n"
	if err := os.WriteFile(p, []byte(raw), 0o600); err != nil {
		t.Fatal(err)
	}
	s, err := appconfig.LoadAndMigratePIN(p)
	if err != nil {
		t.Fatal(err)
	}
	if servicepin.IsPlain(s.Service.ServicePIN) {
		t.Fatal("still plain")
	}
	b, err := os.ReadFile(p)
	if err != nil {
		t.Fatal(err)
	}
	body := string(b)
	if strings.Contains(body, "plain:") || strings.Contains(body, "4242") {
		t.Fatalf("settings still contains plaintext pin: %s", body)
	}
	if err := servicepin.Verify(s.Service.ServicePIN, "4242"); err != nil {
		t.Fatal(err)
	}
	_ = time.Second
}
