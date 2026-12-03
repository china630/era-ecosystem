package eraapi_test

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"testing"

	"era/lab-connector/internal/core/eraapi"
)

func TestSignBodyHMACMatchesClinicVector(t *testing.T) {
	token := "lisc_test"
	body := []byte(`{"a":1}`)
	got := eraapi.SignBodyHMAC(token, body)
	mac := hmac.New(sha256.New, []byte(token))
	mac.Write(body)
	want := "sha256=" + hex.EncodeToString(mac.Sum(nil))
	if got != want {
		t.Fatalf("got %s want %s", got, want)
	}
	// Must NOT include timestamp in MAC
	bad := hmac.New(sha256.New, []byte(token))
	bad.Write([]byte("1700000000"))
	bad.Write(body)
	badSig := "sha256=" + hex.EncodeToString(bad.Sum(nil))
	if got == badSig {
		t.Fatal("signature incorrectly includes timestamp")
	}
}

func TestEmptyJSONBody(t *testing.T) {
	if string(eraapi.EmptyJSONBody) != "{}" {
		t.Fatal(string(eraapi.EmptyJSONBody))
	}
	sig := eraapi.SignBodyHMAC("lisc_test", eraapi.EmptyJSONBody)
	if sig == "" {
		t.Fatal("empty")
	}
}
