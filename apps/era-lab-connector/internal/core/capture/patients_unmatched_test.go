package capture_test

import (
	"testing"

	"era/lab-connector/internal/core/capture"
)

func TestListUnmatchedSkipsControlPackets(t *testing.T) {
	metas := []capture.PacketMeta{
		{ID: "c1", ReceivedAt: "2026-12-03T08:00:00Z", Device: "mythic", IDReason: capture.ReasonControl, Kind: "connect"},
		{ID: "p1", ReceivedAt: "2026-12-03T09:00:00Z", Device: "mythic", IDStatus: "absent", IDReason: "no_id", PatientRaw: ""},
	}
	page := capture.ListUnmatched(nil, metas)
	if len(page.Items) != 1 || page.Items[0].PacketID != "p1" {
		t.Fatalf("%+v", page.Items)
	}
}

func TestListUnmatchedSurfacesCRCBadEvenWhenIDOk(t *testing.T) {
	metas := []capture.PacketMeta{
		{ID: "ok1", ReceivedAt: "2026-12-03T10:00:00Z", Device: "mythic", IDStatus: "ok", PatientRaw: "002615"},
		{ID: "bad1", ReceivedAt: "2026-12-03T10:01:00Z", Device: "mythic", Listener: "mythic-1", IDStatus: "ok", PatientRaw: "002616", CRC: "crc_bad"},
	}
	page := capture.ListUnmatched(nil, metas)
	if len(page.Items) != 1 {
		t.Fatalf("want 1 row got %+v", page.Items)
	}
	if page.Items[0].PacketID != "bad1" || page.Items[0].Reason != "crc_bad" || page.Items[0].Device != "mythic-1" {
		t.Fatalf("%+v", page.Items[0])
	}
}
