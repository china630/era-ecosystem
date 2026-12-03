package staff_test

import (
	"testing"

	"era/lab-connector/internal/core/staff"
)

type mem struct {
	u  staff.CachedUser
	ok bool
}

func (m *mem) Get(h string) (staff.CachedUser, bool) {
	if m.ok && m.u.LoginHash == h {
		return m.u, true
	}
	return staff.CachedUser{}, false
}

func TestOfflinePIN(t *testing.T) {
	login := "tech@era.test"
	lh := staff.HashLogin(login)
	pin := "1234"
	stored := staff.HashPIN(pin, nil)
	v := &staff.Verifier{Cache: &mem{u: staff.CachedUser{LoginHash: lh, PINPBKDF2: stored}, ok: true}}
	u, err := v.Verify(login, pin)
	if err != nil || !u.VerifiedOffline {
		t.Fatal(err, u)
	}
	if _, err := v.Verify(login, "9999"); err == nil {
		t.Fatal("bad pin")
	}
}
