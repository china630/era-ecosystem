import fs from "fs";
import path from "path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const write = (rel, content) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content.replace(/\r?\n/g, "\n"), "utf8");
  console.log("wrote", rel);
};

write(
  "internal/core/paths/paths.go",
  `package paths

import (
	"os"
	"path/filepath"
)

// Layout holds on-disk directories for the connector.
type Layout struct {
	Root    string
	Data    string
	Logs    string
	Raw     string
	Backup  string
	Keys    string
	DBPath  string
	KeyPath string
}

// Resolve returns portable layout when portable.flag exists beside the executable,
// otherwise %LocalAppData%\\EraLabConnector.
func Resolve(exeDir string) (Layout, error) {
	portable := false
	if exeDir != "" {
		if _, err := os.Stat(filepath.Join(exeDir, "portable.flag")); err == nil {
			portable = true
		}
	}
	var root string
	if portable {
		root = filepath.Join(exeDir, "data")
	} else {
		base, err := os.UserCacheDir()
		if err != nil {
			return Layout{}, err
		}
		root = filepath.Join(base, "EraLabConnector")
	}
	l := Layout{
		Root:    root,
		Data:    filepath.Join(root, "data"),
		Logs:    filepath.Join(root, "logs"),
		Raw:     filepath.Join(root, "raw"),
		Backup:  filepath.Join(root, "backup"),
		Keys:    filepath.Join(root, "keys"),
		DBPath:  filepath.Join(root, "data", "connector.db"),
		KeyPath: filepath.Join(root, "keys", "db.key.dpapi"),
	}
	for _, d := range []string{l.Data, l.Logs, l.Raw, l.Backup, l.Keys} {
		if err := os.MkdirAll(d, 0o700); err != nil {
			return Layout{}, err
		}
	}
	return l, nil
}
`,
);

write(
  "internal/core/crypto/aead.go",
  `package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
)

// Seal encrypts plaintext with AES-256-GCM. Output is nonce||ciphertext||tag.
func Seal(key []byte, plaintext []byte) ([]byte, error) {
	if len(key) != 32 {
		return nil, errors.New("aes-gcm key must be 32 bytes")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	return gcm.Seal(nonce, nonce, plaintext, nil), nil
}

// Open decrypts Seal output.
func Open(key []byte, sealed []byte) ([]byte, error) {
	if len(key) != 32 {
		return nil, errors.New("aes-gcm key must be 32 bytes")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	n := gcm.NonceSize()
	if len(sealed) < n {
		return nil, fmt.Errorf("ciphertext too short")
	}
	return gcm.Open(nil, sealed[:n], sealed[n:], nil)
}

// RandomKey returns 32 cryptographically random bytes.
func RandomKey() ([]byte, error) {
	b := make([]byte, 32)
	_, err := io.ReadFull(rand.Reader, b)
	return b, err
}
`,
);

write(
  "internal/core/crypto/aead_test.go",
  `package crypto

import "testing"

func TestSealOpen(t *testing.T) {
	key, err := RandomKey()
	if err != nil {
		t.Fatal(err)
	}
	pt := []byte("sensitive-result-value")
	sealed, err := Seal(key, pt)
	if err != nil {
		t.Fatal(err)
	}
	out, err := Open(key, sealed)
	if err != nil {
		t.Fatal(err)
	}
	if string(out) != string(pt) {
		t.Fatalf("got %q", out)
	}
	bad := append([]byte{}, sealed...)
	bad[len(bad)-1] ^= 0xff
	if _, err := Open(key, bad); err == nil {
		t.Fatal("expected auth failure")
	}
	other, _ := RandomKey()
	if _, err := Open(other, sealed); err == nil {
		t.Fatal("expected wrong-key failure")
	}
}
`,
);

