//go:build windows

package secrets

import (
	"crypto/sha256"
	"encoding/hex"
	"os"

	"golang.org/x/sys/windows/registry"
)

// MachineFingerprint returns 64-char hex of sha256(MachineGuid + hostname).
func MachineFingerprint() (string, error) {
	k, err := registry.OpenKey(registry.LOCAL_MACHINE, `SOFTWARE\Microsoft\Cryptography`, registry.QUERY_VALUE|registry.WOW64_64KEY)
	if err != nil {
		return "", err
	}
	defer k.Close()
	guid, _, err := k.GetStringValue("MachineGuid")
	if err != nil {
		return "", err
	}
	host, _ := os.Hostname()
	sum := sha256.Sum256([]byte(guid + "|" + host))
	return hex.EncodeToString(sum[:]), nil
}
