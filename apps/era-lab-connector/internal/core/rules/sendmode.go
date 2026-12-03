package rules

import "strings"

// EffectiveSendMode picks send behaviour. When the server mode is unset, local
// settings decide (default manual). When the server mode is set, local may only
// tighten: AUTO -> MANUAL -> CAPTURE_ONLY.
func EffectiveSendMode(server, local string) Mode {
	if strings.TrimSpace(server) == "" {
		if strings.TrimSpace(local) == "" {
			return TechReview
		}
		return normalizeMode(local)
	}
	s := normalizeMode(server)
	if strings.TrimSpace(local) == "" {
		return s
	}
	l := normalizeMode(local)
	if Softness(l) > Softness(s) {
		return l
	}
	return s
}

func normalizeMode(m string) Mode {
	switch strings.ToUpper(strings.TrimSpace(m)) {
	case "AUTO", "AUTO_SEND", "AUTO_PUBLISH":
		// TODO(verify): AUTO_PUBLISH maps to auto-send without auto-publish in 0.3;
		// wire real publish after lab confirms whitelist + QC rules.
		return AutoSend
	case "MANUAL", "TECH_REVIEW":
		return TechReview
	case "CAPTURE_ONLY", "RECEIVE_ONLY", "YALNIZ":
		return CaptureOnly
	default:
		return TechReview
	}
}

// Softness returns 0=auto, 1=manual, 2=capture for comparison.
func Softness(m Mode) int {
	switch m {
	case AutoSend:
		return 0
	case TechReview:
		return 1
	default:
		return 2
	}
}
