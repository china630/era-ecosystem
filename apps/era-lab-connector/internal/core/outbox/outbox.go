package outbox

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/rand"
	"sort"
	"strings"
	"time"
)

func IdempotencyKey(connectorID, deviceID string, raw []byte, index int) string {
	h := sha256.New()
	h.Write([]byte(connectorID))
	h.Write([]byte{0})
	h.Write([]byte(deviceID))
	h.Write([]byte{0})
	h.Write(raw)
	h.Write([]byte{0})
	h.Write([]byte(fmt.Sprintf("%d", index)))
	return hex.EncodeToString(h.Sum(nil))
}

type Backoff struct {
	Base   time.Duration
	Max    time.Duration
	Factor float64
}

func DefaultBackoff() Backoff {
	return Backoff{Base: 5 * time.Second, Max: 10 * time.Minute, Factor: 2}
}

func (b Backoff) Next(attempt int) time.Duration {
	if attempt < 1 {
		attempt = 1
	}
	d := float64(b.Base)
	for i := 1; i < attempt; i++ {
		d *= b.Factor
		if time.Duration(d) >= b.Max {
			return capJitter(b.Max, b.Max)
		}
	}
	return capJitter(time.Duration(d), b.Max)
}

func capJitter(d, max time.Duration) time.Duration {
	out := jitter(d)
	if max > 0 && out > max {
		return max
	}
	return out
}

func jitter(d time.Duration) time.Duration {
	delta := float64(d) * 0.2
	shift := (rand.Float64()*2 - 1) * delta
	return d + time.Duration(shift)
}

type Status string

const (
	Pending         Status = "PENDING"
	Sending         Status = "SENDING"
	Delivered       Status = "DELIVERED"
	Held            Status = "HELD"
	FailedPermanent Status = "FAILED_PERMANENT"
)

// ResultIdempotencyKey for auto/manual result send (64 hex chars).
func ResultIdempotencyKey(connectorID, deviceID, rawSHA, labOrderID, sortedCodeValues string) string {
	h := sha256.New()
	h.Write([]byte(connectorID))
	h.Write([]byte{0})
	h.Write([]byte(deviceID))
	h.Write([]byte{0})
	h.Write([]byte(rawSHA))
	h.Write([]byte{0})
	h.Write([]byte(labOrderID))
	h.Write([]byte{0})
	h.Write([]byte(sortedCodeValues))
	return hex.EncodeToString(h.Sum(nil))
}

func ManualIdempotencyKey(labOrderID, userID, sortedCodeValues string) string {
	h := sha256.New()
	h.Write([]byte(labOrderID))
	h.Write([]byte{0})
	h.Write([]byte(userID))
	h.Write([]byte{0})
	h.Write([]byte(sortedCodeValues))
	return hex.EncodeToString(h.Sum(nil))
}

// SortedCodeValues builds "code=value" pairs sorted for idempotency.
func SortedCodeValues(lines []map[string]any) string {
	parts := make([]string, 0, len(lines))
	for _, ln := range lines {
		code, _ := ln["code"].(string)
		if code == "" {
			code, _ = ln["analyteCode"].(string)
		}
		val := fmt.Sprint(ln["value"])
		parts = append(parts, code+"="+val)
	}
	sort.Strings(parts)
	return strings.Join(parts, "|")
}
