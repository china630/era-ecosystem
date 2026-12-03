package framer

// Frame is one protocol message extracted from a byte stream.
type Frame struct {
	Payload  []byte // payload without MLLP wrapper when Wrapped
	Wire     []byte // bytes as on the wire (MLLP includes SB/EB/CR)
	Complete bool
	End      string // mllp|end_result|next_msh|idle|eof|max_size|datagram|ready|control
	Wrapped  bool
}

// Stream accumulates bytes and emits complete (or flushed incomplete) frames.
type Stream interface {
	Feed(chunk []byte) []Frame
	Flush(reason string) []Frame
	Name() string
}

// NewStream builds a stream for an explicit framer name.
func NewStream(name string, idleMs, maxBytes int) Stream {
	if maxBytes <= 0 {
		maxBytes = 262144
	}
	switch name {
	case "mllp":
		return NewMLLPStream(maxBytes)
	case "bare-hl7":
		return NewBareHL7(idleMs, maxBytes)
	case "mythic-c2":
		return NewMythic(maxBytes)
	case "raw", "astm":
		return NewRawIdle(name, maxBytes)
	default:
		return NewRawIdle("raw", maxBytes)
	}
}
