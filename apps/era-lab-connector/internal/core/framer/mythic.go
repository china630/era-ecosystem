package framer

import (
	"bytes"
	"strings"
)

type mythicStream struct {
	buf      []byte
	maxBytes int
}

func NewMythic(maxBytes int) Stream {
	if maxBytes <= 0 {
		maxBytes = 262144
	}
	return &mythicStream{maxBytes: maxBytes}
}

func (m *mythicStream) Name() string { return "mythic-c2" }

func (m *mythicStream) Feed(chunk []byte) []Frame {
	m.buf = append(m.buf, chunk...)
	var out []Frame
	for {
		if len(m.buf) > m.maxBytes {
			wire := append([]byte(nil), m.buf...)
			out = append(out, Frame{Payload: wire, Wire: wire, Complete: false, End: "max_size"})
			m.buf = nil
			return out
		}
		ready := takeSingleLine(m.buf)
		if ready != nil {
			m.buf = m.buf[len(ready.Wire):]
			out = append(out, *ready)
			continue
		}
		endIdx := indexEndResultCR(m.buf)
		if endIdx < 0 {
			return out
		}
		wire := append([]byte(nil), m.buf[:endIdx]...)
		m.buf = m.buf[endIdx:]
		out = append(out, Frame{Payload: wire, Wire: wire, Complete: true, End: "end_result"})
	}
}

func (m *mythicStream) Flush(reason string) []Frame {
	if len(m.buf) == 0 {
		return nil
	}
	wire := append([]byte(nil), m.buf...)
	m.buf = nil
	complete := false
	end := reason
	if hasEndResult(wire) {
		complete = true
		end = "end_result"
	}
	return []Frame{{Payload: wire, Wire: wire, Complete: complete, End: end}}
}

// takeSingleLine extracts a one-line MYTHIC frame that completes on CR: the
// RESULT_READY handshake (End "ready") and service frames such as CONNECT /
// STARTUP (End "control"). RESULT and CALI are multi-line and are completed by
// the END_RESULT / END_CALI scan instead.
func takeSingleLine(buf []byte) *Frame {
	if !bytes.HasPrefix(buf, []byte("MYTHIC ")) {
		return nil
	}
	cr := bytes.IndexByte(buf, CR)
	if cr < 0 {
		return nil
	}
	kind := headerKind(buf[:cr])
	switch strings.ToUpper(kind) {
	case "RESULT", "CALI":
		return nil
	}
	end := "control"
	if strings.EqualFold(kind, "RESULT_READY") {
		end = "ready"
	}
	wire := append([]byte(nil), buf[:cr+1]...)
	return &Frame{Payload: wire, Wire: wire, Complete: true, End: end}
}

// headerKind returns the KIND field of "MYTHIC 1;;<KIND>;..." (empty if absent).
func headerKind(line []byte) string {
	parts := strings.Split(string(line), ";")
	if len(parts) < 3 {
		return ""
	}
	return strings.TrimSpace(parts[2])
}

func indexEndResultCR(buf []byte) int {
	// END_RESULT or END_CALI followed by CR (or EOF handled in Flush)
	for _, key := range []string{"END_RESULT", "END_CALI"} {
		idx := bytes.Index(buf, []byte(key))
		if idx < 0 {
			continue
		}
		rest := buf[idx:]
		cr := bytes.IndexByte(rest, CR)
		if cr >= 0 {
			return idx + cr + 1
		}
	}
	return -1
}

func hasEndResult(buf []byte) bool {
	return bytes.Contains(buf, []byte("END_RESULT")) || bytes.Contains(buf, []byte("END_CALI"))
}
