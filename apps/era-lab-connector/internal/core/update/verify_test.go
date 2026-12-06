package update_test

import (
	"crypto/ed25519"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"encoding/pem"
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/update"
)

func TestVerifyFileHappyAndTamper(t *testing.T) {
	privPEM, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "era-clinic", "src", "domain", "lis", "lis-update-dev-private.pem.example"))
	if err != nil {
		t.Skip("dev private key example missing:", err)
	}
	block, _ := pem.Decode(privPEM)
	if block == nil {
		t.Fatal("bad pem")
	}
	keyAny, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		t.Fatal(err)
	}
	priv, ok := keyAny.(ed25519.PrivateKey)
	if !ok {
		t.Fatal("not ed25519")
	}

	dir := t.TempDir()
	path := filepath.Join(dir, "x.exe")
	payload := []byte("fake-binary-v040")
	if err := os.WriteFile(path, payload, 0o600); err != nil {
		t.Fatal(err)
	}
	sum, size, err := update.FileSHA256(path)
	if err != nil {
		t.Fatal(err)
	}
	version := "0.4.5"
	msg := []byte(hex.EncodeToString(mustDecodeHex(t, sum)) + "|" + version)
	// FileSHA256 already returns hex string
	msg = []byte(sum + "|" + version)
	sig := ed25519.Sign(priv, msg)
	sigB64 := base64.StdEncoding.EncodeToString(sig)

	if err := update.VerifyFile(path, sum, size, version, sigB64); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, append(payload, 0), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := update.VerifyFile(path, sum, size, version, sigB64); err == nil {
		t.Fatal("expected tamper failure")
	}
}

func mustDecodeHex(t *testing.T, s string) []byte {
	t.Helper()
	b, err := hex.DecodeString(s)
	if err != nil {
		t.Fatal(err)
	}
	return b
}
