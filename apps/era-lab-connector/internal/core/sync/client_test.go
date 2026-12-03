package sync_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"era/lab-connector/internal/core/sync"
)

func TestSyncIntegration(t *testing.T) {
	var delivered int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/lis/v1/result-sets":
			var body map[string]any
			_ = json.NewDecoder(r.Body).Decode(&body)
			atomic.AddInt32(&delivered, 1)
			if r.Header.Get("X-Era-Signature") == "" {
				w.WriteHeader(401)
				return
			}
			w.WriteHeader(204)
		case "/api/lis/v1/heartbeat":
			w.WriteHeader(204)
		default:
			w.WriteHeader(404)
		}
	}))
	defer srv.Close()
	c := sync.NewClient(srv.URL, "lisc_testtoken", "conn1")
	if err := c.Heartbeat(context.Background(), "Xprinter"); err != nil {
		t.Fatal(err)
	}
	code, err := c.PostResultSet(context.Background(), map[string]string{"barcode": "0000123455"})
	if err != nil || code >= 300 {
		t.Fatal(code, err)
	}
	if atomic.LoadInt32(&delivered) != 1 {
		t.Fatal("not delivered")
	}
}
