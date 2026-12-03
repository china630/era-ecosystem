package logx_test

import (
	"strings"
	"testing"

	"era/lab-connector/internal/core/logx"
)

func TestMaskPIDAndOBX(t *testing.T) {
	in := "MSH|x\rPID|1||Smith^John||19800101|M\rOBX|1|NM|GLU||5.6|mmol/L\r"
	out := logx.MaskPII(in)
	if strings.Contains(out, "Smith") {
		t.Fatal(out)
	}
	if strings.Contains(out, "5.6") {
		t.Fatal(out)
	}
}
