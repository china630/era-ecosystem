package codemap_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"era/lab-connector/internal/core/codemap"
	"era/lab-connector/internal/core/driver/mythicc2"
	"era/lab-connector/internal/core/labmap"
)

func TestMythicHGBUnitFactor(t *testing.T) {
	tbl := codemap.NewTable("mythic", nil, labmap.New(""))
	v, manual := tbl.UnitTransform("HGB", "HGB", "12.8")
	if manual || v != "128" {
		t.Fatalf("HGB 12.8 => %q manual=%v want 128", v, manual)
	}
	v, _ = tbl.UnitTransform("MCHC", "MCHC", "32.8")
	if v != "328" {
		t.Fatalf("MCHC => %q", v)
	}
}

func TestPctResolvesPLTPCT(t *testing.T) {
	tbl := codemap.NewTable("mythic", nil, labmap.New(""))
	an, svc, ok := tbl.Resolve("PCT")
	if !ok || an != "PLT-PCT" || svc != "LAB-CBC" {
		t.Fatalf("PCT => %q/%q ok=%v", an, svc, ok)
	}
}

func TestPDWManualOnly(t *testing.T) {
	tbl := codemap.NewTable("mythic", nil, labmap.New(""))
	_, manual := tbl.UnitTransform("PDW", "PDW", "14.4")
	if !manual {
		t.Fatal("PDW must be manual-only until unit verified")
	}
}

func TestMatchKeysIncludesServiceCode(t *testing.T) {
	tbl := codemap.NewTable("mythic", nil, labmap.New(""))
	keys := tbl.MatchKeys([]string{"WBC", "HGB"})
	if _, ok := keys["LAB-CBC"]; !ok {
		t.Fatalf("keys %v", keys)
	}
	if _, ok := keys["WBC"]; !ok {
		t.Fatal("missing WBC analyte key")
	}
}

func TestUnitFactorFromEntryOverridesBuiltin(t *testing.T) {
	f2 := 2.0
	tbl := codemap.NewTable("mythic", []codemap.Entry{
		{DeviceCode: "HGB", AnalyteCode: "HGB", UnitFactor: &f2},
	}, labmap.New(""))
	v, _ := tbl.UnitTransform("HGB", "HGB", "10")
	if v != "20" {
		t.Fatalf("got %q", v)
	}
}

func TestFixtureHGBConverted(t *testing.T) {
	dir := filepath.Join("..", "capture", "testdata", "lab-2026-12-03")
	raw, err := os.ReadFile(filepath.Join(dir, "cap_130f47c060f2a50a.bin"))
	if err != nil {
		t.Fatal(err)
	}
	fr, err := mythicc2.ParseFrame(raw)
	if err != nil {
		t.Fatal(err)
	}
	tbl := codemap.NewTable("mythic", nil, labmap.New(""))
	for _, p := range fr.Params {
		if p.Code != "HGB" {
			continue
		}
		val := strings.TrimSpace(p.Value)
		v, _ := tbl.UnitTransform("HGB", "HGB", val)
		if v != "128" {
			t.Fatalf("fixture HGB %q => %q want 128", val, v)
		}
		return
	}
	t.Fatal("no HGB in fixture")
}
