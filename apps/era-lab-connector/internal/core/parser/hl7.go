package parser

import (
	"errors"
	"strconv"
	"strings"
)

var ErrInvalidHL7 = errors.New("invalid hl7 message")

const (
	FieldSep     = '|'
	ComponentSep = '^'
	RepeatSep    = '~'
	EscapeSep    = '\\'
	SubSep       = '&'
)

// Message is a parsed HL7 v2 message with segment access.
type Message struct {
	raw      string
	segments []Segment
}

type Segment struct {
	Name   string
	Fields []Field
}

type Field struct {
	Components [][]string // component -> repeat index -> subcomponents
}

func ParseHL7(raw string) (*Message, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, ErrInvalidHL7
	}
	lines := strings.Split(raw, "\r")
	if len(lines) == 1 {
		lines = strings.Split(raw, "\n")
	}
	var segs []Segment
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		name := line
		if len(line) >= 3 {
			name = line[:3]
		}
		parts := strings.Split(line, string(FieldSep))
		if parts[0] != name {
			return nil, ErrInvalidHL7
		}
		var fields []Field
		// field 0 is segment name without separator slot in some parsers; HL7 field 1 is parts[1]
		for i := 1; i < len(parts); i++ {
			fields = append(fields, parseField(parts[i]))
		}
		segs = append(segs, Segment{Name: name, Fields: fields})
	}
	if len(segs) == 0 || segs[0].Name != "MSH" {
		return nil, ErrInvalidHL7
	}
	return &Message{raw: raw, segments: segs}, nil
}

func parseField(s string) Field {
	s = unescape(s)
	repeats := strings.Split(s, string(RepeatSep))
	var comps [][]string
	for _, rep := range repeats {
		compParts := strings.Split(rep, string(ComponentSep))
		var subs []string
		for _, c := range compParts {
			subParts := strings.Split(c, string(SubSep))
			subs = append(subs, strings.Join(subParts, string(SubSep)))
		}
		comps = append(comps, subs)
	}
	return Field{Components: comps}
}

func unescape(s string) string {
	var b strings.Builder
	for i := 0; i < len(s); i++ {
		if s[i] == EscapeSep && i+1 < len(s) {
			switch s[i+1] {
			case 'F':
				b.WriteByte('|')
				i++
			case 'S':
				b.WriteByte('^')
				i++
			case 'T':
				b.WriteByte('&')
				i++
			case 'R':
				b.WriteByte('~')
				i++
			case 'E':
				b.WriteByte('\\')
				i++
			case 'X', 'x':
				if i+3 < len(s) {
					hex := s[i+2 : i+4]
					if v, err := strconv.ParseUint(hex, 16, 8); err == nil {
						b.WriteByte(byte(v))
						i += 3
					}
				}
			default:
				b.WriteByte(s[i])
			}
			continue
		}
		b.WriteByte(s[i])
	}
	return b.String()
}

func (m *Message) Segment(name string) []Segment {
	var out []Segment
	for _, s := range m.segments {
		if s.Name == name {
			out = append(out, s)
		}
	}
	return out
}

// Selector like "OBR-2" or "OBX-3.1" (1-based fields, 1-based components).
func (m *Message) Get(sel string) string {
	dot := strings.Index(sel, ".")
	segField := sel
	comp := 0
	if dot >= 0 {
		segField = sel[:dot]
		comp, _ = strconv.Atoi(sel[dot+1:])
	}
	dash := strings.Index(segField, "-")
	if dash < 0 {
		return ""
	}
	seg := segField[:dash]
	fieldNum, _ := strconv.Atoi(segField[dash+1:])
	segments := m.Segment(seg)
	if len(segments) == 0 || fieldNum < 1 {
		return ""
	}
	// MSH is special: MSH-1 is the field separator itself; Fields[0] is MSH-2.
	idx := fieldNum - 1
	if seg == "MSH" {
		if fieldNum == 1 {
			return string(FieldSep)
		}
		idx = fieldNum - 2
	}
	if idx < 0 || idx >= len(segments[0].Fields) {
		return ""
	}
	f := segments[0].Fields[idx]
	if len(f.Components) == 0 {
		return ""
	}
	if comp < 1 {
		// Join all repeats with ~ and components with ^ (HL7 wire form).
		parts := make([]string, 0, len(f.Components))
		for _, rep := range f.Components {
			parts = append(parts, strings.Join(rep, string(ComponentSep)))
		}
		return strings.Join(parts, string(RepeatSep))
	}
	c0 := f.Components[0]
	if comp > len(c0) {
		return ""
	}
	return c0[comp-1]
}

func (m *Message) MessageType() string {
	return m.Get("MSH-9")
}

func (m *Message) ControlID() string {
	return m.Get("MSH-10")
}

func (m *Message) Version() string {
	return m.Get("MSH-12")
}

// SegmentsOf returns all segments with the given name (in order).
func (m *Message) SegmentsOf(name string) []Segment {
	return m.Segment(name)
}

// GetFrom reads a selector (e.g. "OBX-5" or "OBX-3.1") from a specific segment instance.
func GetFrom(seg Segment, sel string) string {
	dot := strings.Index(sel, ".")
	segField := sel
	comp := 0
	if dot >= 0 {
		segField = sel[:dot]
		comp, _ = strconv.Atoi(sel[dot+1:])
	}
	dash := strings.Index(segField, "-")
	if dash < 0 {
		return ""
	}
	fieldNum, _ := strconv.Atoi(segField[dash+1:])
	if fieldNum < 1 {
		return ""
	}
	idx := fieldNum - 1
	if seg.Name == "MSH" {
		if fieldNum == 1 {
			return string(FieldSep)
		}
		idx = fieldNum - 2
	}
	if idx < 0 || idx >= len(seg.Fields) {
		return ""
	}
	f := seg.Fields[idx]
	if len(f.Components) == 0 {
		return ""
	}
	if comp < 1 {
		parts := make([]string, 0, len(f.Components))
		for _, rep := range f.Components {
			parts = append(parts, strings.Join(rep, string(ComponentSep)))
		}
		return strings.Join(parts, string(RepeatSep))
	}
	c0 := f.Components[0]
	if comp > len(c0) {
		return ""
	}
	return c0[comp-1]
}

// GetN returns field selector from the n-th (0-based) segment with that name.
func (m *Message) GetN(segName string, n int, fieldSel string) string {
	segs := m.Segment(segName)
	if n < 0 || n >= len(segs) {
		return ""
	}
	if !strings.Contains(fieldSel, "-") {
		fieldSel = segName + "-" + fieldSel
	}
	return GetFrom(segs[n], fieldSel)
}
