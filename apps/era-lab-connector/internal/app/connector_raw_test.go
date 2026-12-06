package app

import (
	"testing"

	"era/lab-connector/internal/core/capture"
)

func TestBuildRawResultsPayloadDeviceNameUsesListener(t *testing.T) {
	s := &ConnectorService{}
	meta := capture.PacketMeta{
		Listener: "mindray-hl7",
		Device:   "mindray",
	}
	lines := []capture.ResultLine{{
		RawName: "",
		RawCode: "LYMPH#",
		ERACode: "LYMPH#",
		Value:   "2.35",
		Units:   "#",
	}}
	body := s.buildRawResultsPayload(meta, lines, "sha", "", "", "", "idem")
	rawLines, ok := body["lines"].([]map[string]any)
	if !ok || len(rawLines) != 1 {
		t.Fatalf("lines: %#v", body["lines"])
	}
	if got := rawLines[0]["deviceName"]; got != "mindray-hl7" {
		t.Fatalf("deviceName %v want mindray-hl7", got)
	}
	if rawLines[0]["vendor"] == "" || rawLines[0]["protocol"] == "" {
		t.Fatalf("vendor/protocol missing: %#v", rawLines[0])
	}
	if rawLines[0]["deviceName"] == "LYMPH#" {
		t.Fatal("deviceName must not be the analyte raw name")
	}
}
