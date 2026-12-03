package print

import (
	"context"
	"encoding/base64"
	"errors"
	"os"
	"path/filepath"
	"sync"
)

type Status string

const (
	StatusPrinted Status = "PRINTED"
	StatusFailed  Status = "FAILED"
)

type Job struct {
	ID            string
	Barcode       string
	ContainerType string
	PayloadBase64 string
	Copies        int
}

type AckRequest struct {
	Status Status
	Error  string
}

type Spooler interface {
	RawPrint(ctx context.Context, payload []byte, copies int) error
}

type FileSpooler struct {
	dir string
	mu  sync.Mutex
}

func NewFileSpooler(dir string) (*FileSpooler, error) {
	if dir == "" {
		return nil, errors.New("dir required")
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	return &FileSpooler{dir: dir}, nil
}

func (f *FileSpooler) RawPrint(ctx context.Context, payload []byte, copies int) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	default:
	}
	if copies < 1 {
		copies = 1
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	name := filepath.Join(f.dir, "label.tspl")
	return os.WriteFile(name, payload, 0o600)
}

type Poller struct {
	Spooler Spooler
	AckFn   func(ctx context.Context, jobID string, ack AckRequest) error
}

func (p *Poller) Handle(ctx context.Context, job Job) error {
	raw, err := base64.StdEncoding.DecodeString(job.PayloadBase64)
	if err != nil {
		if ackErr := p.ack(ctx, job.ID, StatusFailed, err.Error()); ackErr != nil {
			return ackErr
		}
		return err
	}
	if err := p.Spooler.RawPrint(ctx, raw, job.Copies); err != nil {
		_ = p.ack(ctx, job.ID, StatusFailed, err.Error())
		return err
	}
	return p.ack(ctx, job.ID, StatusPrinted, "")
}

func (p *Poller) ack(ctx context.Context, id string, st Status, msg string) error {
	if p.AckFn == nil {
		return nil
	}
	return p.AckFn(ctx, id, AckRequest{Status: st, Error: msg})
}
