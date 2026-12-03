package rules

import (
	"strings"
)

type Outcome int

const (
	Pass Outcome = iota
	Hold
	Reject
)

type Decision struct {
	Outcome Outcome
	Reason  string
}

type Input struct {
	Flags        []string
	Critical     bool
	Unmatched    bool
	NotOrdered   bool
	UnitMismatch bool
	DeviceHold   bool
}

type Mode string

const (
	AutoSend    Mode = "AUTO_SEND"
	TechReview  Mode = "TECH_REVIEW"
	CaptureOnly Mode = "CAPTURE_ONLY"
)

func Evaluate(in Input) Decision {
	if in.DeviceHold {
		return Decision{Hold, "DEVICE_FLAG_HOLD"}
	}
	if in.Critical {
		return Decision{Hold, "CRITICAL_HOLD"}
	}
	if in.NotOrdered {
		return Decision{Hold, "NOT_ORDERED"}
	}
	if in.Unmatched {
		return Decision{Hold, "UNMATCHED"}
	}
	if in.UnitMismatch {
		return Decision{Reject, "UNIT_MISMATCH"}
	}
	return Decision{Pass, ""}
}

func ParseDeviceFlags(s string) []string {
	if s == "" {
		return nil
	}
	parts := strings.Split(s, "^")
	var out []string
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}

func DeviceFlagHold(flags []string) bool {
	for _, f := range flags {
		if strings.EqualFold(f, "H") || strings.EqualFold(f, "HH") || strings.EqualFold(f, "LL") {
			return true
		}
	}
	return false
}
