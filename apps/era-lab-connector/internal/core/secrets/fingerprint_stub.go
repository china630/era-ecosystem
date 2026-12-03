//go:build !windows

package secrets

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
)

func MachineFingerprint() (string, error) {
	host, _ := os.Hostname()
	sum := sha256.Sum256([]byte("stub-guid|" + host))
	return hex.EncodeToString(sum[:]), nil
}
