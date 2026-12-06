package eraapi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const UserAgent = "ERA-Lab-Connector/0.4.5"

type Options struct {
	BaseURL   string
	HTTP      *http.Client
	UserAgent string
}

func normalizeBase(base string) string {
	base = strings.TrimSpace(base)
	base = strings.TrimRight(base, "/")
	return base
}

func ValidateAPIURL(raw string, allowHTTPLocal bool) error {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme == "" || u.Host == "" {
		return fmt.Errorf("invalid api url")
	}
	host := strings.ToLower(u.Hostname())
	switch strings.ToLower(u.Scheme) {
	case "https":
		return nil
	case "http":
		if allowHTTPLocal && (host == "localhost" || host == "127.0.0.1") {
			return nil
		}
		return fmt.Errorf("http only allowed for localhost in service mode")
	default:
		return fmt.Errorf("unsupported scheme")
	}
}

func defaultHTTP() *http.Client {
	return &http.Client{Timeout: 15 * time.Second}
}

func decodeJSON(resp *http.Response, dest any) error {
	defer resp.Body.Close()
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}
	if dest == nil {
		return nil
	}
	if len(b) == 0 {
		return nil
	}
	return json.Unmarshal(b, dest)
}

func readBody(resp *http.Response) []byte {
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return b
}

func mapStatusError(status int, body []byte) error {
	text := strings.TrimSpace(string(body))
	switch status {
	case http.StatusUnauthorized:
		if strings.Contains(text, "REVOKED") {
			return ErrRevoked
		}
		return ErrUnauthorized
	case http.StatusForbidden:
		return ErrForbidden
	case http.StatusBadRequest, http.StatusConflict, http.StatusUnprocessableEntity:
		code := ""
		var m map[string]any
		if json.Unmarshal(body, &m) == nil {
			if c, ok := m["code"].(string); ok {
				code = c
			}
			if e, ok := m["error"].(string); ok && e == "REVOKED" {
				return ErrRevoked
			}
		}
		return &GateError{Status: status, Body: text, Code: code}
	default:
		if status >= 500 {
			return fmt.Errorf("%w: %d %s", ErrNetwork, status, text)
		}
		return &GateError{Status: status, Body: text}
	}
}

func doJSON(ctx context.Context, httpc *http.Client, method, fullURL string, headers map[string]string, payload any, dest any) error {
	var body []byte
	var err error
	if payload != nil {
		body, err = json.Marshal(payload)
		if err != nil {
			return err
		}
	}
	req, err := http.NewRequestWithContext(ctx, method, fullURL, bytes.NewReader(body))
	if err != nil {
		return err
	}
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("User-Agent", UserAgent)
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	resp, err := httpc.Do(req)
	if err != nil {
		return fmt.Errorf("%w: %v", ErrNetwork, err)
	}
	if resp.StatusCode >= 400 {
		return mapStatusError(resp.StatusCode, readBody(resp))
	}
	return decodeJSON(resp, dest)
}
