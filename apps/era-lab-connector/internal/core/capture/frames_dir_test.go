package capture

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"era/lab-connector/internal/core/labmap"
)

type frameExpected struct {
	Results []struct {
		Code     string `json:"code"`
		Name     string `json:"name"`
		Value    string `json:"value"`
		Unit     string `json:"unit"`
		RefRange string `json:"refRange"`
		Flag     string `json:"flag"`
	} `json:"results"`
	PatientID string   `json:"patientId"`
	Errors    []string `json:"errors"`
}

func TestFramesDir(t *testing.T) {
	root := filepath.Join("..", "..", "..", "testdata", "frames")
	knownFailing := loadKnownFailing(filepath.Join(root, "known-failing.txt"))

	entries, err := filepath.Glob(filepath.Join(root, "*", "*"))
	if err != nil {
		t.Fatal(err)
	}
	expectedFiles := map[string]string{}
	for _, p := range entries {
		if strings.HasSuffix(p, ".expected.json") {
			base := strings.TrimSuffix(p, ".expected.json")
			expectedFiles[base] = p
		}
	}
	for base, expPath := range expectedFiles {
		frame := ""
		for _, ext := range []string{".hl7", ".astm", ".bin", ".txt"} {
			cand := base + ext
			if _, err := os.Stat(cand); err == nil {
				frame = cand
				break
			}
		}
		if frame == "" {
			t.Fatalf("expected json without frame: %s", expPath)
		}
	}

	for _, p := range entries {
		ext := filepath.Ext(p)
		if ext != ".hl7" && ext != ".astm" && ext != ".bin" && ext != ".txt" {
			continue
		}
		expPath := strings.TrimSuffix(p, ext) + ".expected.json"
		if _, err := os.Stat(expPath); err != nil {
			continue // skip frames without expected
		}
		rel, _ := filepath.Rel(root, p)
		rel = filepath.ToSlash(rel)
		t.Run(rel, func(t *testing.T) {
			if reason, ok := knownFailing[rel]; ok {
				t.Skip(reason)
			}
			raw, err := os.ReadFile(p)
			if err != nil {
				t.Fatal(err)
			}
			var exp frameExpected
			b, err := os.ReadFile(expPath)
			if err != nil {
				t.Fatal(err)
			}
			if err := json.Unmarshal(b, &exp); err != nil {
				t.Fatal(err)
			}
			meta := PacketMeta{
				ID: "frames-dir", Listener: "test", Device: "mindray",
				PatientIDCanon: exp.PatientID, IDStatus: "ok", Complete: true,
				ReceivedAt: "2026-12-06T00:00:00Z",
			}
			lines := ExtractResults(meta, raw, EncUTF8, labmap.New(""))
			got := map[string]ResultLine{}
			for _, ln := range lines {
				key := ln.ERACode
				if key == "" {
					key = ln.RawCode
				}
				if key != "" {
					got[key] = ln
				}
			}
			for _, want := range exp.Results {
				if want.Code == "" && want.Value == "" {
					continue
				}
				ln, ok := got[want.Code]
				if !ok {
					t.Fatalf("missing code %s in %+v", want.Code, lines)
				}
				if want.Value != "" && ln.Value != want.Value {
					t.Fatalf("%s value %q want %q", want.Code, ln.Value, want.Value)
				}
				if looksNumericRange(ln.Value) {
					t.Fatalf("%s value must not be a range: %q", want.Code, ln.Value)
				}
			}
		})
	}
}

func loadKnownFailing(path string) map[string]string {
	out := map[string]string{}
	b, err := os.ReadFile(path)
	if err != nil {
		return out
	}
	for _, line := range strings.Split(string(b), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, "#", 2)
		key := strings.TrimSpace(parts[0])
		reason := "known failing"
		if len(parts) > 1 {
			reason = strings.TrimSpace(parts[1])
		}
		out[key] = reason
	}
	return out
}
