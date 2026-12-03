package labmap

import (
	"os"
	"strings"
	"sync"

	"gopkg.in/yaml.v3"
)

type Rule struct {
	Device string `yaml:"device" json:"device"`
	Match  string `yaml:"match,omitempty" json:"match,omitempty"`
	Code   string `yaml:"code,omitempty" json:"code,omitempty"`
	ERA    string `yaml:"era" json:"era"`
}

type IgnoreRule struct {
	Device string `yaml:"device" json:"device"`
	Match  string `yaml:"match" json:"match"`
}

type File struct {
	Rules  []Rule       `yaml:"rules"`
	Ignore []IgnoreRule `yaml:"ignore"`
}

type Mapper struct {
	mu       sync.RWMutex
	user     File
	userPath string
}

func New(userPath string) *Mapper {
	m := &Mapper{userPath: userPath}
	_ = m.Reload()
	return m
}

func (m *Mapper) Reload() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.user = File{}
	if m.userPath == "" {
		return nil
	}
	b, err := os.ReadFile(m.userPath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	return yaml.Unmarshal(b, &m.user)
}

func (m *Mapper) SaveRule(r Rule) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	found := false
	for i := range m.user.Rules {
		if strings.EqualFold(m.user.Rules[i].Device, r.Device) &&
			((r.Match != "" && strings.EqualFold(m.user.Rules[i].Match, r.Match)) ||
				(r.Code != "" && m.user.Rules[i].Code == r.Code)) {
			m.user.Rules[i] = r
			found = true
			break
		}
	}
	if !found {
		m.user.Rules = append(m.user.Rules, r)
	}
	return m.persistLocked()
}

func (m *Mapper) DeleteRule(device, match, code string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := m.user.Rules[:0]
	for _, r := range m.user.Rules {
		if strings.EqualFold(r.Device, device) &&
			((match != "" && strings.EqualFold(r.Match, match)) || (code != "" && r.Code == code)) {
			continue
		}
		out = append(out, r)
	}
	m.user.Rules = out
	return m.persistLocked()
}

func (m *Mapper) Rules() []Rule {
	m.mu.RLock()
	defer m.mu.RUnlock()
	out := make([]Rule, len(m.user.Rules))
	copy(out, m.user.Rules)
	return out
}

func (m *Mapper) persistLocked() error {
	if m.userPath == "" {
		return nil
	}
	b, err := yaml.Marshal(&m.user)
	if err != nil {
		return err
	}
	tmp := m.userPath + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, m.userPath)
}

type Outcome struct {
	ERA     string
	Ignored bool
	Unknown bool
}

func NormalizeName(s string) string {
	s = strings.TrimSpace(s)
	s = strings.Join(strings.Fields(s), " ")
	// strip method suffix in parentheses
	if i := strings.LastIndex(s, "("); i > 0 && strings.HasSuffix(s, ")") {
		s = strings.TrimSpace(s[:i])
	}
	return strings.ToLower(s)
}

func (m *Mapper) Map(device, name, code string) Outcome {
	device = strings.ToLower(strings.TrimSpace(device))
	norm := NormalizeName(name)
	code = strings.TrimSpace(code)

	m.mu.RLock()
	user := m.user
	m.mu.RUnlock()

	for _, ig := range append(user.Ignore, builtinIgnore...) {
		if deviceMatch(ig.Device, device) && NormalizeName(ig.Match) == norm {
			return Outcome{Ignored: true}
		}
	}
	for _, r := range user.Rules {
		if !deviceMatch(r.Device, device) {
			continue
		}
		if r.Code != "" && r.Code == code {
			return Outcome{ERA: r.ERA}
		}
		if r.Match != "" && NormalizeName(r.Match) == norm {
			return Outcome{ERA: r.ERA}
		}
	}
	for _, r := range builtinRules {
		if !deviceMatch(r.Device, device) {
			continue
		}
		if r.Code != "" && r.Code == code {
			return Outcome{ERA: r.ERA}
		}
		if r.Match != "" && NormalizeName(r.Match) == norm {
			return Outcome{ERA: r.ERA}
		}
	}
	// Mythic parameter codes (before identity — LYM% etc. are not final ERA codes)
	if device == "mythic" && code != "" {
		up := strings.ToUpper(code)
		if era, ok := mythicDirect[up]; ok {
			return Outcome{ERA: era}
		}
		if era, ok := mythicDirect[code]; ok {
			return Outcome{ERA: era}
		}
	}
	// identity: name or code equals ERA code
	cand := strings.ToUpper(strings.TrimSpace(code))
	if cand == "" {
		cand = strings.ToUpper(strings.TrimSpace(name))
	}
	if cand != "" && looksLikeERACode(cand) {
		return Outcome{ERA: cand}
	}
	return Outcome{Unknown: true}
}

func deviceMatch(ruleDevice, device string) bool {
	return ruleDevice == "" || strings.EqualFold(ruleDevice, device)
}

func looksLikeERACode(s string) bool {
	if len(s) < 2 || len(s) > 16 {
		return false
	}
	for _, r := range s {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '-' || r == '%' || r == '#' {
			continue
		}
		return false
	}
	return true
}

var builtinIgnore = []IgnoreRule{
	{Device: "mindray", Match: "AST/ALT"},
}

var builtinRules = []Rule{
	{Device: "mindray", Match: "Glucose", ERA: "GLU"},
	{Device: "mindray", Match: "Alanine Aminotransferase", ERA: "ALT"},
	{Device: "mindray", Match: "Aspartate Aminotransferase", ERA: "AST"},
	{Device: "mindray", Match: "Creatinine", ERA: "CREA"},
	{Device: "finecare", Code: "27", ERA: "TT3"},
	{Device: "finecare", Match: "T3", ERA: "TT3"},
	{Device: "finecare", Code: "30", ERA: "VITD"},
	{Device: "finecare", Match: "Vitamin D", ERA: "VITD"},
}

// TODO(verify): MON→MXD, GRA→NEUT, RDW→RDW-CV mapping for Mythic 3-part diff.
var mythicDirect = map[string]string{
	"WBC": "WBC", "RBC": "RBC", "HGB": "HGB", "HCT": "HCT", "PLT": "PLT",
	"MCV": "MCV", "MCH": "MCH", "MCHC": "MCHC", "MPV": "MPV", "PCT": "PLT-PCT", "THT": "PLT-PCT", "PDW": "PDW",
	"LYM%": "LYMPH%", "MON%": "MXD%", "GRA%": "NEUT%",
	"LYM": "LYMPH#", "MON": "MXD#", "GRA": "NEUT#",
	"RDW": "RDW-CV",
}
