package patientid

import (
	"fmt"
	"regexp"
	"strings"
)

type Status string

const (
	OK      Status = "ok"
	Absent  Status = "absent"
	Invalid Status = "invalid"
)

type Rule struct {
	Digits       int
	AcceptPrefix bool
}

func DefaultRule() Rule { return Rule{Digits: 6, AcceptPrefix: true} }

// Normalize implements default rule (6 digits, optional P/P-).
func Normalize(raw string) (canon string, st Status) {
	return NormalizeWith(DefaultRule(), raw)
}

func NormalizeWith(rule Rule, raw string) (canon string, st Status) {
	if rule.Digits < 4 {
		rule.Digits = 6
	}
	s := strings.TrimSpace(raw)
	s = strings.TrimRight(s, "\x00")
	s = strings.TrimSpace(s)
	if s == "" {
		return "", Absent
	}
	if rule.AcceptPrefix {
		upper := strings.ToUpper(s)
		if strings.HasPrefix(upper, "P-") {
			s = s[2:]
		} else if len(s) > 1 && (s[0] == 'P' || s[0] == 'p') && s[1] >= '0' && s[1] <= '9' {
			s = s[1:]
		}
		s = strings.TrimSpace(s)
	}
	re := regexp.MustCompile(fmt.Sprintf(`^[0-9]{%d}$`, rule.Digits))
	if !re.MatchString(s) {
		return "", Invalid
	}
	return s, OK
}

// DisplayP formats canon as ERA-style P-002683.
func DisplayP(canon string) string {
	if canon == "" {
		return ""
	}
	return "P-" + canon
}
