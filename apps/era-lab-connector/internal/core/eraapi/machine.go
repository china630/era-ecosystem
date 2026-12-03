package eraapi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"time"
)

type MachineClient struct {
	BaseURL string
	Token   string
	HTTP    *http.Client
}

func NewMachineClient(base, token string) *MachineClient {
	return &MachineClient{
		BaseURL: normalizeBase(base),
		Token:   token,
		HTTP:    defaultHTTP(),
	}
}

func (c *MachineClient) signedDo(ctx context.Context, method, path string, body []byte, etag string, dest any) (string, error) {
	signBody := body
	if signBody == nil {
		signBody = EmptyJSONBody
	}
	ts := strconv.FormatInt(time.Now().UnixMilli(), 10)
	var rdr io.Reader
	if body != nil {
		rdr = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.BaseURL+path, rdr)
	if err != nil {
		return "", err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("X-Era-Timestamp", ts)
	req.Header.Set("X-Era-Signature", SignBodyHMAC(c.Token, signBody))
	req.Header.Set("User-Agent", UserAgent)
	if etag != "" {
		req.Header.Set("If-None-Match", etag)
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return "", fmt.Errorf("%w: %v", ErrNetwork, err)
	}
	newETag := resp.Header.Get("ETag")
	if resp.StatusCode == http.StatusNotModified {
		resp.Body.Close()
		return newETag, nil
	}
	if resp.StatusCode >= 400 {
		return newETag, mapStatusError(resp.StatusCode, readBody(resp))
	}
	if dest == nil {
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
		return newETag, nil
	}
	return newETag, decodeJSON(resp, dest)
}

type PairRequest struct {
	OrgCode            string `json:"orgCode"`
	PairingCode        string `json:"pairingCode"`
	MachineFingerprint string `json:"machineFingerprint"`
	AppVersion         string `json:"appVersion"`
}

type PairResponse struct {
	ConnectorID    string `json:"connectorId"`
	Token          string `json:"token"`
	OrganizationID string `json:"organizationId"`
	Organization   struct {
		ID string `json:"id"`
	} `json:"organization"`
}

func (c *MachineClient) Pair(ctx context.Context, req PairRequest) (*PairResponse, error) {
	body, err := json.Marshal(req)
	if err != nil {
		return nil, err
	}
	// Pair is unauthenticated (no lisc_ yet) — plain POST.
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/api/lis/v1/pair", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("User-Agent", UserAgent)
	resp, err := c.HTTP.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrNetwork, err)
	}
	if resp.StatusCode >= 400 {
		return nil, mapStatusError(resp.StatusCode, readBody(resp))
	}
	var out PairResponse
	if err := decodeJSON(resp, &out); err != nil {
		return nil, err
	}
	if out.Token != "" {
		c.Token = out.Token
	}
	if out.OrganizationID == "" {
		out.OrganizationID = out.Organization.ID
	}
	return &out, nil
}

type ConfigResponse struct {
	ConfigVersion string          `json:"configVersion"`
	Capabilities  []string        `json:"capabilities"`
	Connector     json.RawMessage `json:"connector"`
	Devices       json.RawMessage `json:"devices"`
	Raw           json.RawMessage `json:"-"`
}

func (c *MachineClient) Config(ctx context.Context, etag string) (*ConfigResponse, string, error) {
	var raw json.RawMessage
	newETag, err := c.signedDo(ctx, http.MethodGet, "/api/lis/v1/config", nil, etag, &raw)
	if err != nil {
		return nil, newETag, err
	}
	if len(raw) == 0 {
		return nil, newETag, nil // 304
	}
	var out ConfigResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, newETag, err
	}
	out.Raw = raw
	return &out, newETag, nil
}

func (c *MachineClient) Heartbeat(ctx context.Context, payload any) (json.RawMessage, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	var raw json.RawMessage
	_, err = c.signedDo(ctx, http.MethodPost, "/api/lis/v1/heartbeat", body, "", &raw)
	return raw, err
}

func (c *MachineClient) Worklist(ctx context.Context, since string) (json.RawMessage, error) {
	path := "/api/lis/v1/worklist"
	if since != "" {
		path += "?since=" + url.QueryEscape(since)
	}
	var raw json.RawMessage
	_, err := c.signedDo(ctx, http.MethodGet, path, nil, "", &raw)
	return raw, err
}

func (c *MachineClient) WorklistByBarcode(ctx context.Context, barcode string) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.signedDo(ctx, http.MethodGet, "/api/lis/v1/worklist/by-barcode/"+url.PathEscape(barcode), nil, "", &raw)
	return raw, err
}

func (c *MachineClient) PostResultSet(ctx context.Context, payload any) (json.RawMessage, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	var raw json.RawMessage
	_, err = c.signedDo(ctx, http.MethodPost, "/api/lis/v1/result-sets", body, "", &raw)
	return raw, err
}

func (c *MachineClient) StaffVerify(ctx context.Context, staffLogin, pin string) (json.RawMessage, error) {
	body, err := json.Marshal(map[string]string{"staffLogin": staffLogin, "pin": pin})
	if err != nil {
		return nil, err
	}
	var raw json.RawMessage
	_, err = c.signedDo(ctx, http.MethodPost, "/api/lis/v1/staff/verify", body, "", &raw)
	return raw, err
}

func (c *MachineClient) UpdateCheck(ctx context.Context, version, channel string) (json.RawMessage, error) {
	q := url.Values{}
	q.Set("version", version)
	if channel != "" {
		q.Set("channel", channel)
	}
	var raw json.RawMessage
	_, err := c.signedDo(ctx, http.MethodGet, "/api/lis/v1/update/check?"+q.Encode(), nil, "", &raw)
	return raw, err
}

func (c *MachineClient) UpdateReport(ctx context.Context, payload any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	_, err = c.signedDo(ctx, http.MethodPost, "/api/lis/v1/update/report", body, "", &map[string]any{})
	return err
}

// UpdateDownload writes the release binary to destPath (supports full GET).
func (c *MachineClient) UpdateDownload(ctx context.Context, releasePath, destPath string) error {
	ts := strconv.FormatInt(time.Now().UnixMilli(), 10)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.BaseURL+releasePath, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	req.Header.Set("X-Era-Timestamp", ts)
	req.Header.Set("X-Era-Signature", SignBodyHMAC(c.Token, EmptyJSONBody))
	req.Header.Set("User-Agent", UserAgent)
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return fmt.Errorf("%w: %v", ErrNetwork, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return mapStatusError(resp.StatusCode, readBody(resp))
	}
	f, err := os.Create(destPath)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(f, resp.Body)
	closeErr := f.Close()
	if copyErr != nil {
		_ = os.Remove(destPath)
		return copyErr
	}
	if closeErr != nil {
		_ = os.Remove(destPath)
		return closeErr
	}
	return nil
}
