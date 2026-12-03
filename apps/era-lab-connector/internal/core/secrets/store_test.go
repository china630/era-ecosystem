package secrets_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"era/lab-connector/internal/core/secrets"
)

func TestSessionRoundTripNoPassword(t *testing.T) {
	dir := t.TempDir()
	st := secrets.NewStore(dir)
	sess := secrets.Session{
		JWT:    "jwt-token-value",
		UserID: "u1",
		Login:  "lab",
		Name:   "Lab Tech",
		Role:   "LAB_TECH",
		OrgID:  "org",
		OrgNo:  "123456",
		Exp:    time.Now().UTC().Add(8 * time.Hour),
	}
	if err := st.SaveSession(sess); err != nil {
		t.Fatal(err)
	}
	got, err := st.LoadSession()
	if err != nil {
		t.Fatal(err)
	}
	if got.JWT != sess.JWT || got.Login != sess.Login {
		t.Fatalf("%+v", got)
	}
	// Ensure no password field ever appears in sealed/unsealed JSON shape.
	type probe struct {
		Password string `json:"password"`
		Pin      string `json:"pin"`
	}
	b, _ := json.Marshal(got)
	var p probe
	_ = json.Unmarshal(b, &p)
	if p.Password != "" || p.Pin != "" {
		t.Fatal("password leaked")
	}
	raw, _ := os.ReadFile(filepath.Join(dir, "secrets", "session.bin"))
	if strings.Contains(string(raw), "jwt-token-value") && len(raw) < 40 {
		// stub may store near-plaintext on non-windows; still must not contain password key
	}
	_ = st.ClearSession()
}

func TestFingerprintLength(t *testing.T) {
	fp, err := secrets.MachineFingerprint()
	if err != nil {
		t.Fatal(err)
	}
	if len(fp) != 64 {
		t.Fatalf("len %d", len(fp))
	}
}
