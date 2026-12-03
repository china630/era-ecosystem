package transport_test

import (
	"context"
	"net"
	"sync"
	"testing"
	"time"

	"era/lab-connector/internal/core/transport"
)

func TestUDPServerReceivesDatagram(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var got string
	var wg sync.WaitGroup
	wg.Add(1)
	srv := transport.NewUDPServer("127.0.0.1:19035", []string{"127.0.0.1"}, func(_ context.Context, remote string, payload []byte) error {
		got = string(payload)
		wg.Done()
		return nil
	})
	go func() { _ = srv.ListenAndServe(ctx) }()
	time.Sleep(50 * time.Millisecond)

	conn, err := net.Dial("udp", "127.0.0.1:19035")
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	msg := []byte("FF&1&<0.5&0.93&2012-07-30 13:59:33& Whole Range CRP&EE")
	if _, err := conn.Write(msg); err != nil {
		t.Fatal(err)
	}
	done := make(chan struct{})
	go func() { wg.Wait(); close(done) }()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("timeout waiting for datagram")
	}
	if got != string(msg) {
		t.Fatalf("got %q", got)
	}
	cancel()
	_ = srv.Close()
}
