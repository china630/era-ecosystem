package app

import (
	"path/filepath"
	"testing"

	"era/lab-connector/internal/core/appconfig"
)

func TestSetLanguagePersistsSettings(t *testing.T) {
	dir := t.TempDir()
	s := &ConnectorService{
		exeDir:   dir,
		lang:     "az",
		settings: appconfig.DefaultSettings(),
	}
	s.settings.Language = "az"
	if err := appconfig.Save(filepath.Join(dir, "settings.yaml"), s.settings); err != nil {
		t.Fatal(err)
	}
	if !s.SetLanguage("ru") {
		t.Fatal("SetLanguage ru")
	}
	got, err := appconfig.Load(filepath.Join(dir, "settings.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	if got.Language != "ru" {
		t.Fatalf("persisted language=%q", got.Language)
	}
	if s.GetLanguage() != "ru" {
		t.Fatalf("memory language=%q", s.GetLanguage())
	}
}

func TestSetLanguagePersistsAcrossNewService(t *testing.T) {
	dir := t.TempDir()
	s1 := NewConnectorServiceOpts(Options{DataRoot: dir, ExeDir: dir})
	if !s1.SetLanguage("ru") {
		t.Fatal("SetLanguage ru")
	}
	yamlPath := filepath.Join(dir, "settings.yaml")
	got, err := appconfig.Load(yamlPath)
	if err != nil {
		t.Fatal(err)
	}
	if got.Language != "ru" {
		t.Fatalf("settings.yaml language=%q", got.Language)
	}
	s2 := NewConnectorServiceOpts(Options{DataRoot: dir, ExeDir: dir})
	if s2.GetLanguage() != "ru" {
		t.Fatalf("new service language=%q want ru", s2.GetLanguage())
	}
}
