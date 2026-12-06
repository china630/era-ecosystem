package app

import "testing"

func TestWindowMinSize(t *testing.T) {
	w, h := WindowMinSize()
	if w != 960 || h != 600 {
		t.Fatalf("min size %dx%d", w, h)
	}
}
