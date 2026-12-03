package capture

import (
	"encoding/hex"
	"fmt"
	"strings"

	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/parser"
)

type HL7Field struct {
	Selector string `json:"selector"`
	Value    string `json:"value"`
	Hot      bool   `json:"hot"`
}

type PacketPeek struct {
	Protocol  string     `json:"protocol"`
	Text      string     `json:"text"`
	Hex       string     `json:"hex"`
	HL7Fields []HL7Field `json:"hl7Fields,omitempty"`
	Segments  []string   `json:"segments,omitempty"`
}

func Peek(raw []byte, enc Encoding) PacketPeek {
	if enc == "" {
		enc = EncUTF8
	}
	proto := DetectProtocolName(raw)
	text := DecodeText(raw, enc)
	out := PacketPeek{Protocol: proto, Text: text, Hex: hex.Dump(raw)}
	msg, err := parser.ParseHL7(normalizeHL7(raw))
	if err == nil && msg != nil {
		out.Protocol = "hl7"
		for _, s := range []struct {
			sel string
			hot bool
		}{
			{"MSH-9", false}, {"MSH-10", false}, {"MSH-16", false},
			{"PID-2", true}, {"PID-3", false}, {"OBR-2", false}, {"OBR-3", true},
		} {
			if v := msg.Get(s.sel); v != "" {
				out.HL7Fields = append(out.HL7Fields, HL7Field{Selector: s.sel, Value: v, Hot: s.hot})
			}
		}
		obx := msg.SegmentsOf("OBX")
		for i := range obx {
			prefix := "OBX"
			if len(obx) > 1 {
				prefix = fmt.Sprintf("OBX[%d]", i+1)
			}
			for _, f := range []string{"3", "4", "5", "6"} {
				v := parser.GetFrom(obx[i], "OBX-"+f)
				if v == "" {
					continue
				}
				out.HL7Fields = append(out.HL7Fields, HL7Field{Selector: fmt.Sprintf("%s-%s", prefix, f), Value: v})
			}
		}
		for _, line := range strings.Split(normalizeHL7(raw), "\r") {
			line = strings.TrimSpace(line)
			if len(line) >= 3 {
				out.Segments = append(out.Segments, line[:3])
			}
		}
	}
	return out
}

func normalizeHL7(raw []byte) string {
	s := string(raw)
	s = strings.TrimPrefix(s, string([]byte{framer.SB}))
	if i := strings.IndexByte(s, framer.EB); i >= 0 {
		s = s[:i]
	}
	s = strings.ReplaceAll(s, "\r\n", "\r")
	s = strings.ReplaceAll(s, "\n", "\r")
	return s
}

func DetectProtocolName(raw []byte) string {
	switch framer.DetectProtocol(raw) {
	case framer.ProtoMLLP:
		return "hl7"
	case framer.ProtoBareHL7:
		return "hl7"
	case framer.ProtoMythic:
		return "mythic-c2"
	case framer.ProtoASTMStub:
		return "astm"
	default:
		if strings.HasPrefix(string(raw), "FF&") || strings.Contains(string(raw), "&EE") {
			return "finecare-raw"
		}
		return "raw"
	}
}
