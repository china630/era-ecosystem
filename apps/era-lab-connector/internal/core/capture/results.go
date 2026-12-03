package capture

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"era/lab-connector/internal/core/codemap"
	"era/lab-connector/internal/core/driver/mythicc2"
	"era/lab-connector/internal/core/labcatalog"
	"era/lab-connector/internal/core/labmap"
	"era/lab-connector/internal/core/labnorms"
	"era/lab-connector/internal/core/parser"
)

type ResultLine struct {
	PacketID   string `json:"packetId"`
	Device     string `json:"device"`
	PatientID  string `json:"patientId"`
	PatientRaw string `json:"patientRaw,omitempty"`
	IDStatus   string `json:"idStatus,omitempty"`
	ERACode    string `json:"eraCode,omitempty"`
	PanelCode  string `json:"panelCode,omitempty"`
	RawName    string `json:"rawName,omitempty"`
	RawCode    string `json:"rawCode,omitempty"`
	Value      string `json:"value"`
	Units      string `json:"units,omitempty"`
	// DeviceValue/DeviceUnits are the raw instrument reading before unitFactor conversion (UI tooltip).
	DeviceValue      string `json:"deviceValue,omitempty"`
	DeviceUnits      string `json:"deviceUnits,omitempty"`
	NormText         string `json:"normText,omitempty"`
	NormSource       string `json:"normSource,omitempty"`
	Flag             string `json:"flag,omitempty"`
	FlagSource       string `json:"flagSource,omitempty"`
	Reject           bool   `json:"reject,omitempty"`
	UnknownTest      bool   `json:"unknownTest,omitempty"`
	Ignored          bool   `json:"ignored,omitempty"`
	PacketIncomplete bool   `json:"packetIncomplete,omitempty"`
	Dup              bool   `json:"dup,omitempty"`
	ReceivedAt       string `json:"receivedAt"`
	DeviceTime       string `json:"deviceTime,omitempty"`
	Reviewed         bool   `json:"reviewed,omitempty"`
	CatalogMissing   bool   `json:"catalogMissing,omitempty"`
	ManualOnly       bool   `json:"manualOnly,omitempty"`
	SampleRef        string `json:"sampleRef,omitempty"`
	Seq              string `json:"seq,omitempty"`
}

type ResultsStore struct {
	mu     sync.RWMutex
	dir    string
	mapper *labmap.Mapper
	byID   map[string][]ResultLine
}

func NewResultsStore(dir string, mapper *labmap.Mapper) *ResultsStore {
	_ = os.MkdirAll(dir, 0o700)
	rs := &ResultsStore{dir: dir, mapper: mapper, byID: map[string][]ResultLine{}}
	return rs
}

func (rs *ResultsStore) path(id string) string {
	return filepath.Join(rs.dir, id+".results.json")
}

