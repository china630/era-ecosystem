package transport

import (
	"errors"
	"io"
)

// Port is the serial abstraction. Production uses go.bug.st/serial; tests use io.Pipe.
type Port interface {
	io.ReadWriteCloser
}

// SerialConfig comes from profile.transport when type=serial.
type SerialConfig struct {
	Port      string
	Baud      int
	DataBits  int
	Parity    string
	StopBits  int
	Handshake string
}

// ErrSerialNotWired is returned until C16 wires go.bug.st/serial behind build tags.
var ErrSerialNotWired = errors.New("serial: real COM ports not opened in MVP tests; use Port interface / pipe")

// OpenSerial is a stub for wave-1. Real open happens behind OS build tags later.
func OpenSerial(cfg SerialConfig) (Port, error) {
	return nil, ErrSerialNotWired
}
