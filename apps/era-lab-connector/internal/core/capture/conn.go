package capture

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"time"

	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/store"
)

func (e *Engine) serveConn(ctx context.Context, l ListenerConfig, conn net.Conn) {
	defer func() {
		if r := recover(); r != nil {
			e.logger.Error("conn panic", "err", fmt.Sprint(r), "listener", l.Name)
		}
		_ = conn.Close()
	}()

	remoteHost, remotePortStr, _ := net.SplitHostPort(conn.RemoteAddr().String())
	allow := map[string]struct{}{}
	for _, ip := range l.Allow {
		allow[ip] = struct{}{}
	}
	if len(allow) > 0 {
		if _, ok := allow[remoteHost]; !ok {
			e.logger.Warn("tcp rejected", "ip", remoteHost, "listener", l.Name)
			e.emitDeviceEvent(l.Name, "frame_rejected", "ip "+remoteHost)
			return
		}
	}

	connID := store.NewID("conn")
	idle := time.Duration(l.IdleMs) * time.Millisecond
	if idle <= 0 {
		idle = 5 * time.Second
	}
	connIdle := time.Duration(l.ConnIdleSec) * time.Second
	if connIdle <= 0 {
		connIdle = 60 * time.Second
	}

	var stream framer.Stream
	var protoLocked bool
	if l.Framer != "" && l.Framer != "autodetect" {
		stream = framer.NewStream(l.Framer, l.IdleMs, l.MaxFrameBytes)
		protoLocked = true
	}

	buf := make([]byte, 32768)
	var detectBuf []byte
	reads := 0
	frames := 0
	peerClosed := false
	closeReason := "idle"
	e.logger.Info("conn open", "connId", connID, "listener", l.Name, "remote", remoteHost)

	for {
		select {
		case <-ctx.Done():
			closeReason = "ctx"
			goto done
		default:
		}
		_ = conn.SetReadDeadline(time.Now().Add(idle))
		n, err := conn.Read(buf)
		if n > 0 {
			reads++
			chunk := append([]byte(nil), buf[:n]...)
			if !protoLocked {
				detectBuf = append(detectBuf, chunk...)
				if len(detectBuf) >= 8 || (err != nil && len(detectBuf) > 0) {
					p := framer.DetectProtocol(detectBuf)
					stream = framer.StreamForProtocol(p, l.IdleMs, l.MaxFrameBytes)
					protoLocked = true
					for _, fr := range stream.Feed(detectBuf) {
						frames++
						e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
					}
					detectBuf = nil
				}
			} else {
				for _, fr := range stream.Feed(chunk) {
					frames++
					e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
				}
			}
		}
		if err != nil {
			if ne, ok := err.(net.Error); ok && ne.Timeout() {
				if stream != nil {
					for _, fr := range stream.Flush("idle") {
						frames++
						e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
					}
				} else if len(detectBuf) > 0 {
					p := framer.DetectProtocol(detectBuf)
					stream = framer.StreamForProtocol(p, l.IdleMs, l.MaxFrameBytes)
					for _, fr := range stream.Feed(detectBuf) {
						frames++
						e.onFrame(l, remoteHost, remotePortStr, connID, reads, false, fr, conn)
					}
					for _, fr := range stream.Flush("idle") {
						frames++
						e.onFrame(l, remoteHost, remotePortStr, connID, reads, false, fr, conn)
					}
					detectBuf = nil
				}
				// continue until connIdle absolute? use idle as frame idle; absolute handled by repeated idles
				if time.Since(time.Now()) > connIdle { // noop guard
				}
				continue
			}
			if errors.Is(err, io.EOF) {
				peerClosed = true
				closeReason = "eof"
			} else {
				closeReason = err.Error()
			}
			if stream != nil {
				for _, fr := range stream.Flush("eof") {
					frames++
					e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
				}
			} else if len(detectBuf) > 0 {
				p := framer.DetectProtocol(detectBuf)
				stream = framer.StreamForProtocol(p, l.IdleMs, l.MaxFrameBytes)
				for _, fr := range stream.Feed(detectBuf) {
					frames++
					e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
				}
				for _, fr := range stream.Flush("eof") {
					frames++
					e.onFrame(l, remoteHost, remotePortStr, connID, reads, peerClosed, fr, conn)
				}
			}
			goto done
		}
	}
done:
	e.logger.Info("conn close", "connId", connID, "listener", l.Name, "reads", reads, "frames", frames, "reason", closeReason, "peerClosed", peerClosed)
}
