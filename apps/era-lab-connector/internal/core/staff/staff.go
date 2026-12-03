package staff

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"time"

	"crypto/sha256"
	"golang.org/x/crypto/pbkdf2"
)

var ErrInvalidPIN = errors.New("invalid pin")

type CachedUser struct {
	ID              string
	LoginHash       string
	PINPBKDF2       string
	UpdatedAt       time.Time
	VerifiedOffline bool
}

type Cache interface {
	Get(loginHash string) (CachedUser, bool)
}

type Verifier struct {
	Cache  Cache
	Online func(login, pin string) (bool, error)
}

func HashLogin(login string) string {
	h := sha256.Sum256([]byte(login))
	return base64.RawStdEncoding.EncodeToString(h[:])
}

func HashPIN(pin string, salt []byte) string {
	if len(salt) == 0 {
		salt = make([]byte, 16)
		_, _ = rand.Read(salt)
	}
	dk := pbkdf2.Key([]byte(pin), salt, 100_000, 32, sha256.New)
	return fmt.Sprintf("%s:%s", base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(dk))
}

func VerifyPBKDF2(stored, pin string) bool {
	parts := split2(stored, ":")
	if len(parts) != 2 {
		return false
	}
	salt, _ := base64.RawStdEncoding.DecodeString(parts[0])
	want, _ := base64.RawStdEncoding.DecodeString(parts[1])
	dk := pbkdf2.Key([]byte(pin), salt, 100_000, len(want), sha256.New)
	return subtle.ConstantTimeCompare(dk, want) == 1
}

func split2(s, sep string) []string {
	i := -1
	for idx := 0; idx+len(sep) <= len(s); idx++ {
		if s[idx:idx+len(sep)] == sep {
			i = idx
			break
		}
	}
	if i < 0 {
		return []string{s}
	}
	return []string{s[:i], s[i+1:]}
}

func (v *Verifier) Verify(login, pin string) (CachedUser, error) {
	lh := HashLogin(login)
	if v.Online != nil {
		ok, err := v.Online(login, pin)
		if err == nil && ok {
			return CachedUser{LoginHash: lh, VerifiedOffline: false}, nil
		}
	}
	if v.Cache == nil {
		return CachedUser{}, ErrInvalidPIN
	}
	u, ok := v.Cache.Get(lh)
	if !ok || !VerifyPBKDF2(u.PINPBKDF2, pin) {
		return CachedUser{}, ErrInvalidPIN
	}
	u.VerifiedOffline = true
	return u, nil
}
