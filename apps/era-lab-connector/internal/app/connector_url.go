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

// DefaultControlPlaneURL is the public orchestrator API origin (platform, not a clinic).
// Overridable in technician mode via settings.era.controlPlaneUrl.
const DefaultControlPlaneURL = "https://api.era-365.online"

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

func (s *ConnectorService) controlPlaneBase() string {
	s.mu.RLock()
	cp := strings.TrimSpace(s.settings.ERA.ControlPlaneURL)
	s.mu.RUnlock()
	if cp != "" {
		return strings.TrimRight(cp, "/")
	}
	return DefaultControlPlaneURL
}

func (s *ConnectorService) cacheResolvedAPIURL(base string) {
	base = strings.TrimSpace(base)
	if base == "" {
		return
	}
	s.mu.Lock()
	s.settings.ERA.CachedAPIURL = base
	// Do not overwrite a technician-set APIURL; only fill when empty.
	if strings.TrimSpace(s.settings.ERA.APIURL) == "" {
		s.settings.ERA.APIURL = base
	}
	if s.exeDir != "" {
		_ = appconfig.Save(s.exeDir+"/settings.yaml", s.settings)
	}
	s.mu.Unlock()
}

// ResolveClinicURLForOrgCode calls orchestrator GET /v1/connector/resolve (no bearer).
func (s *ConnectorService) ResolveClinicURLForOrgCode(orgCode string) ActionResult {
	orgCode = strings.TrimSpace(orgCode)
	if len(orgCode) != 6 {
		return ActionResult{OK: false, Code: "org_code", Message: "orgCode must be 6 digits"}
	}
	for _, r := range orgCode {
		if r < '0' || r > '9' {
			return ActionResult{OK: false, Code: "org_code", Message: "orgCode must be 6 digits"}
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	base, err := s.resolveClinicURLFromControlPlane(ctx, orgCode)
	if err != nil {
		return ActionResult{OK: false, Code: "resolve_failed", Message: err.Error()}
	}
	s.cacheResolvedAPIURL(base)
	return ActionResult{OK: true, Message: base}
}

func (s *ConnectorService) resolveClinicURLFromControlPlane(ctx context.Context, orgCode string) (string, error) {
	cp := s.controlPlaneBase()
	if orgCode == "" {
		s.mu.RLock()
		orgCode = strings.TrimSpace(s.settings.ERA.OrgNo)
		s.mu.RUnlock()
	}
	if cp == "" || orgCode == "" {
		return "", fmt.Errorf(apiURLUnsetMsg)
	}
	u, err := url.Parse(cp)
	if err != nil {
		return "", err
	}
	q := url.Values{}
	q.Set("orgCode", orgCode)
	fetchURL := strings.TrimRight(u.String(), "/") + "/v1/connector/resolve?" + q.Encode()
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
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
	if resp.StatusCode == http.StatusTooManyRequests {
		return "", fmt.Errorf("control plane rate limited")
	}
	if resp.StatusCode == http.StatusForbidden {
		return "", fmt.Errorf("clinic satellite suspended")
	}
	if resp.StatusCode == http.StatusNotFound {
		return "", fmt.Errorf("organization not found")
	}
	if resp.StatusCode >= 400 {
		return "", fmt.Errorf("control plane: %s", strings.TrimSpace(string(body)))
	}
	var out struct {
		BaseURL string `json:"baseUrl"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return "", err
	}
	out.BaseURL = strings.TrimSpace(out.BaseURL)
	if out.BaseURL == "" {
		return "", fmt.Errorf(apiURLUnsetMsg)
	}
	return out.BaseURL, nil
}

func (s *ConnectorService) RefreshAPIURL() ActionResult {
	s.mu.RLock()
	org := strings.TrimSpace(s.settings.ERA.OrgNo)
	s.mu.RUnlock()
	return s.ResolveClinicURLForOrgCode(org)
}
