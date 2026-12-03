package mythicc2_test

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"era/lab-connector/internal/core/driver/mythicc2"
)

func TestParseTruncatedLabFixtures(t *testing.T) {
	dir := filepath.Join("..", "..", "capture", "testdata", "lab-2026-12-02")
	cases := []struct {
		file string
		sid  string
		pid  string
	}{
		{"cap_6aeeff61423af136.bin", "002683", "P002683"},
		{"cap_aa5369a53cf90668.bin", "002684", "P002684"},
	}
	for _, tc := range cases {
		b, err := os.ReadFile(filepath.Join(dir, tc.file))
		if err != nil {
			t.Fatalf("copy fixtures from the lab export (see testdata README): %v", err)
		}
		fr, err := mythicc2.ParseFrame(b)
		if err != nil {
			t.Fatal(err)
		}
		if fr.Complete {
			t.Fatalf("%s: expected truncated Complete=false", tc.file)
		}
		if fr.SID != tc.sid || fr.PID != tc.pid {
			t.Fatalf("%s sid/pid %q/%q", tc.file, fr.SID, fr.PID)
		}
		if len(fr.Params) < 15 {
			t.Fatalf("%s params %d", tc.file, len(fr.Params))
		}
		if fr.CRC.Status != "crc_unverified" {
			t.Fatalf("%s crc %q", tc.file, fr.CRC.Status)
		}
	}
}

func TestParseFullSyntheticCRC(t *testing.T) {
	body := []byte("MYTHIC 1;;RESULT\rDATE;02/12/2026\rTIME;10:00:00\rMODE;NORMAL\rUNIT;1\rSEQ;1;0\rSID;002615\rPID;002615\rID;\rTYPE;STANDARD\rTEST;LMG\rOPERATOR;\r" +
		"WBC;6.3  ;;;2.0  ;4.0  ;12.0 ;15.0  \rRBC;4.5  ;;;3.5  ;4.0  ;5.5  ;6.0  \r" +
		"WBC CURVE;0;1;2\r*THRESHOLDS;x\rALARMS;\rINTERPRETIVE_FLAGS;\r")
	// Candidate A: bytes before the END_RESULT line, decimal CRC.
	sum := mythicc2.CRC16(body)
	full := append(append([]byte{}, body...), []byte(fmt.Sprintf("END_RESULT;%d\r", sum))...)
	fr, err := mythicc2.ParseFrame(full)
	if err != nil {
		t.Fatal(err)
	}
	if !fr.Complete {
		t.Fatal("complete")
	}
	if fr.CRC.Status != "crc_ok" {
		t.Fatalf("crc %q detail %q", fr.CRC.Status, fr.CRC.Detail)
	}
	// Hex rendering of the same value must NOT be accepted.
	hexFrame := append(append([]byte{}, body...), []byte(fmt.Sprintf("END_RESULT;%04X\r", sum))...)
	frHex, err := mythicc2.ParseFrame(hexFrame)
	if err != nil {
		t.Fatal(err)
	}
	if frHex.CRC.Status == "crc_ok" {
		t.Fatalf("hex CRC must not verify (sum=%d)", sum)
	}
	bad := append(append([]byte{}, body...), []byte("END_RESULT;1\r")...)
	fr2, err := mythicc2.ParseFrame(bad)
	if err != nil {
		t.Fatal(err)
	}
	if fr2.CRC.Status != "crc_bad" {
		t.Fatalf("want crc_bad got %q", fr2.CRC.Status)
	}
}

const fixDir03 = "../../capture/testdata/lab-2026-12-03"

func readFix03(t *testing.T, name string) []byte {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(fixDir03, name))
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestControlFrameFixtures(t *testing.T) {
	cases := []struct {
		file string
		kind string
		cls  string
	}{
		{"cap_ef892a72f7211dff.bin", "CONNECT", mythicc2.KindConnect},
		{"cap_120e33d51a832406.bin", "STARTUP", mythicc2.KindStartup},
		{"cap_05ac7001803cb567.bin", "STARTUP", mythicc2.KindStartup},
	}
	for _, c := range cases {
		fr, err := mythicc2.ParseFrame(readFix03(t, c.file))
		if err != nil {
			t.Fatal(err)
		}
		if fr.Kind != c.kind || fr.KindClass() != c.cls {
			t.Fatalf("%s kind %q class %q", c.file, fr.Kind, fr.KindClass())
		}
		if !fr.IsControl() || !fr.Complete {
			t.Fatalf("%s control=%v complete=%v", c.file, fr.IsControl(), fr.Complete)
		}
		if len(fr.Params) != 0 || fr.PID != "" {
			t.Fatalf("%s control frame must carry no sample", c.file)
		}
	}
}

