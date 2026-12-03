package eraapi

import (
	"errors"
	"fmt"
)

var (
	ErrUnauthorized = errors.New("unauthorized")
	ErrRevoked      = errors.New("revoked")
	ErrForbidden    = errors.New("forbidden")
	ErrNetwork      = errors.New("network")
	ErrNotFound     = errors.New("not found")
)

// GateError carries server gate/validation text for display as-is.
type GateError struct {
	Status int
	Body   string
	Code   string
}

func (e *GateError) Error() string {
	if e.Code != "" {
		return fmt.Sprintf("gate %s: %s", e.Code, e.Body)
	}
	return fmt.Sprintf("gate %d: %s", e.Status, e.Body)
}

func IsGate(err error) bool {
	var g *GateError
	return errors.As(err, &g)
}
