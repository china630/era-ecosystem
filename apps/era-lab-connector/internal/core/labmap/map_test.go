package labmap_test

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/labmap"
)

func TestBuiltinMindrayFinecareMythic(t *testing.T) {
	m := labmap.New("")
	cases := []struct {
		dev, name, code, era string
		ign                  bool
	}{
		{"mindray", "Glucose (GOD-POD Method)", "", "GLU", false},
		{"mindray", "Alanine Aminotransferase", "", "ALT", false},
		{"mindray", "Aspartate Aminotransferase", "", "AST", false},
		{"mindray", "Creatinine (Sarcosine Oxidase Method)", "", "CREA", false},
		{"mindray", "AST/ALT", "", "", true},
		{"finecare", "T3", "27", "TT3", false},
		{"finecare", "Vitamin D", "30", "VITD", false},
		{"mythic", "WBC", "WBC", "WBC", false},
		{"mythic", "LYM%", "LYM%", "LYMPH%", false},
		{"mythic", "RDW", "RDW", "RDW-CV", false},
	}
	for _, tc := range cases {
		o := m.Map(tc.dev, tc.name, tc.code)
		if tc.ign {
			if !o.Ignored {
				t.Fatalf("%s %s want ignored", tc.dev, tc.name)
			}
			continue
		}
		if o.ERA != tc.era {
			t.Fatalf("%s %s => %q want %q unknown=%v", tc.dev, tc.name, o.ERA, tc.era, o.Unknown)
		}
	}
}

func TestFixturesExtract(t *testing.T) {
	dir := filepath.Join("..", "capture", "testdata", "lab-2026-12-02")
	m := labmap.New("")
	load := func(name string) []byte {
		b, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			t.Fatalf("fixtures: %v", err)
		}
		return b
	}
	meta := capture.PacketMeta{ID: "t", Device: "mindray", PatientIDCanon: "002684", IDStatus: "ok", Complete: true, ReceivedAt: "2026-12-02T06:00:00Z"}
	lines := capture.ExtractResults(meta, load("cap_94719f59c5eb8056.bin"), capture.EncLatin1, m)
	var codes []string
	for _, l := range lines {
		if l.Ignored {
			continue
		}
		codes = append(codes, l.ERACode)
		if l.PanelCode != "LAB-BIOCHEM-PREMIUM" && l.ERACode != "" {
			t.Fatalf("panel %s for %s", l.PanelCode, l.ERACode)
		}
	}
	need := map[string]bool{"GLU": false, "ALT": false, "AST": false, "CREA": false}
	for _, c := range codes {
		if _, ok := need[c]; ok {
			need[c] = true
		}
	}
	for c, ok := range need {
		if !ok {
			t.Fatalf("missing %s in %v", c, codes)
		}
	}

	meta.Device = "finecare"
	meta.PatientIDCanon = "002684"
	fl := capture.ExtractResults(meta, load("cap_d7193ccb5f8238fe.bin"), capture.EncUTF8, m)
	foundT3 := false
	for _, l := range fl {
		if l.ERACode == "TT3" && l.Flag == "NORMAL" {
			foundT3 = true
		}
	}
	if !foundT3 {
		t.Fatalf("T3/TT3 NORMAL not found: %+v", fl)
	}

	meta.Device = "mythic"
	meta.Complete = false
	meta.Truncated = true
	ml := capture.ExtractResults(meta, load("cap_6aeeff61423af136.bin"), capture.EncUTF8, m)
	if len(ml) < 15 {
		t.Fatalf("mythic lines %d", len(ml))
	}
	for _, l := range ml {
		if !l.PacketIncomplete {
			t.Fatal("expected incomplete")
		}
	}
}
