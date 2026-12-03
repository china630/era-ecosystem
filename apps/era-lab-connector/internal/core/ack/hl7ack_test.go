package ack_test

import (
	"strings"
	"testing"

	"era/lab-connector/internal/core/ack"
	"era/lab-connector/internal/core/framer"
	"era/lab-connector/internal/core/parser"
)

func TestACKR01TrailingCRAndMSH18(t *testing.T) {
	raw := "MSH|^~\\&|QIAnalyzer|Lab^FS114||^^|20261202103131||ORU^R01|1037|P|2.4||||0|CHN|Unicode\r" +
		"OBR|1||002684\r"
	msg, err := parser.ParseHL7(raw)
	if err != nil {
		t.Fatal(err)
	}
	b := ack.NewHL7ACK()
	body, err := b.ACKR01(msg, "AA")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasSuffix(body, "\r") {
		t.Fatalf("missing trailing CR: %q", body)
	}
	if !strings.Contains(body, "|Unicode") {
		t.Fatalf("charset should be MSH-18: %s", body)
	}
	if strings.Contains(body, "荧光") {
		t.Fatalf("ACK must be ASCII only: %s", body)
	}
	if !strings.Contains(body, "MSA|AA|1037\r") {
		t.Fatalf("MSA control: %s", body)
	}
	bare := b.FrameACK(body, "none")
	if bare[0] == framer.SB {
		t.Fatal("bare framing should not wrap")
	}
	wrapped := b.FrameACK(body, "mllp")
	if wrapped[0] != framer.SB || wrapped[len(wrapped)-2] != framer.EB {
		t.Fatalf("mllp wrap broken: %x", wrapped[:3])
	}
}

func TestMythicACKBytes(t *testing.T) {
	ok := ack.MythicACKResultOK()
	if string(ok) != "ACK_RESULT;OK;\r" {
		t.Fatalf("%q", ok)
	}
	ready := ack.MythicACKReady()
	if string(ready) != "ACK_RESULT_READY\r" {
		t.Fatalf("%q", ready)
	}
}
