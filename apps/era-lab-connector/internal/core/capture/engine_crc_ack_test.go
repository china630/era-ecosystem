package capture

import (
	"fmt"
	"net"
	"path/filepath"
	"testing"
	"time"

	"era/lab-connector/internal/core/driver/mythicc2"
	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/store"
)

func mythicResultBody(t *testing.T) []byte {
	t.Helper()
	return []byte(
		"MYTHIC 1;;RESULT\rDATE;02/12/2026\rTIME;10:00:00\rMODE;NORMAL\rUNIT;1\rSEQ;1;0\rSID;002615\rPID;002615\rID;\rTYPE;STANDARD\rTEST;LMG\rOPERATOR;\r" +
			"WBC;6.3  ;;;2.0  ;4.0  ;12.0 ;15.0  \rRBC;4.5  ;;;3.5  ;4.0  ;5.5  ;6.0  \r" +
			"WBC CURVE;0;1;2\r*THRESHOLDS;x\rALARMS;\rINTERPRETIVE_FLAGS;\r",
	)
}

func newTestEngine(t *testing.T) *Engine {
	t.Helper()
	key := make([]byte, 32)
	cipher, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	eng, err := NewEngine(Config{Listeners: []ListenerConfig{{
		Name: "mythic-18-tcp", Device: "mythic", Transport: "tcp-server", Ack: "mythic",
	}}}, filepath.Join(dir, "pkt"), filepath.Join(dir, "exp"), cipher)
	if err != nil {
		t.Fatal(err)
	}
	return eng
}

// Prompt §3: crc_bad must not emit a device ACK (analyzer may retransmit).
func TestOnFrameCRCBadSkipsAck(t *testing.T) {
	body := mythicResultBody(t)
	bad := append(append([]byte{}, body...), []byte("END_RESULT;1\r")...)
	mf, err := mythicc2.ParseFrame(bad)
	if err != nil {
		t.Fatal(err)
	}
	if mf.CRC.Status != mythicc2.CRCBad {
		t.Fatalf("fixture crc=%q want crc_bad", mf.CRC.Status)
	}

	eng := newTestEngine(t)
	client, server := net.Pipe()
	defer client.Close()
	defer server.Close()

	reads := make(chan int, 1)
	go func() {
		_ = client.SetReadDeadline(time.Now().Add(80 * time.Millisecond))
		buf := make([]byte, 512)
		n, _ := client.Read(buf)
		reads <- n
	}()

	l := eng.Config().Listeners[0]
	fr := framer.Frame{Payload: bad, Wire: bad, Complete: true, End: "end_result"}
	eng.onFrame(l, "127.0.0.1", "52000", "conn-1", 1, false, fr, server)

	n := <-reads
	if n > 0 {
		t.Fatalf("expected no ack bytes on wire, got %d", n)
	}
	metas := eng.ListPackets()
	if len(metas) != 1 {
		t.Fatalf("packets %d", len(metas))
	}
	if metas[0].CRC != "crc_bad" {
		t.Fatalf("stored crc=%q", metas[0].CRC)
	}
	if metas[0].AckSent {
		t.Fatal("AckSent must be false for crc_bad")
	}
}

func TestOnFrameCRCOkSendsMythicAck(t *testing.T) {
	body := mythicResultBody(t)
	sum := mythicc2.CRC16(body)
	good := append(append([]byte{}, body...), []byte(fmt.Sprintf("END_RESULT;%d\r", sum))...)
	mf, err := mythicc2.ParseFrame(good)
	if err != nil {
		t.Fatal(err)
	}
	if mf.CRC.Status != mythicc2.CRCOK {
		t.Fatalf("fixture crc=%q want crc_ok", mf.CRC.Status)
	}

	eng := newTestEngine(t)
	client, server := net.Pipe()
	defer client.Close()
	defer server.Close()

	reads := make(chan int, 1)
	go func() {
		_ = client.SetReadDeadline(time.Now().Add(200 * time.Millisecond))
		buf := make([]byte, 512)
		n, _ := client.Read(buf)
		reads <- n
	}()

	l := eng.Config().Listeners[0]
	fr := framer.Frame{Payload: good, Wire: good, Complete: true, End: "end_result"}
	eng.onFrame(l, "127.0.0.1", "52000", "conn-1", 1, false, fr, server)

	n := <-reads
	if n == 0 {
		t.Fatal("expected mythic ack bytes on wire")
	}
	metas := eng.ListPackets()
	if len(metas) != 1 || !metas[0].AckSent {
		t.Fatalf("AckSent=%v", metas[0].AckSent)
	}
}