func (rs *ResultsStore) Save(id string, lines []ResultLine) error {
	b, err := json.MarshalIndent(lines, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(rs.path(id), b, 0o600); err != nil {
		return err
	}
	rs.mu.Lock()
	rs.byID[id] = lines
	rs.mu.Unlock()
	return nil
}

func (rs *ResultsStore) Get(id string) ([]ResultLine, bool) {
	rs.mu.RLock()
	if v, ok := rs.byID[id]; ok {
		rs.mu.RUnlock()
		return v, true
	}
	rs.mu.RUnlock()
	b, err := os.ReadFile(rs.path(id))
	if err != nil {
		return nil, false
	}
	var lines []ResultLine
	if json.Unmarshal(b, &lines) != nil {
		return nil, false
	}
	rs.mu.Lock()
	rs.byID[id] = lines
	rs.mu.Unlock()
	return lines, true
}

func (rs *ResultsStore) All() []ResultLine {
	rs.mu.RLock()
	defer rs.mu.RUnlock()
	var out []ResultLine
	for _, lines := range rs.byID {
		out = append(out, lines...)
	}
	return out
}

func (rs *ResultsStore) Backfill(metas []PacketMeta, loadRaw func(id string) ([]byte, error)) {
	for _, m := range metas {
		if _, ok := rs.Get(m.ID); ok {
			continue
		}
		raw, err := loadRaw(m.ID)
		if err != nil || len(raw) == 0 {
			continue
		}
		enc := Encoding(m.Encoding)
		if enc == "" {
			enc = EncUTF8
		}
		lines := ExtractResults(m, raw, enc, rs.mapper)
		_ = rs.Save(m.ID, lines)
	}
}

func ExtractResults(meta PacketMeta, wireOrPayload []byte, enc Encoding, mapper *labmap.Mapper) []ResultLine {
	if mapper == nil {
		mapper = labmap.New("")
	}
	payload := wireOrPayload
	cat := labcatalog.MustLoad()
	text := DecodeText(payload, enc)
	dev := strings.ToLower(meta.Device)
	var lines []ResultLine
	base := ResultLine{
		PacketID: meta.ID, Device: meta.Device, PatientID: meta.PatientIDCanon,
		PatientRaw: meta.PatientRaw, IDStatus: meta.IDStatus,
		PacketIncomplete: !meta.Complete || meta.Truncated,
		Dup:              meta.Dup, ReceivedAt: meta.ReceivedAt, DeviceTime: meta.DeviceTime,
		Reviewed: false,
	}

	if strings.Contains(dev, "mythic") || strings.HasPrefix(strings.TrimSpace(text), "MYTHIC") {
		fr, err := mythicc2.ParseFrame(payload)
		if err == nil && fr != nil {
			unitMap := codemap.NewTable("mythic", nil, mapper)
			for _, p := range fr.Params {
				out := mapper.Map("mythic", p.Code, p.Code)
				rl := base
				rl.RawName, rl.RawCode = p.Code, p.Code
				rl.Value = strings.TrimSpace(p.Value)
				if rl.Value == "....." {
					rl.Value = "—"
				}
				if rl.Value == "+++++" {
					rl.Value = ">>>"
				}
				rl.Reject = p.Reject == "*"
				rl.PacketIncomplete = !fr.Complete || base.PacketIncomplete
				if out.Ignored {
					rl.Ignored = true
					lines = append(lines, rl)
					continue
				}
				if out.Unknown {
					rl.UnknownTest = true
					lines = append(lines, rl)
					continue
				}
				rl.ERACode = out.ERA
				rl.DeviceValue = rl.Value
				rl.DeviceUnits = "g/dL" // Mythic HGB/MCHC; empty/ignored for others after transform
				if p.Code != "HGB" && p.Code != "MCHC" {
					rl.DeviceUnits = ""
				}
				rl.SampleRef = fr.SID
				rl.Seq = fr.SEQ
				before := rl.Value
				rl.Value, rl.ManualOnly = unitMap.UnitTransform(p.Code, rl.ERACode, rl.Value)
				if rl.Value != before && rl.DeviceUnits == "" {
					rl.DeviceUnits = "raw"
				}
				if pan, ok := cat.PanelForTest(rl.ERACode); ok {
					rl.PanelCode = pan.Code
				}
				an, okA := cat.Analyte(rl.ERACode)
				rl.CatalogMissing = okA && an.CatalogMissing || !okA
				if okA && rl.Units == "" {
					rl.Units = an.Unit
				}
				nr := labnorms.Evaluate(labnorms.Input{
					Code: rl.ERACode, Value: rl.Value, Unit: rl.Units,
					RefMin: p.Limits[1], RefMax: p.Limits[2],
					DeviceFlag: p.Flag, PreferDevice: true,
				}, "az")
				// Mythic limits: lowPanic;lowNormal;highNormal;highPanic — indices after value/reject/flag
				// Param limits [4]: lowPanic, lowNormal, highNormal, highPanic
				if len(p.Limits) >= 4 {
					nr = labnorms.Evaluate(labnorms.Input{
						Code: rl.ERACode, Value: rl.Value, Unit: rl.Units,
						RefMin: p.Limits[1], RefMax: p.Limits[2],
						DeviceFlag: p.Flag, PreferDevice: true,
					}, "az")
				}
				rl.Flag = string(nr.Flag)
				rl.FlagSource = nr.FlagSource
				rl.NormText = nr.NormText
				rl.NormSource = nr.NormSource
				lines = append(lines, rl)
			}
			return lines
		}
	}

	msg, err := parser.ParseHL7(normalizeHL7(payload))
	if err != nil {
		return lines
	}
	obx := msg.SegmentsOf("OBX")
	for i := range obx {
		name := msg.GetN("OBX", i, "OBX-4")
		code := msg.GetN("OBX", i, "OBX-3")
		if code == "" {
			code = msg.GetN("OBX", i, "OBX-3.1")
		}
		val := msg.GetN("OBX", i, "OBX-5")
		units := msg.GetN("OBX", i, "OBX-6")
		ref := msg.GetN("OBX", i, "OBX-7")
		out := mapper.Map(dev, name, code)
		rl := base
		rl.RawName, rl.RawCode = name, code
		rl.Value = strings.TrimSpace(val)
		rl.Units = units
		if out.Ignored {
			rl.Ignored = true
			lines = append(lines, rl)
			continue
		}
		if out.Unknown {
			rl.UnknownTest = true
			lines = append(lines, rl)
			continue
		}
		rl.ERACode = out.ERA
		if pan, ok := cat.PanelForTest(rl.ERACode); ok {
			rl.PanelCode = pan.Code
		}
		an, okA := cat.Analyte(rl.ERACode)
		rl.CatalogMissing = !okA || an.CatalogMissing
		if rl.Units == "" && okA {
			rl.Units = an.Unit
		}
		refMin, refMax := "", ""
		if looksNumericRange(ref) {
			refMin, refMax = splitRange(ref)
		}
		nr := labnorms.Evaluate(labnorms.Input{
			Code: rl.ERACode, Value: rl.Value, Unit: rl.Units,
			RefMin: refMin, RefMax: refMax,
		}, "az")
		rl.Flag = string(nr.Flag)
		rl.FlagSource = nr.FlagSource
		rl.NormText = nr.NormText
		if nr.NormSource == "device" {
			rl.NormSource = "device"
		} else {
			rl.NormSource = nr.NormSource
		}
		if refMin != "" || refMax != "" {
			rl.NormSource = "device"
			if rl.NormText == "" || rl.NormText == "—" {
				rl.NormText = ref
			}
		}
		lines = append(lines, rl)
	}
	return lines
}

var reRange = regexp.MustCompile(`^\s*([0-9]+(?:[.,][0-9]+)?)\s*[-–—]\s*([0-9]+(?:[.,][0-9]+)?)\s*$`)

func looksNumericRange(s string) bool {
	return reRange.MatchString(strings.TrimSpace(s))
}

func splitRange(s string) (string, string) {
	m := reRange.FindStringSubmatch(strings.TrimSpace(s))
	if len(m) != 3 {
		return "", ""
	}
	return strings.ReplaceAll(m[1], ",", "."), strings.ReplaceAll(m[2], ",", ".")
}

// RefBoundsFromText returns numeric refMin/refMax when s is a device-style range string.
func RefBoundsFromText(s string) (refMin, refMax string) {
	if !looksNumericRange(s) {
		return "", ""
	}
	return splitRange(s)
}

// GroupKey patient|panel|date in timezone.
func GroupKey(patientID, panelCode, receivedAt, tz string) string {
	day := receivedAt
	if loc, err := time.LoadLocation(tz); err == nil {
		if t, err := time.Parse(time.RFC3339Nano, receivedAt); err == nil {
			day = t.In(loc).Format("2006-01-02")
		}
	}
	return patientID + "|" + panelCode + "|" + day
}
