package pipeline

import (
	"context"

	"era/lab-connector/internal/core/ack"
	"era/lab-connector/internal/core/parser"
	"era/lab-connector/internal/core/profile"
	"era/lab-connector/internal/core/store"
)

type Inbound struct {
	Store   *store.DB
	Profile *profile.Profile
	Device  string
	ACK     *ack.Builder
}

// Handle persists raw bytes then returns HL7 ACK when applicable.
func (i *Inbound) Handle(ctx context.Context, remote string, raw []byte) (string, error) {
	id := store.NewID("in")
	if err := i.Store.InsertInbound(ctx, id, i.Device, remote, "mllp", raw); err != nil {
		return "", err
	}
	msg, err := parser.ParseHL7(string(raw))
	if err != nil {
		return "", err
	}
	if i.Profile != nil {
		obxN := len(msg.SegmentsOf("OBX"))
		rs := i.Profile.ExtractAll(obxN, func(n int, sel string) string {
			if sel == "" {
				return ""
			}
			return msg.GetN("OBX", n, sel)
		}, msg.Get)
		if rs.Kind == "qc" {
			// QC should not become patient pipeline; still ACK device.
		}
		_ = rs
	}
	if i.ACK == nil {
		i.ACK = ack.NewHL7ACK()
	}
	ackBody, err := i.ACK.ACKR01(msg, "AA")
	if err != nil {
		return "", err
	}
	return ackBody, nil
}
