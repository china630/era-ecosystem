package framer_test

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/framer"
)

func readFix03(t *testing.T, name string) []byte {
	t.Helper()
	b, err := os.ReadFile(filepath.Join("..", "capture", "testdata", "lab-2026-12-03", name))
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestMythicControlFramesCompleteOnCR(t *testing.T) {
	for _, name := range []string{"cap_ef892a72f7211dff.bin", "cap_120e33d51a832406.bin", "cap_05ac7001803cb567.bin"} {
		raw := readFix03(t, name)
		for _, sz := range []int{1, 5, len(raw)} {
			s := framer.NewMythic(262144)
			var frs []framer.Frame
			for i := 0; i < len(raw); i += sz {
				end := i + sz
				if end > len(raw) {
					end = len(raw)
				}
				frs = append(frs, s.Feed(raw[i:end])...)
			}
			if len(frs) != 1 || !frs[0].Complete || frs[0].End != "control" {
				t.Fatalf("%s chunk %d: %+v", name, sz, frs)
			}
			if string(frs[0].Wire) != string(raw) {
				t.Fatalf("%s wire mismatch", name)
			}
			if rest := s.Flush("idle"); len(rest) != 0 {
				t.Fatalf("%s: nothing should remain for idle flush, got %+v", name, rest)
			}
		}
	}
}

func TestMythicStartupThenResultOneFeed(t *testing.T) {
	startup := readFix03(t, "cap_120e33d51a832406.bin")
	result := readFix03(t, "cap_69c9ae4f10577552.bin")
	s := framer.NewMythic(262144)
	frs := s.Feed(append(append([]byte{}, startup...), result...))
	if len(frs) != 2 {
		t.Fatalf("want 2 frames got %d", len(frs))
	}
	if frs[0].End != "control" || string(frs[0].Wire) != string(startup) {
		t.Fatalf("first frame %+v", frs[0])
	}
	if !frs[1].Complete || frs[1].End != "end_result" || string(frs[1].Wire) != string(result) {
		t.Fatalf("second frame complete=%v end=%s", frs[1].Complete, frs[1].End)
	}
}

func TestMythicResultStaysUntilEndResult(t *testing.T) {
	result := readFix03(t, "cap_69c9ae4f10577552.bin")
	s := framer.NewMythic(262144)
	half := len(result) / 2
	if frs := s.Feed(result[:half]); len(frs) != 0 {
		t.Fatalf("RESULT must wait for END_RESULT, got %+v", frs)
	}
	frs := s.Feed(result[half:])
	if len(frs) != 1 || !frs[0].Complete || frs[0].End != "end_result" {
		t.Fatalf("%+v", frs)
	}
}

func TestMythicTruncatedResultIncomplete(t *testing.T) {
	result := readFix03(t, "cap_69c9ae4f10577552.bin")
	cut := result[:1024]
	s := framer.NewMythic(262144)
	if frs := s.Feed(cut); len(frs) != 0 {
		t.Fatalf("truncated RESULT emitted early: %+v", frs)
	}
	frs := s.Flush("idle")
	if len(frs) != 1 || frs[0].Complete {
		t.Fatalf("truncated RESULT must be incomplete: %+v", frs)
	}
}

func TestMythicReadyHandshakeStillReady(t *testing.T) {
	s := framer.NewMythic(262144)
	frs := s.Feed([]byte("MYTHIC 1;;RESULT_READY\r"))
	if len(frs) != 1 || frs[0].End != "ready" || !frs[0].Complete {
		t.Fatalf("%+v", frs)
	}
}
