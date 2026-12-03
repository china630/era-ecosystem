package framer

type rawIdle struct {
	name     string
	buf      []byte
	maxBytes int
}

func NewRawIdle(name string, maxBytes int) Stream {
	if maxBytes <= 0 {
		maxBytes = 262144
	}
	if name == "" {
		name = "raw"
	}
	return &rawIdle{name: name, maxBytes: maxBytes}
}

func (r *rawIdle) Name() string { return r.name }

func (r *rawIdle) Feed(chunk []byte) []Frame {
	r.buf = append(r.buf, chunk...)
	if len(r.buf) > r.maxBytes {
		wire := append([]byte(nil), r.buf...)
		r.buf = nil
		return []Frame{{Payload: wire, Wire: wire, Complete: false, End: "max_size"}}
	}
	return nil
}

func (r *rawIdle) Flush(reason string) []Frame {
	if len(r.buf) == 0 {
		return nil
	}
	wire := append([]byte(nil), r.buf...)
	r.buf = nil
	return []Frame{{Payload: wire, Wire: wire, Complete: true, End: reason}}
}
