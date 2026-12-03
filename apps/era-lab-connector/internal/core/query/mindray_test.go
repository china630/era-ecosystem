package query_test

import (
	"strings"
	"testing"

	"era/lab-connector/internal/core/ack"
	"era/lab-connector/internal/core/match"
	"era/lab-connector/internal/core/query"
)

func TestHostQueryNF(t *testing.T) {
	bc, _ := match.FormatCounter(123)
	raw := "MSH|^~\\&|DEV|LAB|ERA|CONN|20260101120000||QRY^Q02|CTRL|P|2.3.1\r" +
		"QRD|1|R|D|" + bc + "|||RD|\r"
	r := &query.Responder{
		Host: query.HostQuery{Enabled: true, BarcodeField: "QRD-8"},
		ACK:  ack.NewHL7ACK(),
		Find: func(barcode string) ([]string, bool) { return nil, false },
	}
	out, err := r.Handle(raw)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "NF") {
		t.Fatalf("%s", out)
	}
}

func TestHostQueryDSR(t *testing.T) {
	bc, _ := match.FormatCounter(124)
	raw := "MSH|^~\\&|DEV|LAB|ERA|CONN|20260101120000||QRY^Q02|CTRL2|P|2.3.1\r" +
		"QRD|1|R|D|||||" + bc + "|||RD|\r"
	r := &query.Responder{
		Host: query.HostQuery{Enabled: true},
		ACK:  ack.NewHL7ACK(),
		Find: func(barcode string) ([]string, bool) {
			return []string{bc, "GLU", "ALT"}, true
		},
	}
	out, err := r.Handle(raw)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(out, "DSR^Q03") {
		t.Fatal(out)
	}
	if strings.Contains(strings.ToUpper(out), "PATIENT") {
		t.Fatal("phi leak")
	}
}
