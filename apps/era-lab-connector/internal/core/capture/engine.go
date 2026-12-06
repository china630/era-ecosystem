package capture

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"era/lab-connector/internal/core/ack"
	"era/lab-connector/internal/core/driver/mythicc2"
	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/parser"
	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/transport"
)

type DeviceStatus struct {
	Name            string `json:"name"`
	Device          string `json:"device"`
	Transport       string `json:"transport"`
	Driver          string `json:"driver"`
	Addr            string `json:"addr"`
	Status          string `json:"status"`
	PacketCount     int    `json:"packetCount"`
	DupCount        int    `json:"dupCount"`
	LastPacketAt    string `json:"lastPacketAt"`
	LastControlAt   string `json:"lastControlAt,omitempty"`
	LastControlKind string `json:"lastControlKind,omitempty"`
	LastError       string `json:"lastError"`
	SecondsAgo      int    `json:"secondsAgo"`
	ClockOffsetSec  *int64 `json:"clockOffsetSec,omitempty"`
	ClockSuspect    bool   `json:"clockSuspect,omitempty"`
}

type Engine struct {
	mu            sync.RWMutex
	cfg           Config
	packets       *PacketStore
	exportDir     string
	statuses      map[string]*DeviceStatus
	cancel        context.CancelFunc // legacy whole-engine cancel (optional)
	parentCtx     context.Context
	runtimes      map[string]*listenerRuntime
	paused        bool
	logger        *slog.Logger
	ack           *ack.Builder
	dups          *dupIndex
	onPacket      func()
	onResult      func(meta PacketMeta, wire []byte)
	onControl     func(meta PacketMeta)
	onDeviceEvent func(name, kind, message string)
}

func NewEngine(cfg Config, packetDir, exportDir string, cipher *store.Cipher) (*Engine, error) {
	ps, err := NewPacketStore(packetDir, cipher)
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(exportDir, 0o700); err != nil {
		return nil, err
	}
	st := map[string]*DeviceStatus{}
	for _, l := range cfg.Listeners {
		st[l.Name] = &DeviceStatus{
			Name: l.Name, Device: l.Device, Transport: l.Transport, Driver: l.Driver,
			Addr: l.Addr, Status: "stopped",
		}
	}
	return &Engine{
		cfg: cfg, packets: ps, exportDir: exportDir, statuses: st,
		runtimes: map[string]*listenerRuntime{},
		logger:   slog.Default(), ack: ack.NewHL7ACK(),
		dups: newDupIndex(ps.AllMetas()),
	}, nil
}

func (e *Engine) SetOnPacket(fn func()) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onPacket = fn
}

func (e *Engine) SetOnResult(fn func(meta PacketMeta, wire []byte)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onResult = fn
}

func (e *Engine) SetOnControl(fn func(meta PacketMeta)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onControl = fn
}

// SetOnDeviceEvent registers a callback for device_error / device_recovered /
// listener_start / listener_stop / frame_rejected (called without holding e.mu).
func (e *Engine) SetOnDeviceEvent(fn func(name, kind, message string)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onDeviceEvent = fn
}

func (e *Engine) emitDeviceEvent(name, kind, message string) {
	e.mu.RLock()
	cb := e.onDeviceEvent
	e.mu.RUnlock()
	if cb == nil {
		return
	}
	// Async so callers holding e.mu cannot deadlock on journal/store locks.
	go cb(name, kind, message)
}

func (e *Engine) Packets() *PacketStore { return e.packets }

func (e *Engine) Config() Config {
	e.mu.RLock()
	defer e.mu.RUnlock()
	return e.cfg
}

func (e *Engine) setErr(name, msg string) {
	e.mu.Lock()
	prevStatus := ""
	prevErr := ""
	if st, ok := e.statuses[name]; ok {
		prevStatus = st.Status
		prevErr = st.LastError
		st.Status = "error"
		st.LastError = msg
	}
	e.mu.Unlock()
	if prevStatus != "error" || prevErr != msg {
		e.emitDeviceEvent(name, "device_error", msg)
	}
}

func (e *Engine) setListening(name string) {
	e.mu.Lock()
	prevStatus := ""
	if st, ok := e.statuses[name]; ok {
		prevStatus = st.Status
		st.Status = "listening"
		st.LastError = ""
	}
	e.mu.Unlock()
	if prevStatus == "error" {
		e.emitDeviceEvent(name, "device_recovered", "")
	}
}

func (e *Engine) runListener(ctx context.Context, l ListenerConfig) {
	switch strings.ToLower(l.Transport) {
	case "udp-server":
		e.runUDP(ctx, l)
	case "tcp-server":
		e.runTCP(ctx, l)
	default:
		e.setErr(l.Name, "unknown transport "+l.Transport)
	}
}

