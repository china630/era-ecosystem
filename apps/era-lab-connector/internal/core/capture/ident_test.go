package capture_test

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/patientid"
)

func loadFix(t *testing.T, name string) []byte {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("testdata", "lab-2026-12-02", name))
	if err != nil {
		t.Fatalf("copy fixtures from the lab export (see testdata README): %v", err)
	}
	return b
}

func TestExtractIdentityFixtures(t *testing.T) {
	cases := []struct {
		file, device, canon string
		st                  patientid.Status
		reason              string
	}{
		{"cap_94719f59c5eb8056.bin", "mindray", "002684", patientid.OK, "ok"},
		{"cap_2257b9c0a9c17c5e.bin", "mindray", "002683", patientid.OK, "ok"},
		{"cap_d7193ccb5f8238fe.bin", "finecare", "002684", patientid.OK, "ok"},
		{"cap_4fa47ff6b98807d5.bin", "finecare", "", patientid.Invalid, "bad_format"},
		{"cap_6aeeff61423af136.bin", "mythic", "002683", patientid.OK, "ok"},
		{"cap_aa5369a53cf90668.bin", "mythic", "002684", patientid.OK, "ok"},
	}
	for _, c := range cases {
		raw := loadFix(t, c.file)
		enc := capture.EncUTF8
		if c.device == "mindray" {
			enc = capture.EncLatin1
		}
		id := capture.ExtractIdentity(c.device, raw, enc)
		if id.Canon != c.canon || id.Status != c.st || id.Reason != c.reason {
			t.Fatalf("%s: %+v want canon=%s st=%s reason=%s", c.file, id, c.canon, c.st, c.reason)
		}
		if c.device == "mythic" && id.SampleRef == "" {
			t.Fatalf("%s missing sampleRef SID", c.file)
		}
	}
}
