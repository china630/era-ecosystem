package match_test

import (
	"context"
	"testing"
	"time"

	"era/lab-connector/internal/core/match"
)

type memCache struct {
	m map[string]match.WorklistEntry
}

func (c *memCache) Get(b string) (match.WorklistEntry, bool) {
	e, ok := c.m[b]
	return e, ok
}
func (c *memCache) Upsert(es []match.WorklistEntry) {
	if c.m == nil {
		c.m = map[string]match.WorklistEntry{}
	}
	for _, e := range es {
		c.m[e.Barcode] = e
	}
}

func TestMatcherCacheHit(t *testing.T) {
	b, _ := match.FormatCounter(1)
	c := &memCache{m: map[string]match.WorklistEntry{b: {Barcode: b, LabOrderID: "o1"}}}
	m := &match.Matcher{Cache: c}
	code, res, _ := m.Match(context.Background(), b, "")
	if res != match.Matched || code != b {
		t.Fatalf("got %v %v", code, res)
	}
}

func TestMatcherRejected(t *testing.T) {
	b, _ := match.FormatCounter(2)
	c := &memCache{m: map[string]match.WorklistEntry{b: {Barcode: b, Rejected: true, UpdatedAt: time.Now()}}}
	m := &match.Matcher{Cache: c}
	_, res, _ := m.Match(context.Background(), b, "")
	if res != match.Unmatched {
		t.Fatal("rejected specimen should not match")
	}
}

func TestLuhn(t *testing.T) {
	b, _ := match.FormatCounter(12345)
	if !match.ValidBarcode(b) {
		t.Fatal(b)
	}
}
