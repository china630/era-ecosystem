package capture

import (
	"strings"
	"unicode/utf8"
)

type Encoding string

const (
	EncLatin1 Encoding = "latin1"
	EncUTF8   Encoding = "utf-8"
)

func DecodeText(raw []byte, enc Encoding) string {
	switch enc {
	case EncLatin1:
		runes := make([]rune, len(raw))
		for i, b := range raw {
			runes[i] = rune(b)
		}
		return string(runes)
	default:
		if utf8.Valid(raw) {
			return string(raw)
		}
		var b strings.Builder
		for len(raw) > 0 {
			r, size := utf8.DecodeRune(raw)
			if r == utf8.RuneError && size == 1 {
				b.WriteRune('\uFFFD')
				raw = raw[1:]
				continue
			}
			b.WriteRune(r)
			raw = raw[size:]
		}
		return b.String()
	}
}
