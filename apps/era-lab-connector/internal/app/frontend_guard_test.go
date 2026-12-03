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
