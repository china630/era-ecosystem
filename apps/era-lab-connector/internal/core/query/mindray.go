package query

import (
	"fmt"
	"strings"

	"era/lab-connector/internal/core/ack"
	"era/lab-connector/internal/core/match"
	"era/lab-connector/internal/core/parser"
)

type HostQuery struct {
	Enabled      bool
	BarcodeField string
}

type Responder struct {
	Host HostQuery
	ACK  *ack.Builder
	Find func(barcode string) ([]string, bool) // test ids
}

func (r *Responder) Handle(raw string) (string, error) {
	if !r.Host.Enabled {
		return "", nil
	}
	msg, err := parser.ParseHL7(raw)
	if err != nil {
		return "", err
	}
	if !strings.Contains(msg.MessageType(), "QRY") {
		return "", nil
	}
	field := r.Host.BarcodeField
	if field == "" {
		field = "QRD-8"
	}
	barcode := msg.Get(field)
	if barcode == "" {
		return r.ACK.QCKQ02(msg, "NF"), nil
	}
	if !match.ValidBarcode(barcode) {
		return r.ACK.QCKQ02(msg, "NF"), nil
	}
	tests, ok := r.Find(barcode)
	if !ok || len(tests) == 0 {
		return r.ACK.QCKQ02(msg, "NF"), nil
	}
	ctrl := msg.ControlID()
	ts := msg.Get("QRD-1")
	if ts == "" {
		ts = "1"
	}
	// Minimal DSR^Q03 without PHI
	dsp := []string{
		fmt.Sprintf("MSH|^~\\&|ERA|CONN|DEV|LAB||DSR^Q03|%s|P|2.3.1", ctrl),
		fmt.Sprintf("MSA|AA|%s", ctrl),
		fmt.Sprintf("QRD|%s|R|D|%s|||RD|", ts, barcode),
		fmt.Sprintf("QRF|||||||%s", barcode),
	}
	for i, testID := range tests {
		dsp = append(dsp, fmt.Sprintf("DSP|%d||%s", i+1, testID))
	}
	dsp = append(dsp, "DSC||")
	return strings.Join(dsp, "\r"), nil
}
