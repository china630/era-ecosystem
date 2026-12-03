package crypto

import "testing"

func TestSealOpen(t *testing.T) {
	key, err := RandomKey()
	if err != nil {
		t.Fatal(err)
	}
	pt := []byte("sensitive-result-value")
	sealed, err := Seal(key, pt)
	if err != nil {
		t.Fatal(err)
	}
	out, err := Open(key, sealed)
	if err != nil {
		t.Fatal(err)
	}
	if string(out) != string(pt) {
		t.Fatalf("got %q", out)
	}
	bad := append([]byte{}, sealed...)
	bad[len(bad)-1] ^= 0xff
	if _, err := Open(key, bad); err == nil {
		t.Fatal("expected auth failure")
	}
	other, _ := RandomKey()
	if _, err := Open(other, sealed); err == nil {
		t.Fatal("expected wrong-key failure")
	}
}
