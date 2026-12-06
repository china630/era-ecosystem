package appconfig

import (
	"fmt"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/servicepin"

	"gopkg.in/yaml.v3"
)

type ERASettings struct {
	Enabled bool   `yaml:"enabled" json:"enabled"`
	APIURL  string `yaml:"apiUrl" json:"apiUrl"`
	// CachedAPIURL: last good clinic base URL (no secrets).
	CachedAPIURL string `yaml:"cachedApiUrl,omitempty" json:"cachedApiUrl,omitempty"`
	// ControlPlaneURL: orchestrator base for GET /v1/connector/resolve (optional; platform default applied when empty).
	ControlPlaneURL string `yaml:"controlPlaneUrl,omitempty" json:"controlPlaneUrl,omitempty"`
	OrgNo           string `yaml:"orgNo" json:"orgNo"`
	Login           string `yaml:"login" json:"login"`
	// ExactMatchOnly: auto-send only when order match is unambiguous (default true).
	ExactMatchOnly bool `yaml:"exactMatchOnly" json:"exactMatchOnly"`
}

type IDRule struct {
	Digits       int  `yaml:"digits" json:"digits"`
	AcceptPrefix bool `yaml:"acceptPrefix" json:"acceptPrefix"`
}

type Paths struct {
	DataDir   string `yaml:"dataDir" json:"dataDir"`
	LogDir    string `yaml:"logDir" json:"logDir"`
	ExportDir string `yaml:"exportDir" json:"exportDir"`
}

type Service struct {
	// ServicePIN stores "bcrypt:$2a$..." only — never plaintext.
	ServicePIN string `yaml:"servicePin" json:"servicePin"`
	// AdminPINHash is legacy; migrated into ServicePIN on load.
	AdminPINHash string `yaml:"adminPinHash,omitempty" json:"adminPinHash,omitempty"`
}

type Settings struct {
	Version        int            `yaml:"version" json:"version"`
	Language       string         `yaml:"language" json:"language"`
	Timezone       string         `yaml:"timezone" json:"timezone"`
	Autostart      bool           `yaml:"autostart" json:"autostart"`
	StartMinimized bool           `yaml:"startMinimized" json:"startMinimized"`
	ERA            ERASettings    `yaml:"era" json:"era"`
	IDRule         IDRule         `yaml:"idRule" json:"idRule"`
	Paths          Paths          `yaml:"paths" json:"paths"`
	Service        Service        `yaml:"service" json:"service"`
	ListPageSize   int            `yaml:"listPageSize" json:"listPageSize"`
	Extra          map[string]any `yaml:"-" json:"-"`
}

type FieldError struct {
	Path   string `json:"path"`
	Code   string `json:"code"`
	Params string `json:"params,omitempty"`
}

func DefaultSettings() Settings {
	return Settings{
		Version:   1,
		Language:  "az",
		Timezone:  "Asia/Baku",
		Autostart: true,
		ERA: ERASettings{
			Enabled:         false,
			ExactMatchOnly:  true,
			ControlPlaneURL: "https://api.era-365.online",
		},
		IDRule:       IDRule{Digits: 6, AcceptPrefix: true},
		ListPageSize: 25,
	}
}

func Load(path string) (Settings, error) {
	s := DefaultSettings()
	b, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return s, nil
		}
		return s, err
	}
	if err := yaml.Unmarshal(b, &s); err != nil {
		return s, err
	}
	normalizeSettings(&s)
	return s, nil
}

// Normalize trims ERA URLs/ids and fills defaults (safe to call before Validate/Save).
func Normalize(s *Settings) {
	normalizeSettings(s)
}

func normalizeSettings(s *Settings) {
	if s.Version == 0 {
		s.Version = 1
	}
	if s.Language == "" {
		s.Language = "az"
	}
	if s.Timezone == "" {
		s.Timezone = "Asia/Baku"
	}
	if s.IDRule.Digits == 0 {
		s.IDRule.Digits = 6
		s.IDRule.AcceptPrefix = true
	}
	if s.ListPageSize == 0 {
		s.ListPageSize = 25
	}
	s.ERA.APIURL = strings.TrimSpace(s.ERA.APIURL)
	s.ERA.CachedAPIURL = strings.TrimSpace(s.ERA.CachedAPIURL)
	s.ERA.ControlPlaneURL = strings.TrimSpace(s.ERA.ControlPlaneURL)
	if s.ERA.ControlPlaneURL == "" {
		s.ERA.ControlPlaneURL = "https://api.era-365.online"
	}
	s.ERA.OrgNo = strings.TrimSpace(s.ERA.OrgNo)
	s.ERA.Login = strings.TrimSpace(s.ERA.Login)
	// Prefer servicePin; fall back to legacy adminPinHash once.
	if s.Service.ServicePIN == "" && s.Service.AdminPINHash != "" {
		s.Service.ServicePIN = s.Service.AdminPINHash
		s.Service.AdminPINHash = ""
	}
}

