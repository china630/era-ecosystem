package unmatched

import "time"

const (
	StatusOpen     = "OPEN"
	StatusClosed   = "CLOSED"
	StatusArchived = "ARCHIVED"
)

const (
	CloseQC          = "qc"
	CloseRepeat      = "repeat"
	CloseWrongSample = "wrong_sample"
	CloseOther       = "other"
)

type Item struct {
	ID           string
	PacketID     string
	OutboxID     string
	Device       string
	RemoteIP     string
	ReceivedAt   time.Time
	PidRaw       string
	PidCurrent   string
	Reason       string
	Status       string
	CloseReason  string
	CloseComment string
	ClosedBy     string
	ClosedAt     *time.Time
	AutoArchived bool
	ArchivedAt   *time.Time
	LastActionAt time.Time
	DeliveredERA bool
}

type Event struct {
	ID      int64
	ItemID  string
	At      time.Time
	ByUser  string
	Kind    string
	OldVal  string
	NewVal  string
	Comment string
}

type UpsertInput struct {
	ID         string
	PacketID   string
	OutboxID   string
	Device     string
	RemoteIP   string
	ReceivedAt time.Time
	PidRaw     string
	PidCurrent string
	Reason     string
}

type ArchiveFilter struct {
	Query    string
	AutoOnly bool
	Limit    int
}

type Summary struct {
	Open            int    `json:"open"`
	OpenHighlighted int    `json:"openHighlighted"`
	OldestOpenAt    string `json:"oldestOpenAt,omitempty"`
}
