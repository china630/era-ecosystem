package update

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"

	"era/lab-connector/internal/core/eraapi"
)

type CheckResponse struct {
	Available bool   `json:"available"`
	ID        string `json:"id"`
	Version   string `json:"version"`
	SHA256    string `json:"sha256"`
	Size      int64  `json:"size"`
	Signature string `json:"signature"`
	Notes     Notes  `json:"notes"`
	Mandatory bool   `json:"mandatory"`
	URL       string `json:"url"`
}

func Check(ctx context.Context, client *eraapi.MachineClient, currentVersion, channel string) (*CheckResponse, error) {
	raw, err := client.UpdateCheck(ctx, currentVersion, channel)
	if err != nil {
		return nil, err
	}
	var out CheckResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// DownloadToPart streams the release into data/update/*.exe.part then verifies and renames.
func DownloadToPart(ctx context.Context, client *eraapi.MachineClient, dataRoot string, avail Available) (string, error) {
	_ = os.MkdirAll(Dir(dataRoot), 0o700)
	part := filepath.Join(Dir(dataRoot), fmt.Sprintf("era-lab-connector-%s.exe.part", avail.Version))
	final := filepath.Join(Dir(dataRoot), fmt.Sprintf("era-lab-connector-%s.exe", avail.Version))
	_ = os.Remove(part)
	if err := client.UpdateDownload(ctx, avail.URL, part); err != nil {
		_ = os.Remove(part)
		return "", err
	}
	if err := VerifyFile(part, avail.SHA256, avail.Size, avail.Version, avail.Signature); err != nil {
		_ = os.Remove(part)
		return "", err
	}
	_ = os.Remove(final)
	if err := os.Rename(part, final); err != nil {
		_ = os.Remove(part)
		return "", err
	}
	return final, nil
}

func Report(ctx context.Context, client *eraapi.MachineClient, from, to, status, errMsg string) error {
	payload := map[string]any{
		"fromVersion": from,
		"toVersion":   to,
		"status":      status,
	}
	if errMsg != "" {
		payload["error"] = errMsg
	}
	return client.UpdateReport(ctx, payload)
}
