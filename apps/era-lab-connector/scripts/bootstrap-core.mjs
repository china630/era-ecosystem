import fs from "fs";
import path from "path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "..");

function w(rel, content) {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content.replace(/\r\n/g, "\n"), "utf8");
}

const files = {};

// ---- go.mod deps will be updated separately ----

files["internal/core/paths/paths.go"] = `package paths

import (
	"os"
	"path/filepath"
)

const appName = "EraLabConnector"

// DataRoot returns %LocalAppData%\\EraLabConnector or .\\data when portable.flag is next to exe.
func DataRoot(exeDir string) string {
	if _, err := os.Stat(filepath.Join(exeDir, "portable.flag")); err == nil {
		return filepath.Join(exeDir, "data")
	}
	local, err := os.UserCacheDir()
	if err != nil {
		return filepath.Join(exeDir, "data")
	}
	return filepath.Join(local, appName)
}

func Subdirs(root string) (data, logs, raw, backup, keys string) {
	data = filepath.Join(root, "data")
	logs = filepath.Join(root, "logs")
	raw = filepath.Join(root, "raw")
	backup = filepath.Join(root, "backup")
	keys = filepath.Join(root, "keys")
	return
}

func EnsureLayout(root string) error {
	d, l, r, b, k := Subdirs(root)
	for _, dir := range []string{d, l, r, b, k} {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return err
		}
	}
	return nil
}
`;

files["internal/core/paths/paths_test.go"] = `package paths_test

import (
	"os"
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/paths"
)

func TestPortableFlag(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "portable.flag"), []byte("1"), 0o600); err != nil {
		t.Fatal(err)
	}
	got := paths.DataRoot(dir)
	want := filepath.Join(dir, "data")
	if got != want {
		t.Fatalf("got %q want %q", got, want)
	}
}
`;

files["internal/core/match/luhn.go"] = `package match

import (
	"strconv"
	"strings"
)

// ValidBarcode checks 10-digit Luhn mod 10 specimen barcode.
func ValidBarcode(s string) bool {
	s = strings.TrimSpace(s)
	if len(s) != 10 {
		return false
	}
	for _, c := range s {
		if c < '0' || c > '9' {
			return false
		}
	}
	sum := 0
	alt := false
	for i := len(s) - 1; i >= 0; i-- {
		n, _ := strconv.Atoi(string(s[i]))
		if alt {
			n *= 2
			if n > 9 {
				n -= 9
			}
		}
		sum += n
		alt = !alt
	}
	return sum%10 == 0
}

// LuhnCheckDigit appends check digit to 9-digit payload.
func LuhnCheckDigit(nine string) string {
	if len(nine) != 9 {
		return ""
	}
	for d := 0; d <= 9; d++ {
		candidate := nine + strconv.Itoa(d)
		if ValidBarcode(candidate) {
			return candidate
		}
	}
	return ""
}

// NormalizeBarcode tries barcode then deviceSampleId when Luhn fails.
func NormalizeBarcode(barcode, deviceSampleID string) (string, bool) {
	if ValidBarcode(barcode) {
		return barcode, true
	}
	ds := strings.TrimSpace(deviceSampleID)
	if len(ds) >= 9 && len(ds) <= 10 {
		if len(ds) == 9 {
			ds = LuhnCheckDigit(ds)
		}
		if ValidBarcode(ds) {
			return ds, true
		}
	}
	return barcode, false
}
`;

files["internal/core/match/luhn_test.go"] = `package match_test

import (
	"testing"

	"era/lab-connector/internal/core/match"
)

func TestLuhnBarcode(t *testing.T) {
	b := match.LuhnCheckDigit("000012345")
	if !match.ValidBarcode(b) {
		t.Fatalf("invalid luhn %q", b)
	}
	if match.ValidBarcode("0000123450") {
		t.Fatal("bad check digit should fail")
	}
	got, ok := match.NormalizeBarcode("bad", "000012345")
	if !ok || got != b {
		t.Fatalf("normalize got %q ok=%v", got, ok)
	}
}
`;

files["internal/core/match/match.go"] = `package match

import (
	"context"
	"strings"
	"time"
)

type WorklistEntry struct {
	Barcode       string
	SpecimenID    string
	ContainerType string
	LabOrderID    string
	OrderStatus   string
	Rejected      bool
	UpdatedAt     time.Time
}

type WorklistCache interface {
	Get(barcode string) (WorklistEntry, bool)
	Upsert(entries []WorklistEntry)
}

type OnlineLookup func(ctx context.Context, barcode string) (WorklistEntry, bool, error)

type Result int

const (
	Matched Result = iota
	Unmatched
)

type Matcher struct {
	Cache  WorklistCache
	Online OnlineLookup
}

func (m *Matcher) Match(ctx context.Context, barcode, deviceSampleID string) (string, Result, WorklistEntry) {
	code, ok := NormalizeBarcode(barcode, deviceSampleID)
	if !ok {
		return barcode, Unmatched, WorklistEntry{}
	}
	if m.Cache != nil {
		if e, hit := m.Cache.Get(code); hit {
			if e.Rejected || strings.EqualFold(e.OrderStatus, "CANCELLED") {
				return code, Unmatched, e
			}
			return code, Matched, e
		}
	}
	if m.Online != nil {
		ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
		defer cancel()
		if e, hit, err := m.Online(ctx, code); err == nil && hit {
			return code, Matched, e
		}
	}
	return code, Unmatched, WorklistEntry{}
}
`;

files["internal/core/match/match_test.go"] = `package match_test

import (
	"context"
	"testing"
	"time"

	"era/lab-connector/internal/core/match"
)

type memCache struct{ m map[string]match.WorklistEntry }

func (c *memCache) Get(b string) (match.WorklistEntry, bool) {
	e, ok := c.m[b]
	return e, ok
}
func (c *memCache) Upsert(es []match.WorklistEntry) {
	if c.m == nil {
		c.m = map[string]match.WorklistEntry{}
	}
	for _, e := range es {
		c.m[e.Barcode] = e
	}
}

func TestMatcherCacheHit(t *testing.T) {
	b := match.LuhnCheckDigit("000000001")
	c := &memCache{m: map[string]match.WorklistEntry{b: {Barcode: b, LabOrderID: "o1"}}}
	m := &match.Matcher{Cache: c}
	code, res, _ := m.Match(context.Background(), b, "")
	if res != match.Matched || code != b {
		t.Fatalf("got %v %v", code, res)
	}
}

func TestMatcherRejected(t *testing.T) {
	b := match.LuhnCheckDigit("000000002")
	c := &memCache{m: map[string]match.WorklistEntry{b: {Barcode: b, Rejected: true, UpdatedAt: time.Now()}}}
	m := &match.Matcher{Cache: c}
	_, res, _ := m.Match(context.Background(), b, "")
	if res != match.Unmatched {
		t.Fatal("rejected specimen should not match")
	}
}
`;

for (const [rel, content] of Object.entries(files)) {
  w(rel, content);
}

console.log("wrote", Object.keys(files).length, "bootstrap files (batch 1)");