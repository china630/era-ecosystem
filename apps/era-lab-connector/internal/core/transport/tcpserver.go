package transport

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"sync"
	"time"

	"era/lab-connector/internal/core/framer"
)

type ConnHandler func(ctx context.Context, remote string, payload []byte) ([]byte, error)

type TCPServer struct {
	Addr    string
	Allow   map[string]struct{}
	Framer  *framer.MLLP
	Handler ConnHandler
	Logger  *slog.Logger
	ln      net.Listener
	wg      sync.WaitGroup
}

func NewTCPServer(addr string, allow []string, h ConnHandler) *TCPServer {
	m := map[string]struct{}{}
	for _, ip := range allow {
		m[ip] = struct{}{}
	}
	return &TCPServer{
		Addr:    addr,
		Allow:   m,
		Framer:  framer.NewMLLP(),
		Handler: h,
		Logger:  slog.Default(),
	}
}

func (s *TCPServer) ListenAndServe(ctx context.Context) error {
	ln, err := net.Listen("tcp", s.Addr)
	if err != nil {
		return err
	}
	s.ln = ln
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		<-ctx.Done()
		_ = ln.Close()
	}()
	for {
		conn, err := ln.Accept()
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		s.wg.Add(1)
		go s.serveConn(ctx, conn)
	}
}

func (s *TCPServer) serveConn(ctx context.Context, conn net.Conn) {
	defer s.wg.Done()
	defer conn.Close()
	remoteHost, _, _ := net.SplitHostPort(conn.RemoteAddr().String())
	if len(s.Allow) > 0 {
		if _, ok := s.Allow[remoteHost]; !ok {
			s.Logger.Warn("rejected remote ip", "ip", remoteHost)
			return
		}
	}
	acc := make([]byte, 0, 4096)
	tmp := make([]byte, 4096)
	deadline := time.Now().Add(30 * time.Second)
	for {
		_ = conn.SetReadDeadline(time.Now().Add(5 * time.Second))
		n, err := conn.Read(tmp)
		if n > 0 {
			acc = append(acc, tmp[:n]...)
			frames, rest := s.Framer.Feed(acc)
			acc = rest
			for _, frame := range frames {
				s.safeHandle(ctx, conn, remoteHost, frame)
			}
		}
		if err != nil {
			if errors.Is(err, io.EOF) {
				return
			}
			if ne, ok := err.(net.Error); ok && ne.Timeout() {
				if time.Now().After(deadline) {
					return
				}
				continue
			}
			return
		}
	}
}

func (s *TCPServer) safeHandle(ctx context.Context, conn net.Conn, remote string, frame []byte) {
	defer func() {
		if r := recover(); r != nil {
			s.Logger.Error("handler panic", "err", fmt.Sprint(r))
		}
	}()
	if s.Handler == nil {
		return
	}
	resp, err := s.Handler(ctx, remote, frame)
	if err != nil {
		s.Logger.Warn("handler error", "err", err)
		return
	}
	if len(resp) > 0 {
		_, _ = conn.Write(framer.Wrap([]byte(resp)))
	}
}

func (s *TCPServer) Close() error {
	if s.ln != nil {
		return s.ln.Close()
	}
	return nil
}
