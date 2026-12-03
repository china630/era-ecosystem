package eraapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
)

type RawResultsResponse struct {
	Accepted   int      `json:"accepted"`
	Duplicates int      `json:"duplicates"`
	IDs        []string `json:"ids"`
}

func (c *StaffClient) PostRawResults(ctx context.Context, body map[string]any) (*RawResultsResponse, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/api/lis/raw-results", bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", UserAgent)
	for k, v := range c.authHeaders() {
		req.Header.Set(k, v)
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode == http.StatusNotFound {
		resp.Body.Close()
		return nil, ErrNotFound
	}
	if resp.StatusCode >= 400 {
		return nil, mapStatusError(resp.StatusCode, readBody(resp))
	}
	var out RawResultsResponse
	return &out, decodeJSON(resp, &out)
}

func (c *MachineClient) PostRawResults(ctx context.Context, payload any) (json.RawMessage, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	var raw json.RawMessage
	_, err = c.signedDo(ctx, http.MethodPost, "/api/lis/v1/raw-results", body, "", &raw)
	return raw, err
}