// HasServicePIN reports whether a PIN is configured (hash present).
func (s Settings) HasServicePIN() bool {
	return strings.TrimSpace(s.Service.ServicePIN) != ""
}

// LoadAndMigratePIN loads settings and migrates plain: servicePin to bcrypt,
// atomically rewriting settings.yaml (with backup) when migration occurs.
func LoadAndMigratePIN(path string) (Settings, error) {
	s, err := Load(path)
	if err != nil {
		return s, err
	}
	if _, err := os.Stat(path); os.IsNotExist(err) {
		return s, nil
	}
	newPIN, migrated, err := servicepin.MigratePlainIfNeeded(s.Service.ServicePIN)
	if err != nil {
		return s, fmt.Errorf("servicePin migrate: %w", err)
	}
	changed := migrated
	if migrated {
		s.Service.ServicePIN = newPIN
	}
	if s.Service.AdminPINHash != "" {
		s.Service.AdminPINHash = ""
		changed = true
	}
	if b, rerr := os.ReadFile(path); rerr == nil {
		body := string(b)
		if strings.Contains(body, "plain:") || strings.Contains(body, "adminPinHash:") {
			changed = true
		}
	}
	if changed {
		if err := Save(path, s); err != nil {
			return s, err
		}
	}
	return s, nil
}

func Save(path string, s Settings) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	if _, err := os.Stat(path); err == nil {
		bak := path + ".bak-" + time.Now().Format("20060102-150405")
		_ = copyFile(path, bak)
		pruneBackups(filepath.Dir(path), filepath.Base(path)+".bak-", 5)
	}
	b, err := yaml.Marshal(&s)
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func copyFile(src, dst string) error {
	b, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	return os.WriteFile(dst, b, 0o600)
}

