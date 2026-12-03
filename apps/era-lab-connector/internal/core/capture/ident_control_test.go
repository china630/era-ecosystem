package capture_test

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/capture"
)

func TestExtractIdentityControlFrames(t *testing.T) {
	dir := filepath.Join("testdata", "lab-2026-12-03")
	for _, name := range []string{
		"cap_ef892a72f7211dff.bin",
		"cap_120e33d51a832406.bin",
		"cap_05ac7001803cb567.bin",
	} {
		raw, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			t.Fatal(err)
		}
		id := capture.ExtractIdentity("mythic", raw, capture.EncUTF8)
		if id.Reason != capture.ReasonControl {
			t.Fatalf("%s reason=%q want control", name, id.Reason)
		}
		if id.Kind != "connect" && id.Kind != "startup" {
			t.Fatalf("%s kind=%q", name, id.Kind)
		}
	}
}