func (e *Engine) runUDP(ctx context.Context, l ListenerConfig) {
	allow := map[string]struct{}{}
	for _, ip := range l.Allow {
		allow[ip] = struct{}{}
	}
	// Allowlist checked here (not in transport) so rejected peers hit the journal.
	srv := transport.NewUDPServer(l.Addr, nil, func(_ context.Context, remote string, payload []byte) error {
		if len(allow) > 0 {
			if _, ok := allow[remote]; !ok {
				e.logger.Warn("udp rejected", "ip", remote, "listener", l.Name)
				e.emitDeviceEvent(l.Name, "frame_rejected", "ip "+remote)
				return nil
			}
		}
		fr := framer.Frame{Payload: payload, Wire: payload, Complete: true, End: "datagram"}
		e.onFrame(l, remote, "0", store.NewID("conn"), 1, true, fr, nil)
		return nil
	})
	e.setListening(l.Name)
	e.logger.Info("capture udp listening", "name", l.Name, "addr", l.Addr)
	if err := srv.ListenAndServe(ctx); err != nil && ctx.Err() == nil {
		e.setErr(l.Name, err.Error())
	}
}

func (e *Engine) runTCP(ctx context.Context, l ListenerConfig) {
	ln, err := net.Listen("tcp", l.Addr)
	if err != nil {
		e.setErr(l.Name, err.Error())
		return
	}
	e.setListening(l.Name)
	e.logger.Info("capture tcp listening", "name", l.Name, "addr", l.Addr, "framer", l.Framer, "ack", l.Ack)
	go func() {
		<-ctx.Done()
		_ = ln.Close()
	}()
	for {
		conn, err := ln.Accept()
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			e.setErr(l.Name, err.Error())
			return
		}
		go e.serveConn(ctx, l, conn)
	}
}

func (e *Engine) onFrame(l ListenerConfig, remote, remotePort, connID string, reads int, peerClosed bool, fr framer.Frame, conn net.Conn) {
	defer func() {
		if r := recover(); r != nil {
			e.logger.Error("onFrame panic", "err", fmt.Sprint(r))
		}
	}()
	wire := fr.Wire
	if len(wire) == 0 {
		wire = fr.Payload
	}
	payload := fr.Payload
	if len(payload) == 0 {
		payload = wire
	}
	enc := Encoding(l.Encoding)
	if enc == "" {
		enc = EncUTF8
	}
	id := store.NewID("cap")
	now := time.Now().UTC()
	port, _ := strconv.Atoi(remotePort)
	proto := DetectProtocolName(wire)
	if fr.Wrapped {
		proto = "hl7"
	}
	meta := PacketMeta{
		ID: id, Listener: l.Name, Device: l.Device, Transport: l.Transport,
		RemoteIP: remote, RemotePort: port, Protocol: proto,
		ReceivedAt: now.Format(time.RFC3339Nano),
		Complete:   fr.Complete, FrameEnd: fr.End, Wrapped: fr.Wrapped,
		Encoding: string(enc), ConnID: connID, Reads: reads, PeerClosed: peerClosed,
	}
	meta.Truncated = !fr.Complete || (strings.EqualFold(l.Device, "mythic") && !strings.Contains(string(payload), "END_RESULT")) ||
		(len(wire) > 0 && len(wire)%1024 == 0 && fr.End != "end_result" && fr.End != "mllp" && fr.End != "next_msh" && fr.End != "idle")
	if !fr.Complete {
		meta.Truncated = true
	}

	ident := ExtractIdentity(l.Device, payload, enc)
	meta.PatientRaw = ident.Raw
	meta.PatientIDCanon = ident.Canon
	meta.IDStatus = string(ident.Status)
	meta.IDReason = ident.Reason
	meta.SampleRef = ident.SampleRef
	meta.Kind = ident.Kind
	if meta.IsControl() {
		// Service frames (CONNECT/STARTUP) are complete single lines, not cut-off RESULTs.
		meta.Truncated = !fr.Complete
	}

	fillClock(&meta, l.Device, payload, now)

	if strings.EqualFold(l.Device, "mythic") {
		if mf, err := mythicc2.ParseFrame(payload); err == nil && mf != nil {
			meta.CRC = mf.CRC.Status
			meta.CRCDetail = mf.CRC.Detail
		}
	}

	dupKey := DupKey(l.Device, payload)
	meta.DupKey = dupKey
	isDup, of := e.dups.Check(dupKey, id, now)
	meta.Dup = isDup
	meta.DupOf = of

	if err := e.packets.Save(meta, wire); err != nil {
		e.logger.Error("packet save failed", "err", err, "listener", l.Name)
		return
	}

	e.mu.Lock()
	if st, ok := e.statuses[l.Name]; ok {
		if !isDup {
			st.PacketCount++
		} else {
			st.DupCount++
		}
		st.LastPacketAt = meta.ReceivedAt
		st.Status = "connected"
		st.ClockOffsetSec = meta.ClockOffsetSec
		st.ClockSuspect = meta.ClockSuspect
		if meta.IsControl() {
			st.LastControlAt = meta.ReceivedAt
			st.LastControlKind = meta.Kind
		}
	}
	cb := e.onPacket
	rb := e.onResult
	e.mu.Unlock()
	// Control frames are diagnostics only — do not feed the result pipeline.
	if meta.IsControl() {
		oc := e.onControl
		if oc != nil {
			oc(meta)
		}
	} else if rb != nil {
		rb(meta, wire)
	}
	if cb != nil {
		cb()
	}

	// Prompt §3: do not ACK RESULT frames that fail CRC (device may retransmit — TODO(verify)).
	if strings.EqualFold(meta.CRC, "crc_bad") {
		e.logger.Warn("skip ack: crc_bad", "listener", l.Name, "packet", meta.ID, "detail", meta.CRCDetail)
		e.emitDeviceEvent(l.Name, "frame_rejected", "crc_bad "+meta.CRCDetail)
		return
	}
	ackBytes, ackKind, ackFraming := e.buildAck(l, fr, payload)
	if len(ackBytes) == 0 {
		return
	}
	if conn != nil {
		_ = conn.SetWriteDeadline(time.Now().Add(3 * time.Second))
		if _, err := conn.Write(ackBytes); err != nil {
			meta.AckError = err.Error()
			_ = e.packets.UpdateMeta(meta)
			e.logger.Warn("ack write failed", "err", err, "listener", l.Name)
			return
		}
	}
	meta.AckSent = true
	meta.AckKind = ackKind
	meta.AckFraming = ackFraming
	meta.AckBytes = len(ackBytes)
	_ = e.packets.SaveAck(id, ackBytes)
	_ = e.packets.UpdateMeta(meta)
	e.logger.Info("ack sent", "listener", l.Name, "remote", remote, "kind", ackKind, "framing", ackFraming, "bytes", len(ackBytes))
}

