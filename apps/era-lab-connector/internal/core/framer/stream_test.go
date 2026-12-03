package framer_test

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/framer"
)

func TestMythicChunkSizes(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "capture", "testdata", "lab-2026-12-02", "cap_6aeeff61423af136.bin"))
	if err != nil {
		t.Skip(err)
	}
	for _, sz := range []int{1, 7, 100, 1024} {
		s := framer.NewMythic(262144)
		var got []byte
		for i := 0; i < len(raw); i += sz {
			end := i + sz
			if end > len(raw) {
				end = len(raw)
			}
			for _, fr := range s.Feed(raw[i:end]) {
				got = append(got, fr.Wire...)
			}
		}
		for _, fr := range s.Flush("eof") {
			got = append(got, fr.Wire...)
			if fr.Complete {
				t.Fatalf("truncated fixture should be incomplete at chunk %d", sz)
			}
		}
		if !bytes.Equal(got, raw) {
			t.Fatalf("chunk %d reassembly mismatch", sz)
		}
	}
}

func TestBareHL7IdleComplete(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "capture", "testdata", "lab-2026-12-02", "cap_4fa47ff6b98807d5.bin"))
	if err != nil {
		t.Skip(err)
	}
	s := framer.NewBareHL7(1500, 262144)
	_ = s.Feed(raw)
	frs := s.Flush("idle")
	if len(frs) != 1 || !frs[0].Complete {
		t.Fatalf("%+v", frs)
	}
}

func TestAutodetect(t *testing.T) {
	cases := []struct {
		in   []byte
		want framer.Protocol
	}{
		{[]byte{framer.SB, 'M'}, framer.ProtoMLLP},
		{[]byte("MSH|^~\\&|"), framer.ProtoBareHL7},
		{[]byte("MYTHIC 1;;RESULT\r"), framer.ProtoMythic},
		{[]byte{0x05}, framer.ProtoASTMStub},
	}
	for _, c := range cases {
		if got := framer.DetectProtocol(c.in); got != c.want {
			t.Fatalf("%q => %v want %v", c.in, got, c.want)
		}
	}
}
