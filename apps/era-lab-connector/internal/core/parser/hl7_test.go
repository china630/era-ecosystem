package parser_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"era/lab-connector/internal/core/parser"
)

func TestEscapeAndRepeats(t *testing.T) {
	// Mindray: OBR-2 = barcode, OBR-3 = device sample id; MSH-16 = kind (0 patient).
	raw := "MSH|^~\\&|LAB|DEV|||20260101120000||ORU^R01|1|P|2.3.1||||0\r" +
		"OBR|1|0000123455|SID001||||20260101120000\r" +
		"OBX|1|NM|GLU^Glucose||5.6|mmol/L||||F\r"
	msg, err := parser.ParseHL7(raw)
	if err != nil {
		t.Fatal(err)
	}
	if msg.Get("OBR-2") != "0000123455" {
		t.Fatalf("barcode %q", msg.Get("OBR-2"))
	}
	if msg.Get("OBR-3") != "SID001" {
		t.Fatalf("sample id %q", msg.Get("OBR-3"))
	}
	if msg.Get("OBX-3.1") != "GLU" {
		t.Fatalf("code %q", msg.Get("OBX-3.1"))
	}
	if msg.Get("MSH-16") != "0" {
		t.Fatalf("kind %q", msg.Get("MSH-16"))
	}
}

func TestSyntheticFixture(t *testing.T) {
	root := filepath.Join("..", "..", "..", "testdata", "mindray", "oru_patient.SYNTHETIC.hl7")
	b, err := os.ReadFile(root)
	if err != nil {
		t.Skip("fixture missing")
	}
	msg, err := parser.ParseHL7(string(b))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(msg.MessageType(), "ORU") {
		t.Fatal("expected ORU")
	}
}

func TestGetNAllOBX(t *testing.T) {
	raw := "MSH|^~\\&|LAB|DEV|||20260101120000||ORU^R01|1|P|2.3.1||||0\r" +
		"OBR|1|0000123455|SID001||||20260101120000\r" +
		"OBX|1|NM||Glucose|5.8|mmol/L||||F\r" +
		"OBX|2|NM||Urea|4.1|mmol/L||||F\r"
	msg, err := parser.ParseHL7(raw)
	if err != nil {
		t.Fatal(err)
	}
	if len(msg.SegmentsOf("OBX")) != 2 {
		t.Fatalf("obx count %d", len(msg.SegmentsOf("OBX")))
	}
	if msg.Get("OBX-5") != "5.8" {
		t.Fatalf("Get first only %q", msg.Get("OBX-5"))
	}
	if msg.GetN("OBX", 1, "OBX-5") != "4.1" {
		t.Fatalf("GetN second %q", msg.GetN("OBX", 1, "OBX-5"))
	}
	if parser.GetFrom(msg.SegmentsOf("OBX")[1], "OBX-4") != "Urea" {
		t.Fatal("GetFrom")
	}
}
