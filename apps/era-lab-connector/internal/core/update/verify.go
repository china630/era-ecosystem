package update

import (
	"crypto/ed25519"
	"crypto/sha256"
	"crypto/x509"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"os"
)

//go:embed dev_public.pem
var embeddedPublicPEM []byte

func PublicKeyPEM() []byte { return embeddedPublicPEM }

func FileSHA256(path string) (string, int64, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", 0, err
	}
	defer f.Close()
	h := sha256.New()
	n, err := io.Copy(h, f)
	if err != nil {
		return "", 0, err
	}
	return hex.EncodeToString(h.Sum(nil)), n, nil
}

func parsePublicKey(pemBytes []byte) (ed25519.PublicKey, error) {
	block, _ := pem.Decode(pemBytes)
	if block == nil {
		return nil, errors.New("invalid public pem")
	}
	pub, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		return nil, err
	}
	k, ok := pub.(ed25519.PublicKey)
	if !ok {
		return nil, errors.New("not ed25519 public key")
	}
	return k, nil
}

// VerifyFile checks size, sha256 and ed25519 signature over "sha256|version".
func VerifyFile(path string, expectSHA string, expectSize int64, version, signatureB64 string) error {
	sum, size, err := FileSHA256(path)
	if err != nil {
		return err
	}
	if expectSize > 0 && size != expectSize {
		return fmt.Errorf("size mismatch: got %d want %d", size, expectSize)
	}
	if !equalFoldHex(sum, expectSHA) {
		return fmt.Errorf("sha256 mismatch")
	}
	sig, err := base64.StdEncoding.DecodeString(signatureB64)
	if err != nil {
		return fmt.Errorf("bad signature encoding: %w", err)
	}
	pub, err := parsePublicKey(embeddedPublicPEM)
	if err != nil {
		return err
	}
	msg := []byte(fmt.Sprintf("%s|%s", toLowerHex(sum), version))
	if !ed25519.Verify(pub, msg, sig) {
		return errors.New("ed25519 signature invalid")
	}
	return nil
}

func equalFoldHex(a, b string) bool {
	return toLowerHex(a) == toLowerHex(b)
}

func toLowerHex(s string) string {
	out := make([]byte, len(s))
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c >= 'A' && c <= 'F' {
			c += 'a' - 'A'
		}
		out[i] = c
	}
	return string(out)
}
