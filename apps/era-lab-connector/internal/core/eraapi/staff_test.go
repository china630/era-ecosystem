package eraapi_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"era/lab-connector/internal/core/eraapi"
)

func TestStaffLoginAndUnauthorized(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/api/auth/login":
			var body map[string]string
			_ = json.NewDecoder(r.Body).Decode(&body)
			if body["password"] != "ok" {
				http.Error(w, `{"error":"Invalid credentials"}`, http.StatusUnauthorized)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"user":  map[string]string{"id": "u1", "login": "lab", "fullName": "Lab", "role": "LAB_TECH", "organizationId": "org"},
				"token": "jwt.aaa.bbb",
			})
		case r.URL.Path == "/api/auth/me":
			if r.Header.Get("Authorization") == "" {
				http.Error(w, "no", 401)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "u1", "login": "lab", "permissions": []string{"api:lab_orders"}})
		case r.URL.Path == "/api/auth/session/refresh-permissions":
			w.Header().Set("Set-Cookie", "era_session=jwt.refreshed.ccc; Path=/; HttpOnly")
			_ = json.NewEncoder(w).Encode(map[string]any{"ok": true})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	c := eraapi.NewStaffClient(srv.URL, "")
	_, err := c.Login(context.Background(), "lab", "bad", "123456")
	if err != eraapi.ErrUnauthorized {
		t.Fatalf("want unauthorized got %v", err)
	}
	res, err := c.Login(context.Background(), "lab", "ok", "123456")
	if err != nil || res.Token == "" {
		t.Fatal(err)
	}
	tok, err := c.RefreshSession(context.Background())
	if err != nil || !strings.Contains(tok, "refreshed") {
		t.Fatalf("%v %s", err, tok)
	}
}

func TestMachineHMACUsesBodyOnly(t *testing.T) {
	var gotSig, gotTS string
	var gotBody []byte
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotSig = r.Header.Get("X-Era-Signature")
		gotTS = r.Header.Get("X-Era-Timestamp")
		gotBody, _ = json.Marshal(map[string]int{"a": 1})
		if r.Method == http.MethodPost {
			buf := make([]byte, 64)
			n, _ := r.Body.Read(buf)
			gotBody = buf[:n]
		}
		w.WriteHeader(200)
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))
	defer srv.Close()
	c := eraapi.NewMachineClient(srv.URL, "lisc_test")
	_, _ = c.PostResultSet(context.Background(), map[string]int{"a": 1})
	want := eraapi.SignBodyHMAC("lisc_test", []byte(`{"a":1}`))
	if gotSig != want {
		t.Fatalf("sig %s want %s body=%s", gotSig, want, gotBody)
	}
	if len(gotTS) < 12 { // ms timestamp
		t.Fatalf("ts should be ms: %s", gotTS)
	}
}
