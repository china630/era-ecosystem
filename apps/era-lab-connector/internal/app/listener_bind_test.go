package app

import (
	"testing"

	"era/lab-connector/internal/core/capture"
)

func TestAutoBindListeners(t *testing.T) {
	listeners := []capture.ListenerConfig{
		{Name: "Hematology", Device: "mindray"},
		{Name: "spare", Device: "other", Transport: "tcp-server"},
		{Name: "already", Device: "mindray", EraDeviceID: "keep"},
	}
	devices := []eraBindDevice{
		{ID: "dev-1", Name: "Hematology", Vendor: "Mindray", Model: "BS", Protocol: "HL7"},
		{ID: "dev-2", Name: "Chemistry", Vendor: "Mindray", Model: "AU", Protocol: "HL7"},
	}
	out, changed := autoBindListeners(listeners, devices)
	if !changed {
		t.Fatal("expected a bind")
	}
	if out[0].EraDeviceID != "dev-1" {
		t.Fatalf("name match got %q", out[0].EraDeviceID)
	}
	if out[1].EraDeviceID != "" {
		t.Fatalf("ambiguous protocol must stay unbound, got %q", out[1].EraDeviceID)
	}
	if out[2].EraDeviceID != "keep" {
		t.Fatalf("existing bind changed to %q", out[2].EraDeviceID)
	}
}