func (e *Engine) buildAck(l ListenerConfig, fr framer.Frame, payload []byte) (ackBytes []byte, kind, framing string) {
	if !fr.Complete {
		return nil, "none", ""
	}
	switch strings.ToLower(l.Ack) {
	case "", "none":
		return nil, "none", ""
	case "mythic":
		if fr.End == "ready" || strings.Contains(string(payload), "RESULT_READY") {
			return ack.MythicACKReady(), "mythic-ready", ""
		}
		if strings.Contains(string(payload), "END_RESULT") || fr.End == "end_result" {
			return ack.MythicACKResultOK(), "mythic-ok", ""
		}
		// TODO(verify): error ACK codes not listed in manual
		return nil, "none", ""
	case "hl7":
		msg, err := parser.ParseHL7(normalizeHL7(payload))
		if err != nil || msg.ControlID() == "" {
			e.logger.Warn("skip hl7 ack: parse/msh10", "err", err, "listener", l.Name)
			return nil, "none", ""
		}
		body, err := e.ack.ACKR01(msg, "AA")
		if err != nil {
			return nil, "none", ""
		}
		framing = l.AckFraming
		if framing == "" {
			framing = "mllp"
		}
		return e.ack.FrameACK(body, framing), "hl7-aa", framing
	default:
		return nil, "none", ""
	}
}

func fillClock(meta *PacketMeta, device string, payload []byte, receivedUTC time.Time) {
	local := receivedUTC.In(time.Local)
	var deviceLocal time.Time
	var ok bool
	if strings.EqualFold(device, "mythic") {
		if fr, err := mythicc2.ParseFrame(payload); err == nil && fr != nil && fr.Date != "" && fr.Time != "" {
			meta.DeviceTime = fr.Date + " " + fr.Time
			deviceLocal, ok = parseMythicDT(fr.Date, fr.Time)
		}
	} else if msg, err := parser.ParseHL7(normalizeHL7(payload)); err == nil {
		ts := msg.Get("MSH-7")
		meta.DeviceTime = ts
		deviceLocal, ok = parseHL7TS(ts)
	}
	if !ok {
		return
	}
	off := int64(deviceLocal.Sub(local).Seconds())
	meta.ClockOffsetSec = &off
	abs := off
	if abs < 0 {
		abs = -abs
	}
	if abs > 600 || deviceLocal.Year() != local.Year() {
		meta.ClockSuspect = true
	}
}

func parseHL7TS(ts string) (time.Time, bool) {
	ts = strings.TrimSpace(ts)
	if len(ts) < 14 {
		return time.Time{}, false
	}
	t, err := time.ParseInLocation("20060102150405", ts[:14], time.Local)
	return t, err == nil
}

