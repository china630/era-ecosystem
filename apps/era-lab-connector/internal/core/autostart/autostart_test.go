package autostart_test

import (
	"testing"

	"era/lab-connector/internal/core/autostart"
)

func TestFakeAutostart(t *testing.T) {
	f := &autostart.Fake{Path: `D:\app\era-lab-connector.exe`}
	if f.Enabled() {
		t.Fatal("default off")
	}
	if err := f.Set(true); err != nil || !f.Enabled() {
		t.Fatal(err)
	}
	if err := f.Set(false); err != nil || f.Enabled() {
		t.Fatal(err)
	}
}
