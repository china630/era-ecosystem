package match

import (
	"context"
	"strings"
	"time"
)

type WorklistEntry struct {
	Barcode       string
	SpecimenID    string
	ContainerType string
	LabOrderID    string
	OrderStatus   string
	Rejected      bool
	UpdatedAt     time.Time
}

type WorklistCache interface {
	Get(barcode string) (WorklistEntry, bool)
	Upsert(entries []WorklistEntry)
}

type OnlineLookup func(ctx context.Context, barcode string) (WorklistEntry, bool, error)

type Result int

const (
	Matched Result = iota
	Unmatched
)

type Matcher struct {
	Cache  WorklistCache
	Online OnlineLookup
}

func (m *Matcher) Match(ctx context.Context, barcode, deviceSampleID string) (string, Result, WorklistEntry) {
	code, ok := NormalizeBarcode(barcode, deviceSampleID)
	if !ok {
		return barcode, Unmatched, WorklistEntry{}
	}
	if m.Cache != nil {
		if e, hit := m.Cache.Get(code); hit {
			if e.Rejected || strings.EqualFold(e.OrderStatus, "CANCELLED") {
				return code, Unmatched, e
			}
			return code, Matched, e
		}
	}
	if m.Online != nil {
		ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
		defer cancel()
		if e, hit, err := m.Online(ctx, code); err == nil && hit {
			return code, Matched, e
		}
	}
	return code, Unmatched, WorklistEntry{}
}
