package mythicc2

import (
	"strings"
)

type Param struct {
	Code   string
	Value  string
	Reject string
	Flag   string
	Limits [4]string
	Status string // ""|oor|invalid
}

type Frame struct {
	Complete bool
	Kind     string
	Date     string
	Time     string
	Mode     string
	SEQ      string
	SID      string
	PID      string
	Params   []Param
	Extras   map[string]string
	CRC      CRCResult
}

// Frame kind classes (PacketMeta.Kind).
const (
	KindResult  = "result"
	KindConnect = "connect"
	KindStartup = "startup"
	KindReady   = "ready"
	KindCali    = "cali"
	KindUnknown = "unknown"
)

// KindClass maps the raw KIND header field to a PacketMeta.Kind value.
func (f *Frame) KindClass() string {
	if f == nil {
		return KindUnknown
	}
	return ClassifyKind(f.Kind)
}

// ClassifyKind maps a raw KIND token (RESULT, CONNECT, ...) to a kind class.
func ClassifyKind(kind string) string {
	switch strings.ToUpper(strings.TrimSpace(kind)) {
	case "RESULT":
		return KindResult
	case "CONNECT":
		return KindConnect
	case "STARTUP":
		return KindStartup
	case "RESULT_READY":
		return KindReady
	case "CALI":
		return KindCali
	default:
		return KindUnknown
	}
}

// IsControl reports a single-line service frame (CONNECT, STARTUP, other
// unknown KIND) that carries no patient sample. RESULT, RESULT_READY and CALI
// are never control frames.
func (f *Frame) IsControl() bool {
	if f == nil || f.Kind == "" {
		return false
	}
	switch ClassifyKind(f.Kind) {
	case KindResult, KindReady, KindCali:
		return false
	}
	return true
}

func ParseFrame(raw []byte) (*Frame, error) {
	s := string(raw)
	s = strings.ReplaceAll(s, "\r\n", "\n")
	s = strings.ReplaceAll(s, "\r", "\n")
	lines := strings.Split(s, "\n")
	out := &Frame{Extras: map[string]string{}}
	paramCodes := map[string]bool{
		"WBC": true, "RBC": true, "HGB": true, "HCT": true, "PLT": true,
		"LYM": true, "MON": true, "GRA": true, "LYM%": true, "MON%": true, "GRA%": true,
		"MCV": true, "MCH": true, "MCHC": true, "RDW": true, "MPV": true, "PCT": true, "THT": true, "PDW": true,
	}
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		parts := strings.Split(line, ";")
		key := strings.TrimSpace(parts[0])
		switch {
		case strings.HasPrefix(key, "MYTHIC"):
			out.Kind = "RESULT"
			if len(parts) > 2 {
				out.Kind = strings.TrimSpace(parts[2])
			}
		case key == "DATE" && len(parts) > 1:
			out.Date = strings.TrimSpace(parts[1])
		case key == "TIME" && len(parts) > 1:
			out.Time = strings.TrimSpace(parts[1])
		case key == "MODE" && len(parts) > 1:
			out.Mode = strings.TrimSpace(parts[1])
		case key == "SEQ" && len(parts) > 1:
			// Mythic: SEQ;<n>;0 — keep full remainder so UI can show run number.
			out.SEQ = strings.TrimSpace(strings.Join(parts[1:], ";"))
		case key == "SID" && len(parts) > 1:
			out.SID = strings.TrimSpace(parts[1])
		case key == "PID" && len(parts) > 1:
			out.PID = strings.TrimSpace(parts[1])
		case strings.HasPrefix(key, "END_RESULT") || strings.HasPrefix(key, "END_CALI"):
			out.Complete = true
		case strings.Contains(key, "CURVE") || strings.HasPrefix(key, "*THRESHOLDS") || key == "ALARMS" || strings.HasPrefix(key, "INTERPRETIVE"):
			out.Extras[key] = line
		default:
			if paramCodes[key] && len(parts) >= 2 {
				p := Param{Code: key, Value: strings.TrimSpace(parts[1])}
				if len(parts) > 2 {
					p.Reject = strings.TrimSpace(parts[2])
				}
				if len(parts) > 3 {
					p.Flag = strings.TrimSpace(parts[3])
				}
				for i := 0; i < 4 && 4+i < len(parts); i++ {
					p.Limits[i] = strings.TrimSpace(parts[4+i])
				}
				if p.Value == "+++++" {
					p.Status = "oor"
				} else if p.Value == "....." {
					p.Status = "invalid"
				}
				out.Params = append(out.Params, p)
			}
		}
	}
	if out.IsControl() {
		// Single-line service frame: complete once its CR arrived.
		out.Complete = len(raw) > 0 && raw[len(raw)-1] == 0x0D
		out.CRC = CRCResult{Status: CRCUnverified, Detail: "control"}
		return out, nil
	}
	if out.Complete {
		out.CRC = VerifyENDRESULTCRC(raw)
	} else {
		out.CRC = CRCResult{Status: CRCUnverified, Detail: "incomplete"}
	}
	return out, nil
}
