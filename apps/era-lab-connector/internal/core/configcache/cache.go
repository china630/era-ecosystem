package configcache

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// FileName under data root for last successful ERA machine config.
const FileName = "config-cache.json"

type Snapshot struct {
	ETag          string          `json:"etag"`
	ConfigVersion string          `json:"configVersion"`
	FetchedAt     string          `json:"fetchedAt"`
	Raw           json.RawMessage `json:"raw"`
}

func Path(dataRoot string) string {
	return filepath.Join(dataRoot, FileName)
}

func Load(dataRoot string) (Snapshot, error) {
	var s Snapshot
	b, err := os.ReadFile(Path(dataRoot))
	if err != nil {
		return s, err
	}
	err = json.Unmarshal(b, &s)
	return s, err
}

func Save(dataRoot string, s Snapshot) error {
	if err := os.MkdirAll(dataRoot, 0o700); err != nil {
		return err
	}
	b, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	tmp := Path(dataRoot) + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, Path(dataRoot))
}
