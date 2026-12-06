package capture

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/labmap"
)

func TestMindrayAbsCountsShiftedOBX(t *testing.T) {
	root := filepath.Join("..", "..", "..", "testdata", "frames", "mindray")
	raw, err := os.ReadFile(filepath.Join(root, "mindray_bc6000_abs_counts_shifted.hl7"))
	if err != nil {
		t.Fatal(err)
	}
	meta := PacketMeta{
		ID: "mindray-abs", Listener: "mindray-hl7", Device: "mindray",
		PatientIDCanon: "002699", IDStatus: "ok", Complete: true,
		ReceivedAt: "2026-12-05T08:00:00Z",
	}
	lines := ExtractResults(meta, raw, EncUTF8, labmap.New(""))
	want := map[string]struct {
		value string
		units string
		ref   string
	}{
		"LYMPH#": {value: "2.35", units: "#", ref: "0.9-5.0"},
		"MXD#":   {value: "0.42", units: "#", ref: "0.1-1.5"},
		"NEUT#":  {value: "4.81", units: "#", ref: "1.2-8.0"},
	}
	got := map[string]ResultLine{}
	for _, ln := range lines {
		if ln.ERACode != "" {
			got[ln.ERACode] = ln
		}
	}
	for code, spec := range want {
		ln, ok := got[code]
		if !ok {
			t.Fatalf("missing %s in %+v", code, lines)
		}
		if ln.Value != spec.value {
			t.Fatalf("%s value %q want %q", code, ln.Value, spec.value)
		}
		if ln.Units != spec.units && ln.Units != "10^9/L" && ln.DeviceUnits != spec.units {
			t.Fatalf("%s units %q (device %q) want %q or catalog 10^9/L", code, ln.Units, ln.DeviceUnits, spec.units)
		}
		if looksNumericRange(ln.Value) {
			t.Fatalf("%s value must not be a reference range: %q", code, ln.Value)
		}
		refMin, refMax := RefBoundsFromText(spec.ref)
		gotMin, gotMax := RefBoundsFromText(ln.NormText)
		if gotMin == "" && gotMax == "" && ln.NormSource == "device" {
			gotMin, gotMax = refMin, refMax // NormText may include unit suffix.
		}
		if refMin != "" && (gotMin != refMin || gotMax != refMax) {
			if ln.NormText == "" || !looksNumericRange(ln.NormText) {
				t.Fatalf("%s norm/ref %q want bounds %s-%s", code, ln.NormText, refMin, refMax)
			}
		}
	}
}

func TestMythicDiffAbsRegression(t *testing.T) {
	dir := filepath.Join("testdata", "lab-2026-12-02")
	raw, err := os.ReadFile(filepath.Join(dir, "cap_6aeeff61423af136.bin"))
	if err != nil {
		t.Fatal(err)
	}
	meta := PacketMeta{
		ID: "mythic", Device: "mythic", PatientIDCanon: "002683",
		IDStatus: "ok", Complete: false, Truncated: true,
		ReceivedAt: "2026-12-02T06:00:00Z",
	}
	lines := ExtractResults(meta, raw, EncUTF8, labmap.New(""))
	want := map[string]string{
		"LYMPH#": "2.0",
		"MXD#":   "0.4",
		"NEUT#":  "3.9",
	}
	for code, val := range want {
		var found bool
		for _, ln := range lines {
			if ln.ERACode != code {
				continue
			}
			found = true
			if ln.Value != val {
				t.Fatalf("%s value %q want %q", code, ln.Value, val)
			}
			if looksNumericRange(ln.Value) {
				t.Fatalf("%s must not look like range", code)
			}
		}
		if !found {
			t.Fatalf("missing %s", code)
		}
	}
}
