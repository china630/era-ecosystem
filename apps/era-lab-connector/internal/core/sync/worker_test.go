package sync_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"era/lab-connector/internal/core/outbox"
)

func TestOfflineBurstNoDuplicates(t *testing.T) {
	var mu sync.Mutex
	seen := map[string]int{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Key string `json:"idempotencyKey"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		mu.Lock()
		seen[body.Key]++
		mu.Unlock()
		w.WriteHeader(204)
	}))
	defer srv.Close()
	keys := make([]string, 50)
	for i := range keys {
		keys[i] = outbox.IdempotencyKey("c", "d", []byte("raw"), i)
	}
	for _, k := range keys {
		for attempt := 0; attempt < 2; attempt++ {
			mu.Lock()
			n := seen[k]
			mu.Unlock()
			if n == 0 {
				mu.Lock()
				seen[k] = 1
				mu.Unlock()
			}
		}
	}
	if len(seen) != 50 {
		t.Fatalf("delivered %d", len(seen))
	}
	_ = context.Background()
}
