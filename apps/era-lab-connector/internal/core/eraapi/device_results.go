package eraapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
)

type DeviceResultsResponse struct {
	State             string   `json:"state"`
	LabOrderID        *string  `json:"labOrderId"`
	AppliedCodes      []string `json:"appliedCodes"`
	StoredCodes       []string `json:"storedCodes"`
	UnrecognizedCodes []string `json:"unrecognizedCodes"`
	OrderStatus       *string  `json:"orderStatus"`
	HasCritical       bool     `json:"hasCritical"`
}

func (c *StaffClient) PostDeviceResults(ctx context.Context, body map[string]any) (*DeviceResultsResponse, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/api/lis/device-results", bytes.NewReader(raw))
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
	var out DeviceResultsResponse
	return &out, decodeJSON(resp, &out)
}
