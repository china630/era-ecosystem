package barcode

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
