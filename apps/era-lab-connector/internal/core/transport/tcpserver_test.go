package transport_test

import (
	"context"
	"net"
	"strconv"
	"testing"
	"time"

	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/transport"
)

func TestTCPServerACK(t *testing.T) {
	addr := "127.0.0.1:0"
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		t.Fatal(err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	ln.Close()

	srv := transport.NewTCPServer(net.JoinHostPort("127.0.0.1", strconv.Itoa(port)), []string{"127.0.0.1"}, func(ctx context.Context, remote string, payload []byte) ([]byte, error) {
		return []byte("MSH|x\rMSA|AA|1"), nil
	})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go func() { _ = srv.ListenAndServe(ctx) }()
	time.Sleep(100 * time.Millisecond)

	conn, err := net.Dial("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	_, err = conn.Write(framer.Wrap([]byte("MSH|test\r")))
	if err != nil {
		t.Fatal(err)
	}
	buf := make([]byte, 4096)
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	n, err := conn.Read(buf)
	if err != nil {
		t.Fatal(err)
	}
	m := framer.NewMLLP()
	frames, _ := m.Feed(buf[:n])
	if len(frames) == 0 {
		t.Fatal("no ack frame")
	}
}
