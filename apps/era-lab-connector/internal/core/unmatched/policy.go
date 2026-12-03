package unmatched

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

type Policy struct {
	AutoArchiveDays int `json:"unmatchedAutoArchiveDays"`
	RetentionDays   int `json:"unmatchedRetentionDays"`
	HighlightHours  int `json:"highlightHours"`
}

func DefaultPolicy() Policy {
	return Policy{AutoArchiveDays: 7, RetentionDays: 90, HighlightHours: 24}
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
		var pol Policy
		if json.Unmarshal(b, &pol) == nil {
			p.cur = pol.Normalized()
		}
	}
	return p
}

func (p Policy) Normalized() Policy {
	out := DefaultPolicy()
	if p.AutoArchiveDays > 0 {
		out.AutoArchiveDays = p.AutoArchiveDays
	}
	if p.RetentionDays > 0 {
		out.RetentionDays = p.RetentionDays
	}
	if p.HighlightHours > 0 {
		out.HighlightHours = p.HighlightHours
	}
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
		Policy Policy `json:"policy"`
	}
	if json.Unmarshal(raw, &root) != nil || (root.Policy == (Policy{})) {
		return DefaultPolicy()
	}
	return root.Policy.Normalized()
}
