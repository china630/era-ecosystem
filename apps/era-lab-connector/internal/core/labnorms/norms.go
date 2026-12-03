package labnorms

import (
	"encoding/json"
	"math"
	"strconv"
	"strings"

	"era/lab-connector/internal/core/labcatalog"
)

type Flag string

const (
	FlagNormal   Flag = "NORMAL"
	FlagHigh     Flag = "HIGH"
	FlagLow      Flag = "LOW"
	FlagCritical Flag = "CRITICAL"
	FlagNone     Flag = ""
)

type BoundKind string

const (
	Interval    BoundKind = "INTERVAL"
	UpperOnly   BoundKind = "UPPER_ONLY"
	LowerOnly   BoundKind = "LOWER_ONLY"
	Zones       BoundKind = "ZONES"
	Qualitative BoundKind = "QUALITATIVE"
)

type Input struct {
	Code      string
	Value     string
	Unit      string
	RefMin    string
	RefMax    string
	BoundKind BoundKind
	ZonesJSON string
	// DeviceFlag from Mythic B field: h/l/H/L/D/empty
	DeviceFlag string
	// PreferDevice when true uses device flag if present
	PreferDevice bool
}

type Result struct {
	Flag       Flag
	NormText   string
	RefMin     string
	RefMax     string
	NormSource string // device|ERA|none
	FlagSource string // device|ERA|none
}

func IsNoResult(v string) bool {
	s := strings.TrimSpace(v)
	return s == "" || s == "-" || s == "—" || s == "–" || s == "....."
}

func ParseNum(v string) (float64, bool) {
	s := strings.TrimSpace(strings.ReplaceAll(v, ",", "."))
	if s == "" || s == "+++++" {
		return 0, false
	}
	n, err := strconv.ParseFloat(s, 64)
	return n, err == nil
}

// Evaluate ports ERA clinic flag logic (sex unknown → shared bounds only).
func Evaluate(in Input, lang string) Result {
	out := Result{Flag: FlagNone, NormSource: "none", FlagSource: "none"}
	if IsNoResult(in.Value) {
		return out
	}
	if in.Value == "+++++" {
		out.NormText = "oor"
		out.Flag = FlagNone // TODO(verify): CRITICAL vs display >>>
		out.FlagSource = "device"
		return out
	}

	cat := labcatalog.MustLoad()
	an, ok := cat.Analyte(in.Code)
	refMin, refMax := in.RefMin, in.RefMax
	kind := in.BoundKind
	if kind == "" && ok {
		kind = BoundKind(an.BoundKind)
	}
	if refMin == "" && ok {
		refMin = an.RefMin
	}
	if refMax == "" && ok {
		refMax = an.RefMax
	}

	normFromDevice := in.RefMin != "" || in.RefMax != ""
	if normFromDevice {
		out.NormSource = "device"
		out.NormText = formatRange(refMin, refMax, in.Unit)
	} else if ok && an.NormText != nil {
		out.NormSource = "ERA"
		if t := an.NormText[lang]; t != "" {
			out.NormText = t
		} else if t := an.NormText["en"]; t != "" {
			out.NormText = t
		} else if t := an.NormText["az"]; t != "" {
			out.NormText = t
		}
	} else if refMin != "" || refMax != "" {
		out.NormSource = "ERA"
		unit := in.Unit
		if unit == "" && ok {
			unit = an.Unit
		}
		out.NormText = formatRange(refMin, refMax, unit)
	}
	out.RefMin, out.RefMax = refMin, refMax

	if in.PreferDevice && in.DeviceFlag != "" {
		if f, ok := mapDeviceFlag(in.DeviceFlag); ok {
			out.Flag = f
			out.FlagSource = "device"
			return out
		}
		// TODO(verify): Mythic flag D meaning
	}

	num, okNum := ParseNum(in.Value)
	if !okNum {
		return out
	}

	if kind == Zones || in.Code == "VITD" || strings.EqualFold(in.Code, "Vitamin D") {
		zones := in.ZonesJSON
		if zones == "" && ok && len(an.Zones) > 0 {
			b, _ := json.Marshal(an.Zones)
			zones = string(b)
		}
		if zones == "" && len(cat.VitaminDZones) > 0 {
			b, _ := json.Marshal(cat.VitaminDZones)
			zones = string(b)
		}
		out.Flag = flagZones(num, zones)
		out.FlagSource = "ERA"
		if out.NormSource == "none" {
			out.NormSource = "ERA"
		}
		return out
	}

	minN, hasMin := ParseNum(refMin)
	maxN, hasMax := ParseNum(refMax)
	switch kind {
	case UpperOnly:
		if hasMax {
			if num > maxN {
				out.Flag = FlagHigh
			} else {
				out.Flag = FlagNormal
			}
			out.FlagSource = "ERA"
		}
	case LowerOnly:
		if hasMin {
			if num < minN {
				out.Flag = FlagLow
			} else {
				out.Flag = FlagNormal
			}
			out.FlagSource = "ERA"
		}
	default: // INTERVAL
		if hasMin || hasMax {
			out.Flag = flagInterval(num, minN, hasMin, maxN, hasMax)
			out.FlagSource = "ERA"
		}
	}
	return out
}

func mapDeviceFlag(b string) (Flag, bool) {
	switch strings.TrimSpace(b) {
	case "h":
		return FlagHigh, true
	case "l":
		return FlagLow, true
	case "H", "L":
		return FlagCritical, true
	case "D":
		return FlagNone, false
	case "":
		return FlagNormal, true
	default:
		return FlagNone, false
	}
}

func flagInterval(num, min float64, hasMin bool, max float64, hasMax bool) Flag {
	if hasMin && num < min {
		if num < min*0.5 {
			return FlagCritical
		}
		return FlagLow
	}
	if hasMax && num > max {
		if num > max*1.5 {
			return FlagCritical
		}
		return FlagHigh
	}
	return FlagNormal
}

func flagZones(num float64, zonesJSON string) Flag {
	var zones []map[string]any
	_ = json.Unmarshal([]byte(zonesJSON), &zones)
	if len(zones) == 0 || math.IsNaN(num) {
		return FlagNormal
	}
	var inRange map[string]any
	for _, z := range zones {
		if b, _ := z["inRange"].(bool); b {
			inRange = z
			break
		}
	}
	if inRange != nil {
		min, okMin := zoneNum(inRange["min"])
		max, okMax := zoneNum(inRange["max"])
		if okMin && num < min {
			return FlagLow
		}
		if okMax && num > max {
			return FlagHigh
		}
		return FlagNormal
	}
	// No inRange band: treat below first max as LOW when severe/deficit style
	for _, z := range zones {
		max, okMax := zoneNum(z["max"])
		min, okMin := zoneNum(z["min"])
		if okMax && !okMin && num <= max {
			return FlagLow
		}
		if okMin && okMax && num >= min && num <= max {
			if b, _ := z["inRange"].(bool); b {
				return FlagNormal
			}
			return FlagLow
		}
	}
	return FlagNormal
}

func zoneNum(v any) (float64, bool) {
	switch t := v.(type) {
	case string:
		return ParseNum(t)
	case float64:
		return t, true
	default:
		return 0, false
	}
}

func formatRange(min, max, unit string) string {
	u := strings.TrimSpace(unit)
	switch {
	case min != "" && max != "":
		s := min + "-" + max
		if u != "" {
			s += " " + u
		}
		return s
	case max != "":
		s := "≤" + max
		if u != "" {
			s += " " + u
		}
		return s
	case min != "":
		s := "≥" + min
		if u != "" {
			s += " " + u
		}
		return s
	default:
		return "—"
	}
}
