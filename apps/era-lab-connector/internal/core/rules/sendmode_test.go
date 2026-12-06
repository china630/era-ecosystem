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

func TestServerAllowsLocal(t *testing.T) {
	if !ServerAllowsLocal("AUTO_SEND", "TECH_REVIEW") {
		t.Fatal("tighten ok")
	}
	if ServerAllowsLocal("TECH_REVIEW", "AUTO_SEND") {
		t.Fatal("soften forbidden")
	}
	if !ServerAllowsLocal("", "CAPTURE_ONLY") {
		t.Fatal("empty server allows capture")
	}
}

func TestAllowedLocalModes(t *testing.T) {
	auto := AllowedLocalModes("AUTO_SEND", true)
	if len(auto) != 3 {
		t.Fatalf("auto server all three, got %v", auto)
	}
	review := AllowedLocalModes("TECH_REVIEW", true)
	if len(review) != 2 || review[0] != TechReview {
		t.Fatalf("review floor, got %v", review)
	}
	noCap := AllowedLocalModes("AUTO_SEND", false)
	for _, m := range noCap {
		if m == CaptureOnly {
			t.Fatal("capture only in tech mode")
		}
	}
	capOnly := AllowedLocalModes("CAPTURE_ONLY", true)
	if len(capOnly) != 1 || capOnly[0] != CaptureOnly {
		t.Fatalf("capture floor, got %v", capOnly)
	}
}
