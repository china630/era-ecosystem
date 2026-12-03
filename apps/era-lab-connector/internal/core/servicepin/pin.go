package servicepin

import (
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode"

	"golang.org/x/crypto/bcrypt"
)

const (
	PrefixBcrypt = "bcrypt:"
	PrefixPlain  = "plain:"
	Cost         = 10
	MaxFails     = 5
	LockSeconds  = 60
)

var (
	ErrInvalidPIN  = errors.New("invalid_pin")
	ErrPINMismatch = errors.New("pin_mismatch")
	ErrLocked      = errors.New("pin_locked")
	ErrWrongPIN    = errors.New("wrong_pin")
	ErrPINRequired = errors.New("pin_required")
	ErrNoPINSet    = errors.New("no_pin_set")
)

// ValidateDigits checks 4–8 ASCII digits.
func ValidateDigits(pin string) error {
	if len(pin) < 4 || len(pin) > 8 {
		return ErrInvalidPIN
	}
	for _, r := range pin {
		if r < '0' || r > '9' {
			return ErrInvalidPIN
		}
	}
	return nil
}

// Hash returns "bcrypt:$2a$..." — never log the pin.
func Hash(pin string) (string, error) {
	if err := ValidateDigits(pin); err != nil {
		return "", err
	}
	b, err := bcrypt.GenerateFromPassword([]byte(pin), Cost)
	if err != nil {
		return "", err
	}
	return PrefixBcrypt + string(b), nil
}

// IsBcrypt reports a stored bcrypt value.
func IsBcrypt(stored string) bool {
	return strings.HasPrefix(stored, PrefixBcrypt)
}

// IsPlain reports legacy plaintext storage.
func IsPlain(stored string) bool {
	return strings.HasPrefix(stored, PrefixPlain)
}

// MigratePlainIfNeeded returns (newValue, migrated, error).
// If stored is "plain:NNNN", hashes it; if already bcrypt, returns as-is;
// empty stays empty.
func MigratePlainIfNeeded(stored string) (string, bool, error) {
	stored = strings.TrimSpace(stored)
	if stored == "" {
		return "", false, nil
	}
	if IsBcrypt(stored) {
		return stored, false, nil
	}
	if IsPlain(stored) {
		plain := strings.TrimPrefix(stored, PrefixPlain)
		h, err := Hash(plain)
		if err != nil {
			return "", false, err
		}
		return h, true, nil
	}
	// Unknown format: treat as raw bcrypt hash without prefix (unlikely) or refuse
	if strings.HasPrefix(stored, "$2a$") || strings.HasPrefix(stored, "$2b$") {
		return PrefixBcrypt + stored, true, nil
	}
	return "", false, fmt.Errorf("unsupported pin storage format")
}

// Verify compares pin against stored bcrypt value (with or without prefix).
func Verify(stored, pin string) error {
	if stored == "" {
		return ErrNoPINSet
	}
	hash := strings.TrimPrefix(stored, PrefixBcrypt)
	if IsPlain(stored) {
		return ErrWrongPIN // must migrate first
	}
	if err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(pin)); err != nil {
		return ErrWrongPIN
	}
	return nil
}

// Guard tracks failed attempts and lockout. Never stores the PIN.
type Guard struct {
	mu          sync.Mutex
	fails       int
	lockedUntil time.Time
}

func NewGuard() *Guard { return &Guard{} }

func (g *Guard) Locked() (bool, time.Duration) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if time.Now().Before(g.lockedUntil) {
		return true, time.Until(g.lockedUntil)
	}
	return false, 0
}

// Check attempts verification; on failure increments lockout counter.
func (g *Guard) Check(stored, pin string) error {
	g.mu.Lock()
	defer g.mu.Unlock()
	if time.Now().Before(g.lockedUntil) {
		return ErrLocked
	}
	if err := Verify(stored, pin); err != nil {
		g.fails++
		if g.fails >= MaxFails {
			g.lockedUntil = time.Now().Add(LockSeconds * time.Second)
			g.fails = 0
			return ErrLocked
		}
		return err
	}
	g.fails = 0
	g.lockedUntil = time.Time{}
	return nil
}

func (g *Guard) Reset() {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.fails = 0
	g.lockedUntil = time.Time{}
}

// HasDigitOnly is a helper for UI hints.
func HasDigitOnly(s string) bool {
	if s == "" {
		return false
	}
	for _, r := range s {
		if !unicode.IsDigit(r) {
			return false
		}
	}
	return true
}
