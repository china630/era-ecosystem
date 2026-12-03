package framer

import (
	"bytes"
	"strings"
)

type bareHL7 struct {
	buf      []byte
	maxBytes int
}

func NewBareHL7(idleMs, maxBytes int) Stream {
	_ = idleMs
	if maxBytes <= 0 {
		maxBytes = 262144
	}
	return &bareHL7{maxBytes: maxBytes}
}

func (b *bareHL7) Name() string { return "bare-hl7" }

func (b *bareHL7) Feed(chunk []byte) []Frame {
	b.buf = append(b.buf, chunk...)
	var out []Frame
	for {
		if len(b.buf) > b.maxBytes {
			wire := append([]byte(nil), b.buf...)
			out = append(out, Frame{Payload: wire, Wire: wire, Complete: false, End: "max_size"})
			b.buf = nil
			return out
		}
		cut := findCutBeforeNextMSH(b.buf)
		if cut <= 0 {
			return out
		}
		wire := append([]byte(nil), b.buf[:cut]...)
		b.buf = b.buf[cut:]
		out = append(out, frameFromBare(wire, "next_msh", true))
	}
}

func (b *bareHL7) Flush(reason string) []Frame {
	if len(b.buf) == 0 {
		return nil
	}
	wire := append([]byte(nil), b.buf...)
	b.buf = nil
	return []Frame{frameFromBare(wire, reason, bareComplete(wire))}
}

func frameFromBare(wire []byte, end string, complete bool) Frame {
	return Frame{Payload: append([]byte(nil), wire...), Wire: append([]byte(nil), wire...), Complete: complete, End: end}
}

func bareComplete(wire []byte) bool {
	if len(wire) == 0 {
		return false
	}
	s := string(bytes.ReplaceAll(wire, []byte{0x0A}, []byte{CR}))
	hasMSH := strings.Contains(s, "MSH|")
	hasBody := strings.Contains(s, "OBR|") || strings.Contains(s, "OBX|") || strings.Contains(s, "PID|")
	endsCR := wire[len(wire)-1] == CR || (len(wire) > 1 && wire[len(wire)-2] == CR && wire[len(wire)-1] == 0x0A)
	return hasMSH && hasBody && endsCR
}

func findCutBeforeNextMSH(raw []byte) int {
	norm := bytes.ReplaceAll(raw, []byte{0x0A}, []byte{CR})
	first := bytes.Index(norm, []byte("MSH|"))
	if first < 0 {
		return -1
	}
	searchFrom := first + 4
	needle := append([]byte{CR}, []byte("MSH|")...)
	rel := bytes.Index(norm[searchFrom:], needle)
	if rel < 0 {
		return -1
	}
	return searchFrom + rel + 1
}
