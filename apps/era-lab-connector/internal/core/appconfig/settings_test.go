package appconfig_test

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/capture"
)

func TestSettingsRoundTrip(t *testing.T) {
	dir := t.TempDir()
	p := filepath.Join(dir, "settings.yaml")
	s := appconfig.DefaultSettings()
	s.Language = "ru"
	s.Autostart = true
	if err := appconfig.Save(p, s); err != nil {
		t.Fatal(err)
	}
	got, err := appconfig.Load(p)
	if err != nil || got.Language != "ru" || !got.Autostart {
		t.Fatalf("%+v %v", got, err)
	}
}

func TestNormalizeTrimsApiURL(t *testing.T) {
	s := appconfig.DefaultSettings()
	s.ERA.APIURL = "  https://clinic.era-365.online/  "
	appconfig.Normalize(&s)
	if s.ERA.APIURL != "https://clinic.era-365.online/" {
		t.Fatalf("apiUrl not trimmed: %q", s.ERA.APIURL)
	}
	if errs := appconfig.Validate(s, capture.DefaultConfig()); len(errs) != 0 {
		t.Fatalf("unexpected validate errors: %+v", errs)
	}
}

func TestValidateAndOldCapture(t *testing.T) {
	s := appconfig.DefaultSettings()
	cfg := capture.DefaultConfig()
	if errs := appconfig.Validate(s, cfg); len(errs) != 0 {
		t.Fatalf("%+v", errs)
	}
	s.Timezone = "Not/AZone"
	if errs := appconfig.Validate(s, cfg); len(errs) == 0 {
		t.Fatal("expected timezone error")
	}
	bad := cfg
	bad.Listeners = append(bad.Listeners, cfg.Listeners[0])
	bad.Listeners[len(bad.Listeners)-1].Name = "dup-name"
	// force port conflict on tcp
	bad.Listeners[len(bad.Listeners)-1].Name = "other"
	bad.Listeners[len(bad.Listeners)-1].Addr = cfg.Listeners[0].Addr
	s = appconfig.DefaultSettings()
	if errs := appconfig.Validate(s, bad); len(errs) == 0 {
		t.Fatal("expected port conflict")
	}

	// old capture yaml without new keys
	dir := t.TempDir()
	old := filepath.Join(dir, "capture.yaml")
	content := "listeners:\n  - name: mindray-hl7\n    device: mindray\n    transport: tcp-server\n    addr: \"0.0.0.0:7118\"\n    allow: [\"127.0.0.1\"]\n    ack: \"\"\n"
	if err := os.WriteFile(old, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	loaded, err := capture.LoadConfig(old)
	if err != nil {
		t.Fatal(err)
	}
	if loaded.Listeners[0].Ack == "" {
		t.Fatal("defaults not applied")
	}
}
