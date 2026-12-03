package framer

import "bytes"

type Protocol int

const (
	ProtoUnknown Protocol = iota
	ProtoMLLP
	ProtoBareHL7
	ProtoMythic
	ProtoASTMStub
	ProtoRaw
)

func DetectProtocol(buf []byte) Protocol {
	if len(buf) == 0 {
		return ProtoUnknown
	}
	if buf[0] == SB {
		return ProtoMLLP
	}
	if bytes.HasPrefix(buf, []byte("MSH|")) {
		return ProtoBareHL7
	}
	if bytes.HasPrefix(buf, []byte("MYTHIC ")) {
		return ProtoMythic
	}
	if buf[0] == 0x05 || buf[0] == 0x02 {
		return ProtoASTMStub
	}
	if bytes.HasPrefix(buf, []byte("H|")) {
		return ProtoASTMStub
	}
	return ProtoRaw
}

func StreamForProtocol(p Protocol, idleMs, maxBytes int) Stream {
	switch p {
	case ProtoMLLP:
		return NewMLLPStream(maxBytes)
	case ProtoBareHL7:
		return NewBareHL7(idleMs, maxBytes)
	case ProtoMythic:
		return NewMythic(maxBytes)
	case ProtoASTMStub:
		return NewRawIdle("astm", maxBytes)
	default:
		return NewRawIdle("raw", maxBytes)
	}
}

func ProtocolName(p Protocol) string {
	switch p {
	case ProtoMLLP:
		return "mllp"
	case ProtoBareHL7:
		return "bare-hl7"
	case ProtoMythic:
		return "mythic-c2"
	case ProtoASTMStub:
		return "astm"
	default:
		return "raw"
	}
}
