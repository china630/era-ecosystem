package barcode

import "testing"

func TestFormat10Example(t *testing.T) {
	// Spec example: 000012345 -> 0000123455
	got, err := Format10(12345)
	if err != nil {
		t.Fatal(err)
	}
	if got != "0000123455" {
		t.Fatalf("got %s", got)
	}
	if !Valid10(got) {
		t.Fatal("expected valid")
	}
	if Valid10("0000123456") {
		t.Fatal("bad check digit should fail")
	}
}
