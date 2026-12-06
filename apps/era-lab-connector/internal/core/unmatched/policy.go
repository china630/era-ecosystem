package unmatched

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

type Policy struct {
	// Legacy v0.3.2 fields — ignored when hours / local retention are present.
	AutoArchiveDays int `json:"unmatchedAutoArchiveDays"`
	RetentionDays   int `json:"unmatchedRetentionDays"`
	HighlightHours  int `json:"highlightHours"`

	// v0.4.1 active thresholds (§3.H).
	AutoArchiveHours   int  `json:"unmatchedAutoArchiveHours"`
	LocalRetentionDays int  `json:"unmatchedLocalRetentionDays"`
	ArchiveOnCheckout  bool `json:"unmatchedArchiveOnCheckout"`
}

func DefaultPolicy() Policy {
	return Policy{
		AutoArchiveDays:    7,
		RetentionDays:      90,
		HighlightHours:     24,
		AutoArchiveHours:   72,
		LocalRetentionDays: 30,
		ArchiveOnCheckout:  true,
	}
}

type PolicyStore struct {
	mu   sync.RWMutex
	path string
	cur  Policy
}

func NewPolicyStore(dataRoot string) *PolicyStore {
	p := &PolicyStore{
		path: filepath.Join(dataRoot, "unmatched-policy.json"),
		cur:  DefaultPolicy(),
	}
	if b, err := os.ReadFile(p.path); err == nil {
		p.cur = PolicyFromJSON(b)
	}
	return p
}

func (p Policy) Normalized() Policy {
	out := DefaultPolicy()
	if p.HighlightHours > 0 {
		out.HighlightHours = p.HighlightHours
	}
	if p.AutoArchiveHours > 0 {
		out.AutoArchiveHours = p.AutoArchiveHours
	} else if p.AutoArchiveDays > 0 {
		out.AutoArchiveHours = p.AutoArchiveDays * 24
	}
	if p.LocalRetentionDays > 0 {
		out.LocalRetentionDays = p.LocalRetentionDays
	} else if p.RetentionDays > 0 {
		out.LocalRetentionDays = p.RetentionDays
	}
	// v0.4.1 payloads always send hours + checkout bool together.
	if p.AutoArchiveHours > 0 || p.LocalRetentionDays > 0 {
		out.ArchiveOnCheckout = p.ArchiveOnCheckout
	}
	out.AutoArchiveDays = out.AutoArchiveHours / 24
	if out.AutoArchiveDays < 1 {
		out.AutoArchiveDays = 1
	}
	out.RetentionDays = out.LocalRetentionDays
	return out
}

func (s *PolicyStore) Get() Policy {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.cur
}

func (s *PolicyStore) Save(p Policy) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cur = p.Normalized()
	b, err := json.MarshalIndent(s.cur, "", "  ")
	if err != nil {
		return err
	}
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, s.path)
}

func ParsePolicyFromConfig(raw json.RawMessage) Policy {
	if len(raw) == 0 {
		return DefaultPolicy()
	}
	var root struct {
		Policy json.RawMessage `json:"policy"`
	}
	if json.Unmarshal(raw, &root) != nil || len(root.Policy) == 0 {
		return DefaultPolicy()
	}
	return PolicyFromJSON(root.Policy)
}

// PolicyFromJSON parses GET /api/lis/policy (or a nested policy object).
func PolicyFromJSON(raw json.RawMessage) Policy {
	if len(raw) == 0 {
		return DefaultPolicy()
	}
	var pol Policy
	if json.Unmarshal(raw, &pol) != nil {
		return DefaultPolicy()
	}
	out := pol.Normalized()
	var keys map[string]json.RawMessage
	if json.Unmarshal(raw, &keys) == nil {
		if _, ok := keys["unmatchedArchiveOnCheckout"]; ok {
			out.ArchiveOnCheckout = pol.ArchiveOnCheckout
		}
	}
	return out
}
