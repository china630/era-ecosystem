package mythicc2_test

import (
	"testing"

	"era/lab-connector/internal/core/driver/mythicc2"
)

func TestCRC16Vector(t *testing.T) {
	if got := mythicc2.CRC16([]byte("123456789")); got != 0x4B37 {
		t.Fatalf("CRC16(123456789)=0x%04X want 0x4B37", got)
	}
}
