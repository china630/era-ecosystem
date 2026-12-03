package eraapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
)

type UnmatchedSyncPayload struct {
	ConnectorID string           `json:"connectorId"`
	InstallID   string           `json:"installId,omitempty"`
	Items       []map[string]any `json:"items"`
	Events      []map[string]any `json:"events,omitempty"`
}

type UnmatchedSyncResult struct {
	Accepted int `json:"accepted"`
	Rejected int `json:"rejected"`
}

func (c *StaffClient) SyncUnmatched(ctx context.Context, payload UnmatchedSyncPayload) (*UnmatchedSyncResult, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/api/lis/unmatched/sync", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", UserAgent)
	if c.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.Token)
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
	var out UnmatchedSyncResult
	return &out, decodeJSON(resp, &out)
}

func (c *StaffClient) FetchUnmatchedPolicy(ctx context.Context) (json.RawMessage, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.BaseURL+"/api/lis/policy", nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", UserAgent)
	if c.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.Token)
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
	var raw json.RawMessage
	if err := decodeJSON(resp, &raw); err != nil {
		return nil, err
	}
	if len(raw) == 0 {
		return nil, errors.New("empty policy")
	}
	return raw, nil
}
