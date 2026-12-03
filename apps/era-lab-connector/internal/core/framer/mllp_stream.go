package framer

import "bytes"

type mllpStream struct {
	buf      []byte
	maxBytes int
}

func NewMLLPStream(maxBytes int) Stream {
	if maxBytes <= 0 {
		maxBytes = MaxFrameSize
	}
	return &mllpStream{maxBytes: maxBytes}
}

func (m *mllpStream) Name() string { return "mllp" }

func (m *mllpStream) Feed(chunk []byte) []Frame {
	m.buf = append(m.buf, chunk...)
	var out []Frame
	for {
		start := bytes.IndexByte(m.buf, SB)
		if start < 0 {
			if len(m.buf) > m.maxBytes {
				m.buf = m.buf[len(m.buf)-m.maxBytes:]
			}
			return out
		}
		if start > 0 {
			m.buf = m.buf[start:]
		}
		end := bytes.Index(m.buf, []byte{EB, CR})
		if end < 0 {
			if len(m.buf) > m.maxBytes {
				wire := append([]byte(nil), m.buf...)
				out = append(out, Frame{Payload: wire[1:], Wire: wire, Complete: false, End: "max_size", Wrapped: true})
				m.buf = nil
			}
			return out
		}
		wire := append([]byte(nil), m.buf[:end+2]...)
		payload := append([]byte(nil), m.buf[1:end]...)
		out = append(out, Frame{Payload: payload, Wire: wire, Complete: true, End: "mllp", Wrapped: true})
		m.buf = m.buf[end+2:]
	}
}

func (m *mllpStream) Flush(reason string) []Frame {
	if len(m.buf) == 0 {
		return nil
	}
	wire := append([]byte(nil), m.buf...)
	m.buf = nil
	payload := wire
	if len(wire) > 0 && wire[0] == SB {
		payload = wire[1:]
	}
	return []Frame{{Payload: payload, Wire: wire, Complete: false, End: reason, Wrapped: true}}
}