func pruneBackups(dir, prefix string, keep int) {
	ents, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	var names []string
	for _, e := range ents {
		if strings.HasPrefix(e.Name(), prefix) {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)
	for len(names) > keep {
		_ = os.Remove(filepath.Join(dir, names[0]))
		names = names[1:]
	}
}

var reName = regexp.MustCompile(`^[a-z0-9-]{1,40}$`)

func Validate(s Settings, cfg capture.Config) []FieldError {
	var errs []FieldError
	switch s.Language {
	case "az", "ru", "en":
	default:
		errs = append(errs, FieldError{Path: "language", Code: "invalid_language"})
	}
	if _, err := time.LoadLocation(s.Timezone); err != nil {
		errs = append(errs, FieldError{Path: "timezone", Code: "invalid_timezone", Params: s.Timezone})
	}
	if s.IDRule.Digits < 4 || s.IDRule.Digits > 12 {
		errs = append(errs, FieldError{Path: "idRule.digits", Code: "digits_range"})
	}
	if s.ListPageSize != 25 && s.ListPageSize != 50 && s.ListPageSize != 100 {
		errs = append(errs, FieldError{Path: "listPageSize", Code: "page_size"})
	}
	apiURL := strings.TrimSpace(s.ERA.APIURL)
	if apiURL != "" {
		u, err := url.Parse(apiURL)
		if err != nil || (u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
			errs = append(errs, FieldError{Path: "era.apiUrl", Code: "invalid_api_url"})
		}
	}
	for _, p := range []struct{ path, dir string }{
		{"paths.dataDir", s.Paths.DataDir},
		{"paths.logDir", s.Paths.LogDir},
		{"paths.exportDir", s.Paths.ExportDir},
	} {
		if p.dir == "" {
			continue
		}
		if err := ensureWritable(p.dir); err != nil {
			errs = append(errs, FieldError{Path: p.path, Code: "path_not_writable", Params: err.Error()})
		}
	}
	seen := map[string]bool{}
	ports := map[string]string{} // transport|port -> name
	for i, l := range cfg.Listeners {
		base := fmt.Sprintf("listeners[%d]", i)
		if !reName.MatchString(l.Name) {
			errs = append(errs, FieldError{Path: base + ".name", Code: "invalid_name"})
		}
		if seen[l.Name] {
			errs = append(errs, FieldError{Path: base + ".name", Code: "duplicate_name", Params: l.Name})
		}
		seen[l.Name] = true
		switch l.Device {
		case "mindray", "finecare", "mythic", "other":
		default:
			errs = append(errs, FieldError{Path: base + ".device", Code: "invalid_device"})
		}
		switch l.Transport {
		case "tcp-server", "udp-server":
		default:
			errs = append(errs, FieldError{Path: base + ".transport", Code: "invalid_transport"})
		}
		host, portStr, err := net.SplitHostPort(l.Addr)
		if err != nil {
			errs = append(errs, FieldError{Path: base + ".addr", Code: "invalid_addr"})
		} else {
			p, _ := strconv.Atoi(portStr)
			if p < 1 || p > 65535 {
				errs = append(errs, FieldError{Path: base + ".addr", Code: "invalid_port"})
			}
			if host != "" && net.ParseIP(host) == nil && host != "0.0.0.0" && host != "localhost" {
				// allow hostname-like; warn only for empty is ok
			}
			key := l.Transport + "|" + portStr
			if other, ok := ports[key]; ok {
				errs = append(errs, FieldError{Path: base + ".addr", Code: "port_conflict", Params: other})
			}
			ports[key] = l.Name
		}
		for _, a := range l.Allow {
			if _, _, err := net.ParseCIDR(a); err != nil && net.ParseIP(a) == nil {
				errs = append(errs, FieldError{Path: base + ".allow", Code: "invalid_allow", Params: a})
			}
		}
		switch l.Framer {
		case "", "mllp", "bare-hl7", "mythic-c2", "autodetect", "raw":
		default:
			errs = append(errs, FieldError{Path: base + ".framer", Code: "invalid_framer"})
		}
		ack := strings.ToLower(l.Ack)
		switch ack {
		case "", "none", "hl7", "aa", "mythic":
		default:
			errs = append(errs, FieldError{Path: base + ".ack", Code: "invalid_ack"})
		}
		if (ack == "hl7" || ack == "aa") && l.Framer == "mythic-c2" {
			errs = append(errs, FieldError{Path: base + ".ack", Code: "ack_framer_mismatch"})
		}
		if ack == "mythic" && l.Framer != "" && l.Framer != "mythic-c2" && l.Framer != "autodetect" {
			errs = append(errs, FieldError{Path: base + ".ack", Code: "ack_framer_mismatch"})
		}
		switch l.AckFraming {
		case "", "mllp", "none":
		default:
			errs = append(errs, FieldError{Path: base + ".ackFraming", Code: "invalid_ack_framing"})
		}
		switch l.Encoding {
		case "", "latin1", "utf-8":
		default:
			errs = append(errs, FieldError{Path: base + ".encoding", Code: "invalid_encoding"})
		}
		if l.IdleMs != 0 && (l.IdleMs < 100 || l.IdleMs > 60000) {
			errs = append(errs, FieldError{Path: base + ".idleMs", Code: "idle_ms_range"})
		}
		if l.MaxFrameBytes != 0 && (l.MaxFrameBytes < 1024 || l.MaxFrameBytes > 4194304) {
			errs = append(errs, FieldError{Path: base + ".maxFrameBytes", Code: "max_frame_range"})
		}
		if l.ConnIdleSec != 0 && (l.ConnIdleSec < 5 || l.ConnIdleSec > 3600) {
			errs = append(errs, FieldError{Path: base + ".connIdleSec", Code: "conn_idle_range"})
		}
	}
	return errs
}

func ensureWritable(dir string) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	tmp := filepath.Join(dir, ".write-test")
	if err := os.WriteFile(tmp, []byte("1"), 0o600); err != nil {
		return err
	}
	return os.Remove(tmp)
}

// ProbePort tries Listen then Close; returns error if bind fails.
func ProbePort(network, addr string) error {
	ln, err := net.Listen(network, addr)
	if err != nil {
		return err
	}
	return ln.Close()
}

// BackupCaptureOnFirstSave creates capture.yaml.bak-* once when capture is first rewritten.
func BackupCaptureOnFirstSave(capturePath string) {
	if _, err := os.Stat(capturePath); err != nil {
		return
	}
	bak := capturePath + ".bak-" + time.Now().Format("20060102-150405")
	_ = copyFile(capturePath, bak)
	pruneBackups(filepath.Dir(capturePath), filepath.Base(capturePath)+".bak-", 5)
}

func SaveCapture(path string, cfg capture.Config, firstWrite bool) error {
	if firstWrite {
		BackupCaptureOnFirstSave(path)
	}
	b, err := yaml.Marshal(&cfg)
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}
