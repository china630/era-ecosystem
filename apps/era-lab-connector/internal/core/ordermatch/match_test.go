package ordermatch_test

import (
	"testing"
	"time"

	"era/lab-connector/internal/core/codemap"
	"era/lab-connector/internal/core/labmap"
	"era/lab-connector/internal/core/ordermatch"
)

func mythicMap() *codemap.Table {
	return codemap.NewTable("mythic", nil, labmap.New(""))
}

func TestMatchLABCBViaCodeMap(t *testing.T) {
	now := time.Now()
	d := ordermatch.MatchPatientID("002678", []ordermatch.CandidateOrder{{
		ID: "o1", RefCode: "P-002678", Status: "COLLECTED", UpdatedAt: now,
		ServiceCodes: []string{"LAB-CBC"},
	}}, []string{"WBC", "HGB"}, mythicMap())
	if d.Reason != "ok" || d.OrderID != "o1" {
		t.Fatalf("%+v", d)
	}
}

func TestMatchNoPatientOrders(t *testing.T) {
	d := ordermatch.MatchPatientID("002683", nil, []string{"WBC"}, mythicMap())
	if d.Reason != "no_patient_orders" {
		t.Fatal(d.Reason)
	}
}

func TestMatchOrderedOnly(t *testing.T) {
	d := ordermatch.MatchPatientID("P-002683", []ordermatch.CandidateOrder{{
		ID: "o1", RefCode: "P-002683", Status: "ORDERED",
		ServiceCodes: []string{"LAB-CBC"},
	}}, []string{"WBC"}, mythicMap())
	if d.Reason != "not_collected" {
		t.Fatal(d.Reason)
	}
}

func TestMatchNoMatchingService(t *testing.T) {
	now := time.Now()
	d := ordermatch.MatchPatientID("002683", []ordermatch.CandidateOrder{{
		ID: "o1", RefCode: "P-002683", Status: "COLLECTED", UpdatedAt: now,
		ServiceCodes: []string{"LAB-GLU"},
	}}, []string{"WBC"}, mythicMap())
	if d.Reason != "no_matching_service" {
		t.Fatal(d.Reason)
	}
}

func TestMatchAmbiguous(t *testing.T) {
	ts := time.Unix(1700000000, 0).UTC()
	d := ordermatch.MatchPatientID("002683", []ordermatch.CandidateOrder{
		{ID: "a", RefCode: "P-002683", Status: "COLLECTED", CollectedAt: ts, ServiceCodes: []string{"LAB-CBC"}},
		{ID: "b", RefCode: "P-002683", Status: "COLLECTED", CollectedAt: ts, ServiceCodes: []string{"LAB-CBC"}},
	}, []string{"WBC"}, mythicMap())
	if d.Reason != "ambiguous_order" {
		t.Fatal(d.Reason)
	}
}

func TestMatchUsesCollectedAtBeforeUpdatedAt(t *testing.T) {
	col := time.Unix(1700000100, 0).UTC()
	upd := time.Unix(1700000200, 0).UTC()
	d := ordermatch.MatchPatientID("002683", []ordermatch.CandidateOrder{
		{ID: "older", RefCode: "P-002683", Status: "COLLECTED", UpdatedAt: upd, CollectedAt: col.Add(-time.Hour), ServiceCodes: []string{"LAB-CBC"}},
		{ID: "newer", RefCode: "P-002683", Status: "COLLECTED", UpdatedAt: upd.Add(-time.Hour), CollectedAt: col, ServiceCodes: []string{"LAB-CBC"}},
	}, []string{"WBC"}, mythicMap())
	if d.OrderID != "newer" {
		t.Fatalf("%+v", d)
	}
}
