package rules_test

import (
	"testing"

	"era/lab-connector/internal/core/rules"
)

func TestRulesTable(t *testing.T) {
	cases := []struct {
		in     rules.Input
		want   rules.Outcome
		reason string
	}{
		{rules.Input{}, rules.Pass, ""},
		{rules.Input{Unmatched: true}, rules.Hold, "UNMATCHED"},
		{rules.Input{NotOrdered: true}, rules.Hold, "NOT_ORDERED"},
		{rules.Input{Critical: true}, rules.Hold, "CRITICAL_HOLD"},
		{rules.Input{UnitMismatch: true}, rules.Reject, "UNIT_MISMATCH"},
		{rules.Input{DeviceHold: true}, rules.Hold, "DEVICE_FLAG_HOLD"},
	}
	for _, tc := range cases {
		d := rules.Evaluate(tc.in)
		if d.Outcome != tc.want || d.Reason != tc.reason {
			t.Fatalf("%+v got %+v", tc.in, d)
		}
	}
}
