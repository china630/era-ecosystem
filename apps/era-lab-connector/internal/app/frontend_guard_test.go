package app

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

func TestFrontendNoNakedButtonsOrCheckboxes(t *testing.T) {
	root := filepath.Join("..", "..", "frontend", "src")
	var bad []string
	allow := map[string]bool{
		"ui/Button.tsx":   true,
		"ui/Checkbox.tsx": true,
		// Shell chrome uses native <button> to avoid era-btn label gap on accelerators.
		"shell/MenuBar.tsx":   true,
		"shell/StatusBar.tsx": true,
		"shell/ShellTabs.tsx": true,
		// Dialog chrome: × close + focus trap targets.
		"dialogs/DialogFrame.tsx": true,
	}
	_ = filepath.Walk(root, func(path string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() {
			return err
		}
		if !strings.HasSuffix(path, ".tsx") {
			return nil
		}
		rel, _ := filepath.Rel(root, path)
		rel = filepath.ToSlash(rel)
		if strings.HasPrefix(rel, "ui/") && !allow[rel] {
			// other ui files must not use raw controls either
		}
		if allow[rel] {
			return nil
		}
		b, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		text := string(b)
		if regexp.MustCompile(`<button[\s>/]`).MatchString(text) {
			bad = append(bad, rel+": <button")
		}
		if regexp.MustCompile(`type\s*=\s*["']checkbox["']`).MatchString(text) {
			bad = append(bad, rel+": checkbox input")
		}
		return nil
	})
	if len(bad) > 0 {
		t.Fatalf("forbidden naked controls:\n%s", strings.Join(bad, "\n"))
	}
}

// TestFrontendNoEmptySetDialog fails when App.tsx setDialog('id') has no matching
// dialog === 'id' open= gate (empty click / stub dialog).
func TestFrontendNoEmptySetDialog(t *testing.T) {
	appPath := filepath.Join("..", "..", "frontend", "src", "App.tsx")
	b, err := os.ReadFile(appPath)
	if err != nil {
		t.Fatal(err)
	}
	src := string(b)

	openRe := regexp.MustCompile(`dialog\s*===\s*['"]([^'"]+)['"]`)
	setRe := regexp.MustCompile(`setDialog\(\s*['"]([^'"]+)['"]\s*\)`)
	openIds := map[string]bool{}
	for _, m := range openRe.FindAllStringSubmatch(src, -1) {
		openIds[m[1]] = true
	}
	var missing []string
	for _, m := range setRe.FindAllStringSubmatch(src, -1) {
		id := m[1]
		if id == "null" {
			continue
		}
		if !openIds[id] {
			missing = append(missing, id)
		}
	}
	if regexp.MustCompile(`setDialog\(\s*id\s*\)`).MatchString(src) {
		if !strings.Contains(src, "isOpenDialogId") && !strings.Contains(src, "OPEN_DIALOG_SET") {
			t.Fatal("bare setDialog(id) without OPEN_DIALOG allowlist")
		}
	}
	if len(missing) > 0 {
		t.Fatalf("setDialog without DialogFrame open=: %s", strings.Join(missing, ", "))
	}
}
