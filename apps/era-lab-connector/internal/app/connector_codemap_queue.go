package app

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/labmap"
)

const pendingCodeMapsFile = "pending-code-maps.json"

type pendingCodeMapRow struct {
	DeviceName  string   `json:"deviceName"`
	DeviceCode  string   `json:"deviceCode"`
	AnalyteCode string   `json:"analyteCode"`
	ServiceCode string   `json:"serviceCode,omitempty"`
	UnitFactor  *float64 `json:"unitFactor,omitempty"`
}

func (s *ConnectorService) pendingCodeMapsPath() string {
	return filepath.Join(s.dataRoot, pendingCodeMapsFile)
}

func (s *ConnectorService) loadPendingCodeMaps() []pendingCodeMapRow {
	b, err := os.ReadFile(s.pendingCodeMapsPath())
	if err != nil {
		return nil
	}
	var rows []pendingCodeMapRow
	if json.Unmarshal(b, &rows) != nil {
		return nil
	}
	return rows
}

func (s *ConnectorService) savePendingCodeMaps(rows []pendingCodeMapRow) error {
	if err := os.MkdirAll(s.dataRoot, 0o700); err != nil {
		return err
	}
	b, err := json.MarshalIndent(rows, "", "  ")
	if err != nil {
		return err
	}
	tmp := s.pendingCodeMapsPath() + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, s.pendingCodeMapsPath())
}

func (s *ConnectorService) queuePendingCodeMap(row pendingCodeMapRow) {
	rows := s.loadPendingCodeMaps()
	for i, r := range rows {
		if strings.EqualFold(r.DeviceName, row.DeviceName) && strings.EqualFold(r.DeviceCode, row.DeviceCode) {
			rows[i] = row
			_ = s.savePendingCodeMaps(rows)
			return
		}
	}
	rows = append(rows, row)
	_ = s.savePendingCodeMaps(rows)
}

// SyncPendingCodeMaps posts locally queued code-map rows after ACTIVE (+ device available).
func (s *ConnectorService) SyncPendingCodeMaps() {
	if !s.ConnectorCanSend() {
		return
	}
	tok := s.sessionJWT()
	if tok == "" {
		return
	}
	rows := s.loadPendingCodeMaps()
	if len(rows) == 0 {
		return
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	remain := make([]pendingCodeMapRow, 0)
	for _, row := range rows {
		installID, _ := s.installID()
		eraDeviceID, _ := s.listenerSendForDevice(row.DeviceName)
		body := map[string]any{
			"deviceCode":  row.DeviceCode,
			"analyteCode": row.AnalyteCode,
			"installId":   installID,
		}
		if row.ServiceCode != "" {
			body["serviceCode"] = row.ServiceCode
		}
		if row.UnitFactor != nil {
			body["unitFactor"] = *row.UnitFactor
		}
		if eraDeviceID != "" {
			body["deviceId"] = eraDeviceID
		} else if row.DeviceName != "" {
			body["listenerName"] = row.DeviceName
		}
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		_, err := client.UpsertCodeMap(ctx, body)
		cancel()
		if err != nil {
			remain = append(remain, row)
			continue
		}
	}
	_ = s.savePendingCodeMaps(remain)
	if len(remain) < len(rows) {
		_ = s.RefreshEraConfig()
		s.RematchAfterCodeMap()
	}
}

// RematchAfterCodeMap re-extracts results and re-runs match pipeline for packets with unknown tests.
func (s *ConnectorService) RematchAfterCodeMap() {
	s.reindexResults()
	s.ReprocessDeferredMatches()
	e := s.eng()
	if e == nil {
		return
	}
	s.mu.RLock()
	rs := s.results
	mapper := s.mapper
	s.mu.RUnlock()
	if rs == nil {
		return
	}
	for _, meta := range e.ListPackets() {
		if meta.IsControl() || meta.Dup {
			continue
		}
		raw, err := e.Packets().ReadRaw(meta.ID)
		if err != nil {
			continue
		}
		enc := capture.Encoding(meta.Encoding)
		if enc == "" {
			enc = capture.EncUTF8
		}
		var mapperUse *labmap.Mapper = mapper
		lines := capture.ExtractResults(meta, raw, enc, mapperUse)
		_ = rs.Save(meta.ID, lines)
		if len(lines) > 0 {
			s.handleCapturedResults(meta, raw, lines)
		}
	}
}
