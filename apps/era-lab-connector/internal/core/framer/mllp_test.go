package framer_test

import (
	"bytes"
	"testing"

	"era/lab-connector/internal/core/framer"
)

func TestMLLPSplitJoin(t *testing.T) {
	m := framer.NewMLLP()
	p1 := []byte("MSH|x\rPID|1")
	p2 := []byte("|\r")
	wrapped := framer.Wrap(append(p1, p2...))
	junk := append([]byte("noise"), wrapped...)
	junk = append(junk, []byte("garbage")...)
	frames, rest := m.Feed(junk)
	if len(frames) != 1 {
		t.Fatalf("frames %d", len(frames))
	}
	if !bytes.Equal(frames[0], append(p1, p2...)) {
		t.Fatal("payload mismatch")
	}
	if len(rest) != len("garbage") {
		t.Fatal("rest")
	}
}

func TestMLLPConcat(t *testing.T) {
	m := framer.NewMLLP()
	a := framer.Wrap([]byte("A"))
	b := framer.Wrap([]byte("BBBB"))
	frames, _ := m.Feed(append(a, b...))
	if len(frames) != 2 || string(frames[0]) != "A" || string(frames[1]) != "BBBB" {
		t.Fatal(frames)
	}
}

func TestMLLPMaxSize(t *testing.T) {
	m := framer.NewMLLP()
	big := make([]byte, framer.MaxFrameSize+10)
	frames, _ := m.Feed(append([]byte{framer.SB}, big...))
	if len(frames) > 0 {
		t.Fatal("oversized should not emit")
	}
}
