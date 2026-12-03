package profile

import (
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"path/filepath"
	"strings"

	"gopkg.in/yaml.v3"
)

//go:embed builtin
var builtin embed.FS

type Status string

const (
	StatusDraft      Status = "draft"
	StatusUnverified Status = "unverified"
	StatusVerified   Status = "verified"
)

type Profile struct {
	TemplateKey string `yaml:"templateKey" json:"templateKey"`
	DisplayName string `yaml:"displayName" json:"displayName"`
	Status      Status `yaml:"status" json:"status"`
	SendMode    string `yaml:"sendMode" json:"sendMode"`
	Enabled     *bool  `yaml:"enabled" json:"enabled"`
	Selectors   struct {
		PatientID      string `yaml:"patientId"`
		SampleRef      string `yaml:"sampleRef"`
		Barcode        string `yaml:"barcode"`
		DeviceSampleID string `yaml:"deviceSampleId"`
		Kind           struct {
			Field string            `yaml:"field"`
			Map   map[string]string `yaml:"map"`
		} `yaml:"kind"`
		TestCode     string `yaml:"testCode"`
		TestName     string `yaml:"testName"`
		Value        string `yaml:"value"`
		Units        string `yaml:"units"`
		Flags        string `yaml:"flags"`
		RefRange     string `yaml:"refRange"`
		ResultTime   string `yaml:"resultTime"`
		SpecimenType string `yaml:"specimenType"`
		Position     string `yaml:"position"`
		ExtFlags     string `yaml:"extFlags"`
	} `yaml:"selectors"`
	Mapping []struct {
		Device string `yaml:"device"`
		Era    string `yaml:"era"`
		Units  string `yaml:"units"`
	} `yaml:"mapping"`
	HostQuery struct {
		Enabled      bool   `yaml:"enabled"`
		BarcodeField string `yaml:"barcodeField"`
	} `yaml:"hostQuery"`
	Transport struct {
		Type             string   `yaml:"type"`
		Port             int      `yaml:"port"`
		AllowedRemoteIPs []string `yaml:"allowedRemoteIps"`
	} `yaml:"transport"`
	Pipeline struct {
		Framer string `yaml:"framer"`
		Parser string `yaml:"parser"`
	} `yaml:"pipeline"`
	Extends     string `yaml:"extends"`
	Driver      string `yaml:"driver"`
	CaptureMode bool   `yaml:"captureMode"`
}

var ErrUnverifiedAutoSend = errors.New("unverified profile cannot use AUTO_SEND")

type SendMode string

const (
	SendAutoSend    SendMode = "AUTO_SEND"
	SendTechReview  SendMode = "TECH_REVIEW"
	SendCaptureOnly SendMode = "CAPTURE_ONLY"
)

type ResultLine struct {
	DeviceCode  string
	AnalyteCode string
	TestName    string
	Value       string
	Units       string
	Flags       string
	RefRange    string
	ExtFlags    string
	ResultTime  string
}

type ResultSet struct {
	PatientID      string
	SampleRef      string
	Barcode        string
	DeviceSampleID string
	Kind           string // patient, qc, calibration
	SpecimenType   string
	Position       string
	Lines          []ResultLine
}

// IndexedFieldGetter returns selector values for the n-th repeating segment (0-based),
// e.g. getN(0, "OBX-5") for the first OBX.
type IndexedFieldGetter func(n int, selector string) string

func LoadBuiltin(key string) (*Profile, error) {
	key = strings.TrimSuffix(key, ".yaml")
	// Accept templateKey with @semver (sysmex.xn-l.astm@1.0.0 → look for xn-l.astm.yaml etc.).
	baseKey := key
	if at := strings.Index(key, "@"); at >= 0 {
		baseKey = key[:at]
	}
	candidates := []string{
		fmt.Sprintf("builtin/%s.yaml", key),
		fmt.Sprintf("builtin/%s.yaml", baseKey),
	}
	// vendor.model.driver → vendor/model.driver.yaml
	if parts := strings.Split(baseKey, "."); len(parts) >= 2 {
		candidates = append(candidates,
			fmt.Sprintf("builtin/%s/%s.yaml", parts[0], strings.Join(parts[1:], ".")),
		)
	}
	var b []byte
	var err error
	var path string
	for _, c := range candidates {
		b, err = builtin.ReadFile(c)
		if err == nil {
			path = c
			break
		}
	}
	if err != nil || len(b) == 0 {
		var found bool
		_ = fs.WalkDir(builtin, ".", func(p string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil || d.IsDir() {
				return walkErr
			}
			name := strings.TrimSuffix(filepath.Base(p), ".yaml")
			if name == baseKey || name == key || strings.HasSuffix(baseKey, name) || strings.Contains(p, strings.ReplaceAll(baseKey, ".", "/")) {
				var readErr error
				b, readErr = builtin.ReadFile(p)
				if readErr == nil {
					path = p
					found = true
					return fs.SkipAll
				}
			}
			return nil
		})
		if !found {
			if err == nil {
				err = fmt.Errorf("builtin profile %q not found", key)
			}
			return nil, err
		}
	}
	_ = path
	var p Profile
	if err := yaml.Unmarshal(b, &p); err != nil {
		return nil, err
	}
	if p.Extends != "" {
		base, err := LoadBuiltin(strings.TrimSuffix(p.Extends, ".yaml"))
		if err != nil {
			return nil, err
		}
		mergeProfiles(base, &p)
	}
	return &p, nil
}

