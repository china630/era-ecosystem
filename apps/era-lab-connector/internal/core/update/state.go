package update

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"time"
)

type Notes struct {
	Az string `json:"az"`
	Ru string `json:"ru"`
	En string `json:"en"`
}

type Available struct {
	ID        string `json:"id"`
	Version   string `json:"version"`
	SHA256    string `json:"sha256"`
	Size      int64  `json:"size"`
	Signature string `json:"signature"`
	Notes     Notes  `json:"notes"`
	Mandatory bool   `json:"mandatory"`
	URL       string `json:"url"`
	LocalPath string `json:"localPath,omitempty"`
}

type State struct {
	Status         string     `json:"status"` // idle|available|downloading|ready|started|success|rolled_back|failed
	DismissUntil   string     `json:"dismissUntil,omitempty"`
	Available      *Available `json:"available,omitempty"`
	FromVersion    string     `json:"fromVersion,omitempty"`
	ToVersion      string     `json:"toVersion,omitempty"`
	LastError      string     `json:"lastError,omitempty"`
	RejectedSHA    []string   `json:"rejectedSha,omitempty"`
	PostUpdateDone bool       `json:"postUpdateDone,omitempty"`
	mu             sync.Mutex `json:"-"`
}

func Dir(dataRoot string) string {
	return filepath.Join(dataRoot, "update")
}

func statePath(dataRoot string) string {
	return filepath.Join(Dir(dataRoot), "state.json")
}

func LoadState(dataRoot string) *State {
	_ = os.MkdirAll(Dir(dataRoot), 0o700)
	b, err := os.ReadFile(statePath(dataRoot))
	if err != nil {
		return &State{Status: "idle"}
	}
	var st State
	if json.Unmarshal(b, &st) != nil {
		return &State{Status: "idle"}
	}
	if st.Status == "" {
		st.Status = "idle"
	}
	return &st
}

func (s *State) Save(dataRoot string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_ = os.MkdirAll(Dir(dataRoot), 0o700)
	b, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	tmp := statePath(dataRoot) + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, statePath(dataRoot))
}

func (s *State) BannerVisible() bool {
	if s == nil || s.Available == nil {
		return false
	}
	if s.Status != "ready" && s.Status != "available" {
		return false
	}
	if s.Available.Mandatory {
		return true
	}
	if s.DismissUntil == "" {
		return true
	}
	t, err := time.Parse(time.RFC3339, s.DismissUntil)
	if err != nil {
		return true
	}
	return time.Now().After(t)
}

func (s *State) Dismiss(hours int) {
	if s.Available != nil && s.Available.Mandatory {
		return
	}
	s.DismissUntil = time.Now().Add(time.Duration(hours) * time.Hour).UTC().Format(time.RFC3339)
}
