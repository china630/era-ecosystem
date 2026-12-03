package eraapi_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"era/lab-connector/internal/core/eraapi"
)

func TestRegisterAndMeClaimToken(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") == "" {
			http.Error(w, "auth", 401)
			return
		}
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/api/lis/connectors/register":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"connectorId": "c-reg",
				"status":      "PENDING",
			})
		case r.Method == http.MethodGet && r.URL.Path == "/api/lis/connectors/me":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"connectorId": "c-reg",
				"status":      "ACTIVE",
				"token":       "lisc_once",
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	c := eraapi.NewStaffClient(srv.URL, "jwt")
	reg, err := c.RegisterConnector(context.Background(), eraapi.ConnectorRegisterBody{
		InstallID:          "550e8400-e29b-41d4-a716-446655440000",
		MachineFingerprint: "abcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcdabcd",
		Hostname:           "lab-pc",
		AppVersion:         "0.3.1",
	})
	if err != nil || reg.Status != "PENDING" {
		t.Fatalf("register: %v %+v", err, reg)
	}
	me, err := c.ConnectorMe(context.Background(), "550e8400-e29b-41d4-a716-446655440000")
	if err != nil || me.Token != "lisc_once" || me.Status != "ACTIVE" {
		t.Fatalf("me: %v %+v", err, me)
	}
}

func TestWriteResultsSkippedCodes(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"savedCodes":   []string{"WBC"},
			"skippedCodes": []string{"PCT"},
		})
	}))
	defer srv.Close()
	c := eraapi.NewStaffClient(srv.URL, "jwt")
	out, err := c.WriteResults(context.Background(), "order1", []map[string]any{{"code": "WBC", "value": "5"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(out.SkippedCodes) != 1 || out.SkippedCodes[0] != "PCT" {
		t.Fatalf("skipped %+v", out.SkippedCodes)
	}
}
