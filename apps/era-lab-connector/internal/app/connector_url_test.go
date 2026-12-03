package app

import (
	"testing"

	"era/lab-connector/internal/core/appconfig"
)

func TestAPIBaseOverrideAndCache(t *testing.T) {
	s := &ConnectorService{
		settings: appconfig.Settings{
			ERA: appconfig.ERASettings{
				APIURL: "https://clinic.example.test",
			},
		},
	}
	if got := s.apiBase(); got != "https://clinic.example.test" {
		t.Fatalf("apiBase=%q", got)
	}
	s.settings.ERA.APIURL = ""
	s.settings.ERA.CachedAPIURL = "https://cached.example.test"
	if got := s.apiBase(); got != "https://cached.example.test" {
		t.Fatalf("cached=%q", got)
	}
	if _, msg := s.APIBaseOrError(); msg != apiURLUnsetMsg {
		s.settings.ERA.CachedAPIURL = ""
		if _, msg := s.APIBaseOrError(); msg != apiURLUnsetMsg {
			t.Fatalf("msg=%q", msg)
		}
	}
}
