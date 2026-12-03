package framer

import (
	"bytes"
	"errors"
	"io"
	"time"
)

const (
	SB byte = 0x0B
	EB byte = 0x1C
	CR byte = 0x0D

	MaxFrameSize = 1 << 20 // 1 MiB
)

var (
	ErrFrameTooLarge = errors.New("mllp frame exceeds max size")
	ErrTimeout       = errors.New("mllp read timeout")
)

type MLLP struct {
	ReadTimeout time.Duration
}

func NewMLLP() *MLLP {
	return &MLLP{ReadTimeout: 30 * time.Second}
}

// Feed consumes bytes and returns complete frames (without SB/EB/CR).
func (m *MLLP) Feed(buf []byte) (frames [][]byte, rest []byte) {
	rest = buf
	for {
		start := bytes.IndexByte(rest, SB)
		if start < 0 {
			return frames, rest
		}
		if start > 0 {
			rest = rest[start:]
		}
		end := bytes.Index(rest, []byte{EB, CR})
		if end < 0 {
			if len(rest) > MaxFrameSize {
				rest = rest[len(rest)-MaxFrameSize:]
			}
			return frames, rest
		}
		payload := rest[1:end]
		if len(payload) > MaxFrameSize {
			rest = rest[end+2:]
			continue
		}
		frames = append(frames, append([]byte(nil), payload...))
		rest = rest[end+2:]
	}
}

func ReadOne(r io.Reader, m *MLLP) ([]byte, error) {
	if m == nil {
		m = NewMLLP()
	}
	var acc []byte
	tmp := make([]byte, 4096)
	deadline := time.Now().Add(m.ReadTimeout)
	for {
		n, err := r.Read(tmp)
		if n > 0 {
			acc = append(acc, tmp[:n]...)
			frames, rest := m.Feed(acc)
			acc = rest
			if len(frames) > 0 {
				return frames[0], nil
			}
			if len(acc) > MaxFrameSize+4 {
				return nil, ErrFrameTooLarge
			}
		}
		if err != nil {
			if errors.Is(err, io.EOF) && len(acc) == 0 {
				return nil, err
			}
			if errors.Is(err, io.EOF) {
				return nil, err
			}
			return nil, err
		}
		if time.Now().After(deadline) {
			return nil, ErrTimeout
		}
	}
}

func Wrap(payload []byte) []byte {
	out := make([]byte, 0, len(payload)+3)
	out = append(out, SB)
	out = append(out, payload...)
	out = append(out, EB, CR)
	return out
}
