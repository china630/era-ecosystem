package codemap

import (
	"fmt"
	"strconv"
	"strings"

	"era/lab-connector/internal/core/labmap"
)

// Entry matches LisCodeMap / device config codeMap rows.
type Entry struct {
	DeviceCode  string   `json:"deviceCode"`
	AnalyteCode string   `json:"analyteCode"`
	ServiceCode string   `json:"serviceCode,omitempty"`
	UnitFactor  *float64 `json:"unitFactor,omitempty"`
	UnitOffset  *float64 `json:"unitOffset,omitempty"`
	ManualOnly  bool     `json:"manualOnly,omitempty"`
	Orderable   bool     `json:"orderable,omitempty"`
}

// Table resolves device codes to ERA analyte/service codes and unit transforms.
type Table struct {
	device string
	byDev  map[string]Entry
	mapper *labmap.Mapper
}

// NewTable builds a resolver for a device driver name (e.g. mythic).
// Server rows override built-in mythic defaults when present.
func NewTable(device string, rows []Entry, mapper *labmap.Mapper) *Table {
	t := &Table{
		device: strings.ToLower(strings.TrimSpace(device)),
		byDev:  map[string]Entry{},
		mapper: mapper,
	}
	for _, e := range rows {
		dc := strings.ToUpper(strings.TrimSpace(e.DeviceCode))
		if dc == "" {
			continue
		}
		t.byDev[dc] = e
	}
	for _, e := range builtinMythicDefaults() {
		dc := strings.ToUpper(e.DeviceCode)
		if _, ok := t.byDev[dc]; !ok {
			t.byDev[dc] = e
		}
	}
	return t
}

// Resolve maps a device test code to ERA analyte + service codes.
func (t *Table) Resolve(deviceCode string) (analyte, service string, ok bool) {
	dc := strings.ToUpper(strings.TrimSpace(deviceCode))
	if dc == "" {
		return "", "", false
	}
	if e, hit := t.byDev[dc]; hit && e.AnalyteCode != "" {
		svc := strings.TrimSpace(e.ServiceCode)
		if svc == "" {
			svc = "LAB-CBC"
		}
		return strings.TrimSpace(e.AnalyteCode), svc, true
	}
	if t.mapper != nil {
		out := t.mapper.Map(t.device, dc, dc)
		if !out.Unknown && !out.Ignored && out.ERA != "" {
			return out.ERA, panelForAnalyte(out.ERA), true
		}
	}
	return "", "", false
}

// UnitTransform applies unitFactor/unitOffset for a device code (or known analyte fallback).
func (t *Table) UnitTransform(deviceCode, analyteCode, rawValue string) (value string, manualOnly bool) {
	dc := strings.ToUpper(strings.TrimSpace(deviceCode))
	e, ok := t.byDev[dc]
	if !ok {
		e = fallbackByAnalyte(analyteCode)
	}
	if e.ManualOnly {
		return rawValue, true
	}
	factor := 1.0
	offset := 0.0
	if e.UnitFactor != nil {
		factor = *e.UnitFactor
	}
	if e.UnitOffset != nil {
		offset = *e.UnitOffset
	}
	if factor == 1 && offset == 0 {
		return rawValue, false
	}
	n, okN := parseFloat(rawValue)
	if !okN {
		return rawValue, false
	}
	return formatFloat(n*factor + offset), false
}

func (t *Table) ManualOnly(deviceCode string) bool {
	dc := strings.ToUpper(strings.TrimSpace(deviceCode))
	if e, ok := t.byDev[dc]; ok {
		return e.ManualOnly
	}
	return false
}

// MatchKeys returns upper-case tokens used to intersect with order item codes.
func (t *Table) MatchKeys(deviceCodes []string) map[string]struct{} {
	keys := make(map[string]struct{})
	for _, dc := range deviceCodes {
		dc = strings.TrimSpace(dc)
		if dc == "" {
			continue
		}
		if analyte, service, ok := t.Resolve(dc); ok {
			if analyte != "" {
				keys[strings.ToUpper(analyte)] = struct{}{}
			}
			if service != "" {
				keys[strings.ToUpper(service)] = struct{}{}
			}
		}
		keys[strings.ToUpper(dc)] = struct{}{}
	}
	return keys
}

func panelForAnalyte(era string) string {
	era = strings.TrimSpace(era)
	switch strings.ToUpper(era) {
	case "WBC", "RBC", "HGB", "HCT", "PLT", "LYMPH#", "MXD#", "NEUT#", "LYMPH%", "MXD%", "NEUT%",
		"MCV", "MCH", "MCHC", "RDW-CV", "MPV", "PLT-PCT", "PDW":
		return "LAB-CBC"
	default:
		return ""
	}
}

func builtinMythicDefaults() []Entry {
	f10 := 10.0
	zero := 0.0
	codes := []struct {
		dc, analyte string
		factor      *float64
		manual      bool
	}{
		{"WBC", "WBC", nil, false},
		{"RBC", "RBC", nil, false},
		{"HGB", "HGB", &f10, false},
		{"HCT", "HCT", nil, false},
		{"PLT", "PLT", nil, false},
		{"LYM", "LYMPH#", nil, false},
		{"MON", "MXD#", nil, false},
		{"GRA", "NEUT#", nil, false},
		{"LYM%", "LYMPH%", nil, false},
		{"MON%", "MXD%", nil, false},
		{"GRA%", "NEUT%", nil, false},
		{"MCV", "MCV", nil, false},
		{"MCH", "MCH", nil, false},
		{"MCHC", "MCHC", &f10, false},
		{"RDW", "RDW-CV", nil, false},
		{"MPV", "MPV", nil, false},
		{"PCT", "PLT-PCT", nil, false},
		{"THT", "PLT-PCT", nil, false},
		{"PDW", "PDW", nil, true}, // TODO(verify): Mythic PDW unit (% vs fL) — manual until confirmed
	}
	out := make([]Entry, 0, len(codes))
	for _, c := range codes {
		out = append(out, Entry{
			DeviceCode:  c.dc,
			AnalyteCode: c.analyte,
			ServiceCode: "LAB-CBC",
			UnitFactor:  c.factor,
			UnitOffset:  &zero,
			ManualOnly:  c.manual,
		})
	}
	return out
}

func fallbackByAnalyte(analyte string) Entry {
	a := strings.ToUpper(strings.TrimSpace(analyte))
	f10 := 10.0
	switch a {
	case "HGB", "MCHC":
		return Entry{AnalyteCode: a, UnitFactor: &f10}
	default:
		return Entry{}
	}
}

func parseFloat(v string) (float64, bool) {
	s := strings.TrimSpace(strings.ReplaceAll(v, ",", "."))
	if s == "" || s == "—" || s == ">>>" {
		return 0, false
	}
	n, err := strconv.ParseFloat(s, 64)
	return n, err == nil
}

func formatFloat(n float64) string {
	s := fmt.Sprintf("%.4f", n)
	s = strings.TrimRight(s, "0")
	s = strings.TrimRight(s, ".")
	if s == "" {
		return "0"
	}
	return s
}
