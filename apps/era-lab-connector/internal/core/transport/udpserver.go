package transport

import (
	"context"
	"fmt"
	"log/slog"
	"net"
	"sync"
)

// UDPHandler receives one datagram as one inbound payload.
type UDPHandler func(ctx context.Context, remote string, payload []byte) error

// UDPServer listens for UDP datagrams (Finecare FS-113 style).
type UDPServer struct {
	Addr    string
	Allow   map[string]struct{}
	Handler UDPHandler
	Logger  *slog.Logger
	pc      net.PacketConn
	wg      sync.WaitGroup
}

func NewUDPServer(addr string, allow []string, h UDPHandler) *UDPServer {
	m := map[string]struct{}{}
	for _, ip := range allow {
		m[ip] = struct{}{}
	}
	return &UDPServer{
		Addr:    addr,
		Allow:   m,
		Handler: h,
		Logger:  slog.Default(),
	}
}

func (s *UDPServer) ListenAndServe(ctx context.Context) error {
	pc, err := net.ListenPacket("udp", s.Addr)
	if err != nil {
		return err
	}
	s.pc = pc
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		<-ctx.Done()
		_ = pc.Close()
	}()
	buf := make([]byte, 65535)
	for {
		n, addr, err := pc.ReadFrom(buf)
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		remoteHost, _, _ := net.SplitHostPort(addr.String())
		if len(s.Allow) > 0 {
			if _, ok := s.Allow[remoteHost]; !ok {
				s.Logger.Warn("udp rejected remote ip", "ip", remoteHost)
				continue
			}
		}
		payload := append([]byte(nil), buf[:n]...)
		if s.Handler == nil {
			continue
		}
		func() {
			defer func() {
				if r := recover(); r != nil {
					s.Logger.Error("udp handler panic", "err", fmt.Sprint(r))
				}
			}()
			if err := s.Handler(ctx, remoteHost, payload); err != nil {
				s.Logger.Warn("udp handler error", "err", err)
			}
		}()
	}
}

func (s *UDPServer) Close() error {
	if s.pc != nil {
		return s.pc.Close()
	}
	return nil
}
