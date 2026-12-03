package mythicc2

import (
	"bytes"
	"fmt"
	"strconv"
	"strings"
)

// CRC-16/MODBUS nibble table (Mythic 18 Service Manual §5.2.3), init 0xFFFF.
var nibbleTable = [16]uint16{
	0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401,
	0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400,
}

func CRC16(data []byte) uint16 {
	crc := uint16(0xFFFF)
	for _, b := range data {
		crc = (crc >> 4) ^ nibbleTable[(crc^uint16(b))&0x0F]
		crc = (crc >> 4) ^ nibbleTable[(crc^uint16(b>>4))&0x0F]
	}
	return crc
}

// CRC statuses.
const (
	CRCOK         = "crc_ok"
	CRCBad        = "crc_bad"
	CRCUnverified = "crc_unverified"
)

type CRCResult struct {
	Status string // crc_ok | crc_bad | crc_unverified
	Detail string
}

// VerifyENDRESULTCRC checks the decimal CRC after "END_RESULT;".
//
// Verified on 5/5 full lab frames (2026-12-03): CRC-16/MODBUS over every byte
// from the start of "MYTHIC 1;;RESULT" through the CR that precedes the
// END_RESULT line; the value is written as a decimal number, not hex.
func VerifyENDRESULTCRC(frame []byte) CRCResult {
	idx := endResultLineStart(frame)
	if idx < 0 {
		return CRCResult{Status: CRCUnverified, Detail: "no END_RESULT"}
	}
	lineEnd := idx
	for lineEnd < len(frame) && frame[lineEnd] != 0x0D {
		lineEnd++
	}
	parts := strings.Split(string(frame[idx:lineEnd]), ";")
	field := ""
	if len(parts) > 1 {
		field = strings.TrimSpace(parts[1])
	}
	if field == "" {
		return CRCResult{Status: CRCUnverified, Detail: "no crc field"}
	}
	computed := CRC16(frame[:idx])
	got, err := strconv.ParseUint(field, 10, 16)
	if err != nil {
		return CRCResult{Status: CRCBad, Detail: fmt.Sprintf("field=%q not decimal computed=%d", field, computed)}
	}
	if uint16(got) == computed {
		return CRCResult{Status: CRCOK, Detail: "A/dec"}
	}
	return CRCResult{Status: CRCBad, Detail: fmt.Sprintf("field=%d computed=%d", got, computed)}
}

// endResultLineStart returns the offset of the END_RESULT line (candidate A
// boundary: the CR before it is the last CRC-covered byte), or -1.
func endResultLineStart(frame []byte) int {
	key := []byte("END_RESULT")
	from := 0
	for {
		i := bytes.Index(frame[from:], key)
		if i < 0 {
			return -1
		}
		i += from
		if i == 0 || frame[i-1] == 0x0D || frame[i-1] == 0x0A {
			return i
		}
		from = i + len(key)
	}
}
