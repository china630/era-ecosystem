package unmatched

import (
	"errors"
	"strings"
	"unicode/utf8"
)

func ValidateClose(reason, comment string) error {
	reason = strings.TrimSpace(strings.ToLower(reason))
	switch reason {
	case CloseQC, CloseRepeat, CloseWrongSample, CloseOther:
	default:
		return errors.New("invalid close reason")
	}
	if reason == CloseOther {
		c := strings.TrimSpace(comment)
		if c == "" {
			return errors.New("comment required for other")
		}
		if utf8.RuneCountInString(c) > 500 {
			return errors.New("comment too long")
		}
	}
	return nil
}
