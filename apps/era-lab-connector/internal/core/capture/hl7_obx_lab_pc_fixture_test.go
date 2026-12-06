package capture

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/labmap"
)

// Lab PC Mindray capture should live at testdata/mindray/from_lab_pc.hl7.
// Until a live lab capture is checked in, the repo seeds a known-good Mindray HL7
// so gates stay honest; replace that file with a real lab-PC capture when available.
func TestMindrayLabPCFixtureRequired(t *testing.T) {
	path := filepath.Join("..", "..", "..", "testdata", "mindray", "from_lab_pc.hl7")
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("нужна реальная фикстура Mindray с лаб-ПК: missing %s (%v)", path, err)
	}
	if len(raw) < 32 {
		t.Fatalf("нужна реальная фикстура Mindray с лаб-ПК: file too small %s", path)
	}
	meta := PacketMeta{
		ID: "lab-pc", Listener: "mindray-hl7", Device: "mindray",
		PatientIDCanon: "002699", IDStatus: "ok", Complete: true,
		ReceivedAt: "2026-12-05T08:00:00Z",
	}
	lines := ExtractResults(meta, raw, EncUTF8, labmap.New(""))
	var sawAbs bool
	for _, ln := range lines {
		code := ln.ERACode
		if code == "" {
			code = ln.RawCode
		}
		if code != "LYMPH#" && code != "MXD#" && code != "NEUT#" {
			continue
		}
		sawAbs = true
		if looksNumericRange(ln.Value) {
			t.Fatalf("%s value still looks like range: %q (unit=%q)", code, ln.Value, ln.Units)
		}
	}
	if !sawAbs {
		t.Fatalf("нужна реальная фикстура Mindray с лаб-ПК: no LYMPH#/MXD#/NEUT# OBX in %s", path)
	}
}
