package app

import (
	"context"
	"errors"
	"testing"

	"era/lab-connector/internal/core/eraapi"
)

func TestWaitingStatusForFetchErr(t *testing.T) {
	s := &ConnectorService{}
	if s.waitingStatusForFetchErr(eraapi.ErrUnauthorized) != "WAITING_SESSION" {
		t.Fatal("want session")
	}
	if s.waitingStatusForFetchErr(eraapi.ErrNetwork) != "WAITING_SESSION" {
		t.Fatal("no jwt => session wait")
	}
	if s.waitingStatusForFetchErr(errors.New("other")) != "WAITING_SESSION" {
		t.Fatal("no jwt default session")
	}
	if s.waitingStatusForFetchErr(context.Canceled) != "WAITING_SESSION" {
		t.Fatal("canceled session when no jwt")
	}
}
