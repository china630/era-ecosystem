package sync

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"
)

type Client struct {
	BaseURL   string
	Token     string
	HTTP      *http.Client
	Connector string
}

func NewClient(base, token, connectorID string) *Client {
	return &Client{
		BaseURL:   stringsTrimRightSlash(base),
		Token:     token,
		Connector: connectorID,
		HTTP:      &http.Client{Timeout: 30 * time.Second},
	}
}

func stringsTrimRightSlash(s string) string {
	for len(s) > 0 && s[len(s)-1] == '/' {
		s = s[:len(s)-1]
	}
	return s
}

func (c *Client) sign(body []byte, ts string) string {
	mac := hmac.New(sha256.New, []byte(c.Token))
	mac.Write([]byte(ts))
	mac.Write(body)
	return "sha256=" + hex.EncodeToString(mac.Sum(nil))
}

func (c *Client) do(ctx context.Context, method, path string, body []byte) (*http.Response, error) {
	ts := strconv.FormatInt(time.Now().UTC().Unix(), 10)
	req, err := http.NewRequestWithContext(ctx, method, c.BaseURL+path, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("X-Era-Timestamp", ts)
	req.Header.Set("Content-Type", "application/json")
	if len(body) > 0 {
		req.Header.Set("X-Era-Signature", c.sign(body, ts))
	}
	return c.HTTP.Do(req)
}

func (c *Client) Heartbeat(ctx context.Context, printer string) error {
	body, _ := json.Marshal(map[string]string{"printer": printer, "connectorId": c.Connector})
	resp, err := c.do(ctx, http.MethodPost, "/api/lis/v1/heartbeat", body)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("heartbeat %d: %s", resp.StatusCode, b)
	}
	return nil
}

func (c *Client) PostResultSet(ctx context.Context, payload any) (int, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return 0, err
	}
	resp, err := c.do(ctx, http.MethodPost, "/api/lis/v1/result-sets", body)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 500 {
		return resp.StatusCode, fmt.Errorf("server %d", resp.StatusCode)
	}
	if resp.StatusCode == http.StatusConflict {
		return resp.StatusCode, fmt.Errorf("duplicate")
	}
	if resp.StatusCode >= 400 && resp.StatusCode != http.StatusRequestTimeout && resp.StatusCode != http.StatusTooManyRequests {
		return resp.StatusCode, fmt.Errorf("permanent %d: %s", resp.StatusCode, b)
	}
	return resp.StatusCode, nil
}
