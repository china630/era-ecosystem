package pausectrl_test

import (
	"testing"

	"era/lab-connector/internal/core/pausectrl"
)

func TestResolveCancelDoesNotPause(t *testing.T) {
	g := pausectrl.NewGate()
	g.RequestConfirm()
	if !g.Pending() {
		t.Fatal("expected pending")
	}
	called := false
	g.Resolve(false, func() { called = true })
	if called {
		t.Fatal("Pause must not be called on cancel")
	}
	if g.Pending() {
		t.Fatal("pending should clear")
	}
}

func TestResolveConfirmCallsPause(t *testing.T) {
	g := pausectrl.NewGate()
	g.RequestConfirm()
	called := false
	g.Resolve(true, func() { called = true })
	if !called {
		t.Fatal("Pause must be called on confirm")
	}
	if g.Pending() {
		t.Fatal("pending should clear")
	}
}
