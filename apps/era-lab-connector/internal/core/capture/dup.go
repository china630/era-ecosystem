package capture

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
	"sync"
	"time"

	"era/lab-connector/internal/core/driver/mythicc2"
	"era/lab-connector/internal/core/parser"
)

type dupIndex struct {
	mu    sync.Mutex
	byKey map[string]dupEntry
}

type dupEntry struct {
	ID string
	At time.Time
}

func newDupIndex(metas []PacketMeta) *dupIndex {
	d := &dupIndex{byKey: map[string]dupEntry{}}
	cutoff := time.Now().UTC().Add(-24 * time.Hour)
	for _, m := range metas {
		if m.DupKey == "" || m.ID == "" {
			continue
		}
		at, err := time.Parse(time.RFC3339Nano, m.ReceivedAt)
		if err != nil {
			continue
		}
		if at.Before(cutoff) {
			continue
		}
		if _, ok := d.byKey[m.DupKey]; !ok {
			d.byKey[m.DupKey] = dupEntry{ID: m.ID, At: at}
		}
	}
	return d
}

func (d *dupIndex) Check(key, id string, at time.Time) (dup bool, of string) {
	d.mu.Lock()
	defer d.mu.Unlock()
	cutoff := time.Now().UTC().Add(-24 * time.Hour)
	for k, e := range d.byKey {
		if e.At.Before(cutoff) {
			delete(d.byKey, k)
		}
	}
	if e, ok := d.byKey[key]; ok {
		return true, e.ID
	}
	d.byKey[key] = dupEntry{ID: id, At: at}
	return false, ""
}

func DupKey(device string, payload []byte) string {
	sum := sha256.Sum256(payload)
	hexSum := hex.EncodeToString(sum[:])
	dev := strings.ToLower(device)
	if msg, err := parser.ParseHL7(normalizeHL7(payload)); err == nil && msg.ControlID() != "" {
		return fmt.Sprintf("%s|%s|%s", dev, msg.ControlID(), hexSum)
	}
	if fr, err := mythicc2.ParseFrame(payload); err == nil && fr != nil && (fr.SEQ != "" || fr.SID != "") {
		return fmt.Sprintf("%s|%s|%s|%s|%s", dev, fr.SEQ, fr.Date, fr.Time, hexSum)
	}
	return fmt.Sprintf("%s|%s", dev, hexSum)
}
