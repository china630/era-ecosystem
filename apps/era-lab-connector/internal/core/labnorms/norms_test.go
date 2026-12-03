package labnorms_test

import (
	"testing"

	"era/lab-connector/internal/core/labnorms"
)

func TestFlagsExamples(t *testing.T) {
	cases := []struct {
		code, val, min, max, want string
	}{
		{"GLU", "7.778989", "3.8", "6.4", "HIGH"},
		{"ALT", "19.9", "", "40", "NORMAL"},
		{"CREA", "94.4", "44", "104", "NORMAL"},
		{"T3", "2.74", "1.23", "3.07", "NORMAL"},
	}
	for _, tc := range cases {
		kind := labnorms.Interval
		if tc.min == "" {
			kind = labnorms.UpperOnly
		}
		r := labnorms.Evaluate(labnorms.Input{Code: tc.code, Value: tc.val, RefMin: tc.min, RefMax: tc.max, BoundKind: kind}, "en")
		if string(r.Flag) != tc.want {
			t.Fatalf("%s %s => %s want %s", tc.code, tc.val, r.Flag, tc.want)
		}
	}
	r := labnorms.Evaluate(labnorms.Input{Code: "VITD", Value: "9.70", BoundKind: labnorms.Zones}, "az")
	if r.Flag != labnorms.FlagLow {
		t.Fatalf("VITD flag %s", r.Flag)
	}
	r2 := labnorms.Evaluate(labnorms.Input{Code: "WBC", Value: "2.9", RefMin: "4.0", RefMax: "12.0", DeviceFlag: "l", PreferDevice: true}, "en")
	if r2.Flag != labnorms.FlagLow {
		t.Fatalf("device l => %s", r2.Flag)
	}
	r3 := labnorms.Evaluate(labnorms.Input{Code: "HGB", Value: "23.1", RefMin: "12", RefMax: "17", DeviceFlag: "H", PreferDevice: true}, "en")
	if r3.Flag != labnorms.FlagCritical {
		t.Fatalf("device H => %s", r3.Flag)
	}
}
