package outbox_test

import (
	"testing"

	"era/lab-connector/internal/core/outbox"
)

func TestIdempotencyStable(t *testing.T) {
	raw := []byte("abc")
	a := outbox.IdempotencyKey("c1", "d1", raw, 0)
	b := outbox.IdempotencyKey("c1", "d1", raw, 0)
	if a != b {
		t.Fatal("unstable")
	}
	if a == outbox.IdempotencyKey("c1", "d1", raw, 1) {
		t.Fatal("index matters")
	}
}

func TestBackoffCap(t *testing.T) {
	b := outbox.DefaultBackoff()
	d := b.Next(20)
	if d > b.Max {
		t.Fatalf("too large %v", d)
	}
}