func parseMythicDT(date, tim string) (time.Time, bool) {
	// dd/mm/yyyy hh:mm:ss
	t, err := time.ParseInLocation("02/01/2006 15:04:05", strings.TrimSpace(date)+" "+strings.TrimSpace(tim), time.Local)
	return t, err == nil
}

func (e *Engine) ListDevices() []DeviceStatus {
	e.mu.RLock()
	defer e.mu.RUnlock()
	out := make([]DeviceStatus, 0, len(e.cfg.Listeners))
	now := time.Now().UTC()
	for _, l := range e.cfg.Listeners {
		st := e.statuses[l.Name]
		if st == nil {
			continue
		}
		cp := *st
		if cp.LastPacketAt != "" {
			if t, err := time.Parse(time.RFC3339Nano, cp.LastPacketAt); err == nil {
				cp.SecondsAgo = int(now.Sub(t).Seconds())
				if cp.Status == "listening" && cp.SecondsAgo <= 120 {
					cp.Status = "connected"
				}
			}
		}
		out = append(out, cp)
	}
	return out
}

func (e *Engine) ListPackets() []PacketMeta { return e.packets.List() }

func (e *Engine) GetPacketDetail(id string) (PacketMeta, PacketPeek, error) {
	meta, ok := e.packets.GetMeta(id)
	if !ok {
		return PacketMeta{}, PacketPeek{}, fmt.Errorf("not found")
	}
	raw, err := e.packets.ReadRaw(id)
	if err != nil {
		return meta, PacketPeek{}, err
	}
	return meta, Peek(raw, Encoding(meta.Encoding)), nil
}

func (e *Engine) SaveNotes(id string, notes OperatorNotes) error {
	return e.packets.SaveNotes(id, notes)
}

func (e *Engine) ExportAll() (string, error) {
	dir := filepath.Join(e.exportDir, time.Now().UTC().Format("20060102-150405"))
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	list := e.packets.List()
	if len(list) == 0 {
		return "", fmt.Errorf("no packets to export")
	}
	for _, m := range list {
		raw, err := e.packets.ReadRaw(m.ID)
		if err != nil {
			continue
		}
		_ = os.WriteFile(filepath.Join(dir, m.ID+".bin"), raw, 0o600)
		peek := Peek(raw, Encoding(m.Encoding))
		var b strings.Builder
		recvLocal := m.ReceivedAt
		if t, err := time.Parse(time.RFC3339Nano, m.ReceivedAt); err == nil {
			recvLocal = t.In(time.Local).Format("2006-01-02 15:04:05 -07")
		}
		fmt.Fprintf(&b, "id=%s device=%s transport=%s ip=%s proto=%s receivedAtLocal=%s size=%d complete=%v truncated=%v\n",
			m.ID, m.Device, m.Transport, m.RemoteIP, m.Protocol, recvLocal, m.Size, m.Complete, m.Truncated)
		if m.Truncated {
			b.WriteString("WARNING: INCOMPLETE FRAME\n")
		}
		fmt.Fprintf(&b, "patientId=%s status=%s reason=%s sampleRef=%s\n", m.PatientIDCanon, m.IDStatus, m.IDReason, m.SampleRef)
		fmt.Fprintf(&b, "notes sampleId=%q patientId=%q test=%q screen=%q comment=%q\n\n",
			m.Notes.SampleID, m.Notes.PatientID, m.Notes.TestName, m.Notes.ScreenValue, m.Notes.Comment)
		b.WriteString("TEXT:\n")
		b.WriteString(peek.Text)
		b.WriteString("\n\nHEX:\n")
		b.WriteString(hex.Dump(raw))
		b.WriteString("\n")
		if m.AckSent {
			if ackRaw, err := e.packets.ReadAck(m.ID); err == nil {
				_ = os.WriteFile(filepath.Join(dir, m.ID+".ack.bin"), ackRaw, 0o600)
				b.WriteString("\nACK SENT:\n")
				b.WriteString(DecodeText(ackRaw, EncUTF8))
				b.WriteString("\n")
				b.WriteString(hex.Dump(ackRaw))
			}
		} else {
			b.WriteString("\nACK: none (reason=")
			b.WriteString(m.AckKind)
			if m.AckError != "" {
				b.WriteString("; err=")
				b.WriteString(m.AckError)
			}
			b.WriteString(")\n")
		}
		_ = os.WriteFile(filepath.Join(dir, m.ID+".txt"), []byte(b.String()), 0o600)
		mb, _ := json.MarshalIndent(m, "", "  ")
		_ = os.WriteFile(filepath.Join(dir, m.ID+".meta.json"), mb, 0o600)
	}
	return dir, nil
}

// unused import guard for patientid in case
var _ = patientid.OK
