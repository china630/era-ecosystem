package capture_test

import (
	"crypto/md5"
	"encoding/hex"
	"os"
	"path/filepath"
	"testing"
)

func TestLabFixturesMD5(t *testing.T) {
	dir := filepath.Join("testdata", "lab-2026-12-02")
	want := map[string]string{
		"cap_94719f59c5eb8056.bin": "be338b03ee8dc45d2b99e931a0e1d0cf",
		"cap_2257b9c0a9c17c5e.bin": "9aa22c29c78885ccf0260d2a32818122",
		"cap_4fa47ff6b98807d5.bin": "b00e672732a8b37fb62e0fe6ed649dc6",
		"cap_bdb759f81b304427.bin": "b00e672732a8b37fb62e0fe6ed649dc6",
		"cap_d7193ccb5f8238fe.bin": "51e7c30ee6241c41227dcbe6c9c16ca3",
		"cap_6aeeff61423af136.bin": "3f0adc8a5cb857e98b727bc0085b543a",
		"cap_aa5369a53cf90668.bin": "5c25f3781ee74d458009ecea7f9c205a",
	}
	for name, sum := range want {
		b, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			t.Fatalf("copy fixtures from the lab export (see testdata README): %v", err)
		}
		h := md5.Sum(b)
		if hex.EncodeToString(h[:]) != sum {
			t.Fatalf("%s md5 mismatch", name)
		}
	}
}
