package app

import "testing"

func TestRouteReasons(t *testing.T) {
	for _, reason := range []string{"not_collected", "no_matching_service", "no_patient_orders", "ambiguous_order", "ok"} {
		if !boardRouteReason(reason) || operatorUnmatchedReason(reason) {
			t.Fatalf("%s should buffer on the board", reason)
		}
	}
	for _, reason := range []string{"bad_id", "no_id", "bad_format", "no_codes", "rejected_code", "unknown_test"} {
		if boardRouteReason(reason) || !operatorUnmatchedReason(reason) {
			t.Fatalf("%s should stay unmatched", reason)
		}
	}
}
