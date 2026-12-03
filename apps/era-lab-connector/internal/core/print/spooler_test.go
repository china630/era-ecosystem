package print_test

import (
	"context"
	"encoding/base64"
	"os"
	"testing"

	"era/lab-connector/internal/core/print"
)

func TestFileSpooler(t *testing.T) {
	dir := t.TempDir()
	sp, err := print.NewFileSpooler(dir)
	if err != nil {
		t.Fatal(err)
	}
	payload := []byte("SIZE 50 mm,25 mm\r\nCLS\r\nPRINT 1\r\n")
	var acked print.AckRequest
	p := &print.Poller{
		Spooler: sp,
		AckFn: func(ctx context.Context, jobID string, ack print.AckRequest) error {
			acked = ack
			return nil
		},
	}
	job := print.Job{
		ID:            "j1",
		Barcode:       "0000123455",
		PayloadBase64: base64.StdEncoding.EncodeToString(payload),
		Copies:        1,
	}
	if err := p.Handle(context.Background(), job); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(dir + "/label.tspl")
	if err != nil {
		t.Fatal(err)
	}
	if string(b) != string(payload) {
		t.Fatal("payload mismatch")
	}
	if acked.Status != print.StatusPrinted {
		t.Fatal(acked)
	}
}
