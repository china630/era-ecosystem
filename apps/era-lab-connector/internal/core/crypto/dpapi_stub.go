//go:build !windows

package crypto

import (
	"os"
	"path/filepath"
)

// Non-Windows: store key plaintext for unit tests only.
func ProtectCurrentUser(data []byte) ([]byte, error)   { return append([]byte{}, data...), nil }
func UnprotectCurrentUser(blob []byte) ([]byte, error) { return append([]byte{}, blob...), nil }

func LoadOrCreateKey(keyPath string) ([]byte, error) {
	if err := os.MkdirAll(filepath.Dir(keyPath), 0o700); err != nil {
		return nil, err
	}
	if b, err := os.ReadFile(keyPath); err == nil && len(b) == 32 {
		return b, nil
	}
	key, err := RandomKey()
	if err != nil {
		return nil, err
	}
	if err := os.WriteFile(keyPath, key, 0o600); err != nil {
		return nil, err
	}
	return key, nil
}
