package secrets

import (
	"crypto/rand"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

const installFileName = "install.id"

// LoadOrCreateInstallID returns a stable UUID persisted under the data root (survives app updates).
func LoadOrCreateInstallID(dataRoot string) (string, error) {
	if strings.TrimSpace(dataRoot) == "" {
		return "", os.ErrInvalid
	}
	path := filepath.Join(dataRoot, installFileName)
	if b, err := os.ReadFile(path); err == nil {
		id := strings.TrimSpace(string(b))
		if len(id) >= 8 {
			return id, nil
		}
	}
	if err := os.MkdirAll(dataRoot, 0o700); err != nil {
		return "", err
	}
	id, err := newRandomUUID()
	if err != nil {
		return "", err
	}
	if err := os.WriteFile(path, []byte(id+"\n"), 0o600); err != nil {
		return "", err
	}
	return id, nil
}

func newRandomUUID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x",
		b[0:4], b[4:6], b[6:8], b[8:10], b[10:16]), nil
}
