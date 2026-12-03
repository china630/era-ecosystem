package eraapi_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"era/lab-connector/internal/core/eraapi"
)

func TestPostRawResultsStaff(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/lis/raw-results" || r.Method != http.MethodPost {
			t.Fatalf("path=%s", r.URL.Path)
		}
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body["schema"] != "raw-results" {
			t.Fatalf("schema")
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"accepted": 1, "duplicates": 0, "ids": []string{"x"}})
	}))
	defer srv.Close()
	c := eraapi.NewStaffClient(srv.URL, "jwt.test")
	out, err := c.PostRawResults(context.Background(), map[string]any{"schema": "raw-results", "lines": []any{map[string]any{"deviceCode": "HGB", "valueRaw": "12.1"}}})
	if err != nil || out == nil || out.Accepted != 1 {
		t.Fatalf("%v %+v", err, out)
	}
}