func mergeProfiles(base, child *Profile) {
	if child.DisplayName == "" {
		child.DisplayName = base.DisplayName
	}
	if child.SendMode == "" {
		child.SendMode = base.SendMode
	}
	if child.Selectors.Barcode == "" {
		child.Selectors = base.Selectors
	}
	if len(child.Mapping) == 0 {
		child.Mapping = base.Mapping
	}
	if child.Pipeline.Framer == "" {
		child.Pipeline = base.Pipeline
	}
}

func (p *Profile) EffectiveSendMode() (string, error) {
	if p == nil {
		return "", errors.New("nil profile")
	}
	if p.Status == StatusUnverified {
		return string(SendTechReview), nil
	}
	if p.Status == StatusDraft || p.CaptureMode {
		return string(SendCaptureOnly), nil
	}
	mode := p.SendMode
	if mode == "" {
		mode = string(SendTechReview)
	}
	if p.Status == StatusUnverified && mode == string(SendAutoSend) {
		return "", ErrUnverifiedAutoSend
	}
	if p.Enabled != nil && !*p.Enabled {
		return string(SendCaptureOnly), nil
	}
	return mode, nil
}

// ExtractResultSet maps parsed HL7 getters into domain result set.
type FieldGetter func(selector string) string

// Extract maps header fields and a single OBX line (first segment via get).
// Prefer ExtractAll when multiple OBX rows exist.
func (p *Profile) Extract(get FieldGetter) ResultSet {
	return p.ExtractAll(1, func(_ int, sel string) string {
		if sel == "" {
			return ""
		}
		return get(sel)
	}, get)
}

// ExtractAll walks OBX rows 0..obxCount-1 via getN; header fields use getHeader (or getN(0,*)).
func (p *Profile) ExtractAll(obxCount int, getN IndexedFieldGetter, getHeader FieldGetter) ResultSet {
	if getHeader == nil {
		getHeader = func(sel string) string { return getN(0, sel) }
	}
	rs := ResultSet{
		PatientID:      getHeader(p.Selectors.PatientID),
		SampleRef:      getHeader(p.Selectors.SampleRef),
		Barcode:        getHeader(p.Selectors.Barcode),
		DeviceSampleID: getHeader(p.Selectors.DeviceSampleID),
		SpecimenType:   getHeader(p.Selectors.SpecimenType),
		Position:       getHeader(p.Selectors.Position),
	}
	if p.Selectors.Kind.Field != "" {
		raw := getHeader(p.Selectors.Kind.Field)
		if mapped, ok := p.Selectors.Kind.Map[raw]; ok {
			rs.Kind = mapped
		} else {
			rs.Kind = "patient"
		}
	} else {
		rs.Kind = "patient"
	}
	if obxCount < 1 {
		obxCount = 1
	}
	for i := 0; i < obxCount; i++ {
		code := ""
		if p.Selectors.TestCode != "" {
			code = getN(i, p.Selectors.TestCode)
		}
		name := ""
		if p.Selectors.TestName != "" {
			name = getN(i, p.Selectors.TestName)
		}
		val := getN(i, p.Selectors.Value)
		units := getN(i, p.Selectors.Units)
		flags := getN(i, p.Selectors.Flags)
		ref := ""
		if p.Selectors.RefRange != "" {
			ref = getN(i, p.Selectors.RefRange)
		}
		ext := ""
		if p.Selectors.ExtFlags != "" {
			ext = getN(i, p.Selectors.ExtFlags)
		}
		rt := ""
		if p.Selectors.ResultTime != "" {
			rt = getN(i, p.Selectors.ResultTime)
		}
		if code == "" && name == "" && val == "" {
			continue
		}
		key := code
		if key == "" {
			key = name
		}
		rs.Lines = append(rs.Lines, ResultLine{
			DeviceCode:  key,
			AnalyteCode: mapDeviceCode(p, key),
			TestName:    name,
			Value:       val,
			Units:       units,
			Flags:       flags,
			RefRange:    ref,
			ExtFlags:    ext,
			ResultTime:  rt,
		})
	}
	return rs
}

func mapDeviceCode(p *Profile, device string) string {
	for _, m := range p.Mapping {
		if strings.EqualFold(m.Device, device) {
			return m.Era
		}
	}
	return device
}
