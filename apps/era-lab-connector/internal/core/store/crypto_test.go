package store_test

import (
	"testing"

	"era/lab-connector/internal/core/store"
)

func TestAESGCMRoundtrip(t *testing.T) {
	key := make([]byte, 32)
	for i := range key {
		key[i] = byte(i)
	}
	c, err := store.NewCipher(key)
	if err != nil {
		t.Fatal(err)
	}
	plain := []byte("patient value secret")
	blob, err := c.Encrypt(plain)
	if err != nil {
		t.Fatal(err)
	}
	got, err := c.Decrypt(blob)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != string(plain) {
		t.Fatal("mismatch")
	}
	wrongKey, _ := store.NewCipher(append([]byte(nil), key...))
	wrongKey2, _ := store.NewCipher(make([]byte, 32))
	b2, _ := wrongKey2.Encrypt(plain)
	if _, err := wrongKey.Decrypt(b2); err == nil {
		t.Fatal("expected decrypt failure with wrong key")
	}
}