write(
  "internal/core/crypto/dpapi_windows.go",
  `//go:build windows

package crypto

import (
	"fmt"
	"os"
	"path/filepath"

	"golang.org/x/sys/windows"
)

// ProtectCurrentUser wraps data with DPAPI CurrentUser scope.
func ProtectCurrentUser(data []byte) ([]byte, error) {
	out, err := windows.CryptProtectData(data, "EraLabConnector", nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN)
	if err != nil {
		return nil, fmt.Errorf("CryptProtectData: %w", err)
	}
	return out, nil
}

// UnprotectCurrentUser unwraps DPAPI CurrentUser blob.
func UnprotectCurrentUser(blob []byte) ([]byte, error) {
	out, _, err := windows.CryptUnprotectData(blob, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN)
	if err != nil {
		return nil, fmt.Errorf("CryptUnprotectData: %w", err)
	}
	return out, nil
}

// LoadOrCreateKey loads AES key from DPAPI file or creates one.
func LoadOrCreateKey(keyPath string) ([]byte, error) {
	if err := os.MkdirAll(filepath.Dir(keyPath), 0o700); err != nil {
		return nil, err
	}
	if b, err := os.ReadFile(keyPath); err == nil && len(b) > 0 {
		return UnprotectCurrentUser(b)
	}
	key, err := RandomKey()
	if err != nil {
		return nil, err
	}
	blob, err := ProtectCurrentUser(key)
	if err != nil {
		return nil, err
	}
	if err := os.WriteFile(keyPath, blob, 0o600); err != nil {
		return nil, err
	}
	return key, nil
}
`,
);

write(
  "internal/core/crypto/dpapi_stub.go",
  `//go:build !windows

package crypto

import (
	"os"
	"path/filepath"
)

// Non-Windows: store key plaintext for unit tests only.
func ProtectCurrentUser(data []byte) ([]byte, error) { return append([]byte{}, data...), nil }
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
`,
);

write(
  "internal/core/barcode/luhn.go",
  `package barcode

import (
	"fmt"
	"strconv"
	"strings"
)

// LuhnCheckDigit returns the Luhn check digit for a numeric payload (no check digit yet).
func LuhnCheckDigit(payload string) (int, error) {
	if payload == "" || strings.IndexFunc(payload, func(r rune) bool { return r < '0' || r > '9' }) >= 0 {
		return 0, fmt.Errorf("payload must be digits")
	}
	sum := 0
	alt := true
	for i := len(payload) - 1; i >= 0; i-- {
		n := int(payload[i] - '0')
		if alt {
			n *= 2
			if n > 9 {
				n -= 9
			}
		}
		sum += n
		alt = !alt
	}
	return (10 - (sum % 10)) % 10, nil
}

// Format10 builds a 10-digit barcode from a counter (1..999999999): 9 zero-padded digits + Luhn.
func Format10(counter int64) (string, error) {
	if counter < 1 || counter > 999999999 {
		return "", fmt.Errorf("counter out of range")
	}
	payload := fmt.Sprintf("%09d", counter)
	d, err := LuhnCheckDigit(payload)
	if err != nil {
		return "", err
	}
	return payload + strconv.Itoa(d), nil
}

// Valid10 checks length, digits, and Luhn.
func Valid10(code string) bool {
	if len(code) != 10 {
		return false
	}
	for _, c := range code {
		if c < '0' || c > '9' {
			return false
		}
	}
	d, err := LuhnCheckDigit(code[:9])
	if err != nil {
		return false
	}
	return d == int(code[9]-'0')
}
`,
);

write(
  "internal/core/barcode/luhn_test.go",
  `package barcode

import "testing"

func TestFormat10Example(t *testing.T) {
	// Spec example: 000012345 -> 0000123455
	got, err := Format10(12345)
	if err != nil {
		t.Fatal(err)
	}
	if got != "0000123455" {
		t.Fatalf("got %s", got)
	}
	if !Valid10(got) {
		t.Fatal("expected valid")
	}
	if Valid10("0000123456") {
		t.Fatal("bad check digit should fail")
	}
}
`,
);

console.log("wave1 base ok", root);
