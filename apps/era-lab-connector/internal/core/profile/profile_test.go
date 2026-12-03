package profile_test

import (
	"testing"

	"era/lab-connector/internal/core/profile"
)

func TestMindrayExtractQC(t *testing.T) {
	p, err := profile.LoadBuiltin("mindray.bs-240pro.hl7v231")
	if err != nil {
		t.Fatal(err)
	}
	get := func(sel string) string {
		switch sel {
		case "OBR-2":
			return "0000123455"
		case "OBR-3":
			return "S1"
		case "MSH-16":
			return "2"
		case "OBX-3.1":
			return "GLU"
		case "OBX-4":
			return "Glucose (GOD-POD Method)"
		case "OBX-5":
			return "5.1"
		case "OBX-6":
			return "mmol/L"
		case "OBX-8":
			return "N"
		default:
			return ""
		}
	}
	rs := p.Extract(get)
	if rs.Kind != "qc" {
		t.Fatalf("kind %q", rs.Kind)
	}
	if len(rs.Lines) != 1 || rs.Lines[0].Value != "5.1" {
		t.Fatalf("lines %+v", rs.Lines)
	}
	mode, err := p.EffectiveSendMode()
	if err != nil {
		t.Fatal(err)
	}
	if mode != "AUTO_SEND" && p.Status != profile.StatusUnverified {
		t.Fatalf("mode %q", mode)
	}
}

func TestExtractAllOBX(t *testing.T) {
	p, err := profile.LoadBuiltin("mindray.bs-240pro.hl7v231")
	if err != nil {
		t.Fatal(err)
	}
	vals := []string{"5.8", "4.1"}
	names := []string{"Glucose (GOD-POD Method)", "Urea"}
	rs := p.ExtractAll(2, func(n int, sel string) string {
		switch sel {
		case "OBX-4":
			return names[n]
		case "OBX-5":
			return vals[n]
		case "OBX-6":
			return "mmol/L"
		default:
			return ""
		}
	}, func(sel string) string {
		if sel == "MSH-16" {
			return "0"
		}
		return ""
	})
	if len(rs.Lines) != 2 {
		t.Fatalf("want 2 lines got %d", len(rs.Lines))
	}
	if rs.Lines[1].Value != "4.1" || rs.Lines[1].TestName != "Urea" {
		t.Fatalf("%+v", rs.Lines[1])
	}
}

func TestUnverifiedForcesTechReview(t *testing.T) {
	p := &profile.Profile{Status: profile.StatusUnverified, SendMode: "AUTO_SEND"}
	mode, err := p.EffectiveSendMode()
	if err != nil {
		t.Fatal(err)
	}
	if mode != "TECH_REVIEW" {
		t.Fatal(mode)
	}
}
