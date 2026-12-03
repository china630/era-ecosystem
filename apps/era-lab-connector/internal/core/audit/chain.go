package audit

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"time"
)

type Record struct {
	At       string
	Actor    string
	Action   string
	MetaJSON string
	PrevHash string
	RowHash  string
}

type Chain struct {
	last string
}

func NewChain() *Chain {
	return &Chain{last: "genesis"}
}

func (c *Chain) Next(actor, action string, meta map[string]string) Record {
	metaB, _ := json.Marshal(meta)
	h := sha256.New()
	h.Write([]byte(c.last))
	h.Write([]byte(actor))
	h.Write([]byte(action))
	h.Write(metaB)
	h.Write([]byte(time.Now().UTC().Format(time.RFC3339Nano)))
	sum := hex.EncodeToString(h.Sum(nil))
	rec := Record{
		At:       time.Now().UTC().Format(time.RFC3339Nano),
		Actor:    actor,
		Action:   action,
		MetaJSON: string(metaB),
		PrevHash: c.last,
		RowHash:  sum,
	}
	c.last = sum
	return rec
}

func (c *Chain) Last() string { return c.last }

// Restore sets the chain tip from the last persisted row (call on startup).
func (c *Chain) Restore(last string) {
	if last == "" {
		last = "genesis"
	}
	c.last = last
}
