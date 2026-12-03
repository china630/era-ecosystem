package patientid_test

import (
	"testing"

	"era/lab-connector/internal/core/patientid"
)

func TestNormalize(t *testing.T) {
	cases := []struct {
		in     string
		want   string
		status patientid.Status
	}{
		{"p-002683", "002683", patientid.OK},
		{"P-002683", "002683", patientid.OK},
		{"P002683", "002683", patientid.OK},
		{"002683", "002683", patientid.OK},
		{" 002683 ", "002683", patientid.OK},
		{"002683\x00", "002683", patientid.OK},
		{"", "", patientid.Absent},
		{"6", "", patientid.Invalid},
		{"2615", "", patientid.Invalid},
		{"0026830", "", patientid.Invalid},
		{"P-00268", "", patientid.Invalid},
		{"P-", "", patientid.Invalid},
		{"PP002683", "", patientid.Invalid},
		{"P 002683", "", patientid.Invalid},
		{string([]rune{'\uFF10', '\uFF11'}), "", patientid.Invalid},
	}
	for _, c := range cases {
		in := c.in
		if c.in == "002683\x00" {
			in = "002683" + string([]byte{0})
		}
		got, st := patientid.Normalize(in)
		if got != c.want || st != c.status {
			t.Fatalf("%q => %q/%s want %q/%s", in, got, st, c.want, c.status)
		}
	}
}
