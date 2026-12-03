package transport

import (
	"context"
	"errors"
	"io"
	"net"
	"time"
)

// TCPClient dials an instrument that acts as TCP server (e.g. Mindray BC-6000, Atellica).
type TCPClient struct {
	Addr         string
	ReconnectMin time.Duration
	ReconnectMax time.Duration
	OnConn       func(net.Conn)
}

func (c *TCPClient) Run(ctx context.Context) error {
	if c.Addr == "" {
		return errors.New("tcp-client: empty addr")
	}
	min := c.ReconnectMin
	if min <= 0 {
		min = 5 * time.Second
	}
	max := c.ReconnectMax
	if max <= 0 {
		max = 60 * time.Second
	}
	backoff := min
	for {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		d := net.Dialer{Timeout: 10 * time.Second}
		conn, err := d.DialContext(ctx, "tcp", c.Addr)
		if err != nil {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(backoff):
			}
			backoff *= 2
			if backoff > max {
				backoff = max
			}
			continue
		}
		backoff = min
		if c.OnConn != nil {
			c.OnConn(conn)
		} else {
			_, _ = io.Copy(io.Discard, conn)
		}
		_ = conn.Close()
	}
}
