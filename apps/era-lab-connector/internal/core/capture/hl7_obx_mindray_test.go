package capture

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/parser"
)

func TestMindrayOBX_LymphAbsoluteCounts(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "testdata", "frames", "mindray", "mindray_lymph_obx.hl7"))
	if err != nil {
		t.Fatal(err)
	}
	msg, err := parser.ParseHL7(normalizeHL7(raw))
	if err != nil {
		t.Fatal(err)
	}
	obx := msg.SegmentsOf("OBX")
	if len(obx) < 4 {
		t.Fatalf("want >=4 OBX got %d", len(obx))
	}

	// Normal rows: value numeric, ref is range, unit once.
	for i, wantVal := range []string{"2.1", "0.4", "3.5"} {
		name, code, val, units, ref := hl7ObxFields(msg, i)
		if val != wantVal {
			t.Fatalf("OBX[%d] val=%q want %q (name=%s code=%s)", i, val, wantVal, name, code)
		}
		if units != "#" {
			t.Fatalf("OBX[%d] units=%q", i, units)
		}
		if !looksNumericRange(ref) {
			t.Fatalf("OBX[%d] ref=%q want range", i, ref)
		}
		if looksNumericRange(val) {
			t.Fatalf("OBX[%d] value must not be a range", i)
		}
	}

	// Misplaced range in OBX-5 with no alternate observation → empty value, range in ref.
	_, _, val, units, ref := hl7ObxFields(msg, 3)
	if looksNumericRange(val) {
		t.Fatalf("misplaced range must not stay in value: %q", val)
	}
	if val != "" {
		t.Fatalf("want empty value when only range present, got %q", val)
	}
	if !looksNumericRange(ref) {
		t.Fatalf("ref should hold range, got %q units=%q", ref, units)
	}
}

func TestLooksNumericRange_MythicStyleLimitsNotPoint(t *testing.T) {
	if !looksNumericRange("0.9-5.0") {
		t.Fatal("expected range")
	}
	if !looksNumericRange("0.9-5.0 #") {
		t.Fatal("expected range with trailing unit")
	}
	if looksNumericRange("2.0") {
		t.Fatal("point value must not look like range")
	}
}