func TestResultFixturesCRCDecimal(t *testing.T) {
	cases := []struct {
		file, seq, sid, pid string
	}{
		{"cap_69c9ae4f10577552.bin", "3", "00001", "002678"},
		{"cap_130f47c060f2a50a.bin", "4", "00002", "002678"},
		{"cap_0c7d16e11b11b6f1.bin", "5", "00003", "002676"},
		{"cap_ae7ae07822731083.bin", "6", "00004", "002656"},
		{"cap_96026d110158fbe8.bin", "7", "00005", "002686"},
	}
	for _, c := range cases {
		raw := readFix03(t, c.file)
		fr, err := mythicc2.ParseFrame(raw)
		if err != nil {
			t.Fatal(err)
		}
		if fr.IsControl() || fr.KindClass() != mythicc2.KindResult {
			t.Fatalf("%s kind %q", c.file, fr.Kind)
		}
		if !fr.Complete || fr.CRC.Status != "crc_ok" {
			t.Fatalf("%s complete=%v crc=%q detail=%q", c.file, fr.Complete, fr.CRC.Status, fr.CRC.Detail)
		}
		if !strings.HasPrefix(fr.SEQ, c.seq) || fr.SID != c.sid || fr.PID != c.pid {
			t.Fatalf("%s seq/sid/pid %q/%q/%q", c.file, fr.SEQ, fr.SID, fr.PID)
		}
		if len(fr.Params) != 18 {
			t.Fatalf("%s params %d want 18", c.file, len(fr.Params))
		}
		// Corrupt one byte inside the CRC-covered region (a PID digit): must be crc_bad.
		bad := append([]byte(nil), raw...)
		i := strings.Index(string(bad), "PID;")
		if i < 0 {
			t.Fatal("no PID line")
		}
		bad[i+4] ^= 0x01
		frBad, err := mythicc2.ParseFrame(bad)
		if err != nil {
			t.Fatal(err)
		}
		if frBad.CRC.Status != "crc_bad" {
			t.Fatalf("%s corrupted frame crc=%q want crc_bad", c.file, frBad.CRC.Status)
		}
	}
}

func TestKindClassAll(t *testing.T) {
	cases := map[string]string{
		"MYTHIC 1;;RESULT\r":       mythicc2.KindResult,
		"MYTHIC 1;;CONNECT;a;9\r":  mythicc2.KindConnect,
		"MYTHIC 1;;STARTUP;x\r":    mythicc2.KindStartup,
		"MYTHIC 1;;RESULT_READY\r": mythicc2.KindReady,
		"MYTHIC 1;;CALI\r":         mythicc2.KindCali,
		"MYTHIC 1;;FOO;1\r":        mythicc2.KindUnknown,
	}
	for in, want := range cases {
		fr, err := mythicc2.ParseFrame([]byte(in))
		if err != nil {
			t.Fatal(err)
		}
		if fr.KindClass() != want {
			t.Fatalf("%q class %q want %q", in, fr.KindClass(), want)
		}
		wantControl := want == mythicc2.KindConnect || want == mythicc2.KindStartup || want == mythicc2.KindUnknown
		if fr.IsControl() != wantControl {
			t.Fatalf("%q IsControl=%v", in, fr.IsControl())
		}
	}
}

func TestMythicFlagsAndLimits(t *testing.T) {
	raw := readFix03(t, "cap_ae7ae07822731083.bin")
	fr, err := mythicc2.ParseFrame(raw)
	if err != nil {
		t.Fatal(err)
	}
	var sawLimits bool
	for _, p := range fr.Params {
		if p.Limits[1] != "" && p.Limits[2] != "" {
			sawLimits = true
		}
		switch p.Flag {
		case "", "l", "h", "L", "H":
		default:
			t.Fatalf("%s unexpected flag %q", p.Code, p.Flag)
		}
	}
	if !sawLimits {
		t.Fatal("no limits parsed")
	}
}
