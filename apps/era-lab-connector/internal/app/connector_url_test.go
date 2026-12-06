package app

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"era/lab-connector/internal/core/appconfig"
)

func TestResolveClinicURLForOrgCode_HappyPath(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/connector/resolve" {
			t.Fatalf("path %s", r.URL.Path)
		}
		if r.URL.Query().Get("orgCode") != "178209" {
			t.Fatalf("orgCode %s", r.URL.Query().Get("orgCode"))
		}
		if r.Header.Get("Authorization") != "" {
			t.Fatal("must not send bearer")
		}
		_ = json.NewEncoder(w).Encode(map[string]string{"baseUrl": "https://clinic.example.test"})
	}))
	defer srv.Close()

	s := &ConnectorService{settings: appconfig.DefaultSettings()}
	s.settings.ERA.ControlPlaneURL = srv.URL
	res := s.ResolveClinicURLForOrgCode("178209")
	if !res.OK {
		t.Fatalf("resolve: %+v", res)
	}
	if res.Message != "https://clinic.example.test" {
		t.Fatalf("base %q", res.Message)
	}
	if s.settings.ERA.CachedAPIURL != "https://clinic.example.test" {
		t.Fatalf("cache %q", s.settings.ERA.CachedAPIURL)
	}
}

func TestResolveClinicURLForOrgCode_NotFound(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte(`{"message":"not found"}`))
	}))
	defer srv.Close()
	s := &ConnectorService{settings: appconfig.DefaultSettings()}
	s.settings.ERA.ControlPlaneURL = srv.URL
	res := s.ResolveClinicURLForOrgCode("000001")
	if res.OK {
		t.Fatal("expected failure")
	}
}

func TestDefaultControlPlaneURL_PlatformNotClinic(t *testing.T) {
	if DefaultControlPlaneURL != "https://api.era-365.online" {
		t.Fatalf("unexpected default %s", DefaultControlPlaneURL)
	}
	s := &ConnectorService{settings: appconfig.DefaultSettings()}
	if s.controlPlaneBase() != DefaultControlPlaneURL {
		t.Fatalf("got %s", s.controlPlaneBase())
	}
}
