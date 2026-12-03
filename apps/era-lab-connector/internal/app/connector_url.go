package app

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/eraapi"
)

const apiURLUnsetMsg = "Server ünvanı təyin edilməyib"

func (s *ConnectorService) apiBase() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if u := strings.TrimSpace(s.settings.ERA.APIURL); u != "" {
		return u
	}
	if u := strings.TrimSpace(s.settings.ERA.CachedAPIURL); u != "" {
		return u
	}
	return ""
}

func (s *ConnectorService) APIBaseOrError() (string, string) {
	base := s.apiBase()
	if base == "" {
		return "", apiURLUnsetMsg
	}
	return base, ""
}

func (s *ConnectorService) cacheResolvedAPIURL(base string) {
	base = strings.TrimSpace(base)
	if base == "" {
		return
	}
	s.mu.Lock()
	s.settings.ERA.CachedAPIURL = base
	path := ""
	if s.exeDir != "" {
		path = s.exeDir + "/settings.yaml"
		_ = appconfig.Save(path, s.settings)
	}
	s.mu.Unlock()
	_ = path
}

// TODO(verify): orchestrator GET /v1/satellites/launch-url requires owner bearer; connector uses clinic session or org bootstrap.
func (s *ConnectorService) resolveClinicURLFromControlPlane(ctx context.Context) (string, error) {
	s.mu.RLock()
	cp := strings.TrimSpace(s.settings.ERA.ControlPlaneURL)
	orgNo := strings.TrimSpace(s.settings.ERA.OrgNo)
	s.mu.RUnlock()
	if cp == "" || orgNo == "" {
		return "", fmt.Errorf(apiURLUnsetMsg)
	}
	u, err := url.Parse(cp)
	if err != nil {
		return "", err
	}
	q := url.Values{}
	q.Set("satelliteKey", "clinic")
	q.Set("orgNo", orgNo)
	fetchURL := strings.TrimRight(u.String(), "/") + "/v1/satellites/launch-url?" + q.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, fetchURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", eraapi.UserAgent)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return "", fmt.Errorf("control plane: %s", strings.TrimSpace(string(b)))
	}
	var out struct {
		BaseURL string `json:"baseUrl"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return "", err
	}
	out.BaseURL = strings.TrimSpace(out.BaseURL)
	if out.BaseURL == "" {
		return "", fmt.Errorf(apiURLUnsetMsg)
	}
	s.mu.Lock()
	s.settings.ERA.APIURL = out.BaseURL
	s.settings.ERA.CachedAPIURL = out.BaseURL
	if s.exeDir != "" {
		_ = appconfig.Save(s.exeDir+"/settings.yaml", s.settings)
	}
	s.mu.Unlock()
	return out.BaseURL, nil
}

func (s *ConnectorService) RefreshAPIURL() ActionResult {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	base, err := s.resolveClinicURLFromControlPlane(ctx)
	if err != nil {
		return ActionResult{OK: false, Code: "url_unset", Message: err.Error()}
	}
	s.cacheResolvedAPIURL(base)
	return ActionResult{OK: true, Message: base}
}
