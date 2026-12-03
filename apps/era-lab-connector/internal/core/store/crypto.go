package store

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"errors"
	"io"
)

var ErrCiphertextTooShort = errors.New("ciphertext too short")

// KeyProtector abstracts DPAPI on Windows; tests use plaintext key file.
type KeyProtector interface {
	Protect(key []byte) ([]byte, error)
	Unprotect(blob []byte) ([]byte, error)
}

type NoProtector struct{}

func (NoProtector) Protect(key []byte) ([]byte, error)    { return append([]byte(nil), key...), nil }
func (NoProtector) Unprotect(blob []byte) ([]byte, error) { return append([]byte(nil), blob...), nil }

type Cipher struct {
	gcm cipher.AEAD
}

func NewCipher(key []byte) (*Cipher, error) {
	if len(key) != 32 {
		return nil, errors.New("key must be 32 bytes")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	return &Cipher{gcm: gcm}, nil
}

func (c *Cipher) Encrypt(plain []byte) ([]byte, error) {
	nonce := make([]byte, c.gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return nil, err
	}
	return c.gcm.Seal(nonce, nonce, plain, nil), nil
}

func (c *Cipher) Decrypt(blob []byte) ([]byte, error) {
	if c == nil || c.gcm == nil {
		return nil, errors.New("cipher: missing key")
	}
	if len(blob) < c.gcm.NonceSize() {
		return nil, ErrCiphertextTooShort
	}
	nonce := blob[:c.gcm.NonceSize()]
	return c.gcm.Open(nil, nonce, blob[c.gcm.NonceSize():], nil)
}
