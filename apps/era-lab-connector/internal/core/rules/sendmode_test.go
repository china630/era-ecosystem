package rules

import "testing"

func TestEffectiveSendMode(t *testing.T) {
	if EffectiveSendMode("AUTO_SEND", "manual") != TechReview {
		t.Fatal("server auto + local manual => manual")
	}
	if EffectiveSendMode("TECH_REVIEW", "auto") != TechReview {
		t.Fatal("cannot soften")
	}
	if EffectiveSendMode("CAPTURE_ONLY", "auto") != CaptureOnly {
		t.Fatal("capture only")
	}
	if EffectiveSendMode("AUTO_SEND", "") != AutoSend {
		t.Fatal("empty local keeps server auto")
	}
	if EffectiveSendMode("", "") != TechReview {
		t.Fatal("empty server + empty local => manual default")
	}
	if EffectiveSendMode("", "AUTO_SEND") != AutoSend {
		t.Fatal("empty server uses local auto")
	}
	if EffectiveSendMode("", "CAPTURE_ONLY") != CaptureOnly {
		t.Fatal("empty server uses local capture")
	}
}
