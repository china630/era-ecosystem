package logx

import (
	"context"
	"log/slog"
	"regexp"
)

var (
	reDigits10 = regexp.MustCompile(`\b\d{10}\b`)
	reOBXLine  = regexp.MustCompile(`OBX\|[^\r\n]+`)
	rePID      = regexp.MustCompile(`PID\|[^\r\n]+`)
)

func MaskPII(s string) string {
	s = rePID.ReplaceAllString(s, "PID|***")
	s = reOBXLine.ReplaceAllString(s, "OBX|**masked**")
	s = reDigits10.ReplaceAllStringFunc(s, func(m string) string {
		if m == "0000000000" {
			return m
		}
		return m[:4] + "****" + m[len(m)-2:]
	})
	return s
}

type Handler struct {
	Next slog.Handler
}

func (h Handler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.Next.Enabled(ctx, level)
}

func (h Handler) Handle(ctx context.Context, rec slog.Record) error {
	rec = rec.Clone()
	fields := make([]slog.Attr, 0, rec.NumAttrs())
	rec.Attrs(func(a slog.Attr) bool {
		if a.Value.Kind() == slog.KindString {
			a.Value = slog.StringValue(MaskPII(a.Value.String()))
		}
		fields = append(fields, a)
		return true
	})
	rec = slog.NewRecord(rec.Time, rec.Level, MaskPII(rec.Message), rec.PC)
	for _, a := range fields {
		rec.AddAttrs(a)
	}
	return h.Next.Handle(ctx, rec)
}

func (h Handler) WithAttrs(attrs []slog.Attr) slog.Handler {
	return Handler{Next: h.Next.WithAttrs(attrs)}
}

func (h Handler) WithGroup(name string) slog.Handler {
	return Handler{Next: h.Next.WithGroup(name)}
}
