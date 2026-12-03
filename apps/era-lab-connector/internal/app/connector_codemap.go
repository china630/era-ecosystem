package app

import (
	"context"
	"encoding/json"
	"path/filepath"
	"strings"
	"time"

	"era/lab-connector/internal/core/codemap"
	"era/lab-connector/internal/core/configcache"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/labmap"
)

// codeMapForDevice merges server config codeMap (when ACTIVE) with local labmap fallback.
func (s *ConnectorService) codeMapForDevice(device string) *codemap.Table {
	s.mu.RLock()
	mapper := s.mapper
	s.mu.RUnlock()
	if mapper == nil {
		exeDir := s.exeDir
		if exeDir == "" {
			exeDir = s.dataRoot
		}
		mapper = labmap.New(filepath.Join(exeDir, "testmap.yaml"))
	}
	eraDeviceID, _ := s.listenerSendForDevice(device)
	rows := codeMapEntriesFromCache(s.dataRoot, eraDeviceID, device)
	return codemap.NewTable(device, rows, mapper)
}

func codeMapEntriesFromCache(dataRoot, eraDeviceID, listenerDevice string) []codemap.Entry {
	snap, err := configcache.Load(dataRoot)
	if err != nil || len(snap.Raw) == 0 {
		return nil
	}
	var root struct {
		Devices []struct {
			ID      string `json:"id"`
			Name    string `json:"name"`
			CodeMap []struct {
				DeviceCode  string   `json:"deviceCode"`
				AnalyteCode string   `json:"analyteCode"`
				ServiceCode string   `json:"serviceCode"`
				UnitFactor  *float64 `json:"unitFactor"`
				UnitOffset  *float64 `json:"unitOffset"`
				Orderable   bool     `json:"orderable"`
			} `json:"codeMap"`
		} `json:"devices"`
	}
	if json.Unmarshal(snap.Raw, &root) != nil {
		return nil
	}
	wantID := strings.TrimSpace(eraDeviceID)
	wantDev := strings.ToLower(strings.TrimSpace(listenerDevice))
	for _, d := range root.Devices {
		if wantID != "" && d.ID != wantID {
			continue
		}
		if wantID == "" && wantDev != "" && !strings.EqualFold(d.Name, listenerDevice) &&
			!strings.Contains(strings.ToLower(d.Name), wantDev) {
			continue
		}
		out := make([]codemap.Entry, 0, len(d.CodeMap))
		for _, m := range d.CodeMap {
			out = append(out, codemap.Entry{
				DeviceCode:  m.DeviceCode,
				AnalyteCode: m.AnalyteCode,
				ServiceCode: m.ServiceCode,
				UnitFactor:  m.UnitFactor,
				UnitOffset:  m.UnitOffset,
				Orderable:   m.Orderable,
			})
		}
		return out
	}
	return nil
}

// UpsertCodeMapRule always persists locally first; posts to ERA when ACTIVE.
func (s *ConnectorService) UpsertCodeMapRule(deviceName, deviceCode, analyteCode, serviceCode string, unitFactor *float64) ActionResult {
	if strings.TrimSpace(deviceCode) == "" || strings.TrimSpace(analyteCode) == "" {
		return ActionResult{OK: false, Code: "invalid", Message: "deviceCode and analyteCode required"}
	}
	// Local fallback so rematch works even before PC approval / device import.
	if err := s.SaveTestMapRule(deviceName, "", deviceCode, analyteCode); err != nil {
		return ActionResult{OK: false, Code: "local_save", Message: err.Error()}
	}
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: true, Code: "local_only", Message: "saved locally; sign in to sync"}
	}
	pending := pendingCodeMapRow{
		DeviceName: deviceName, DeviceCode: deviceCode, AnalyteCode: analyteCode,
		ServiceCode: serviceCode, UnitFactor: unitFactor,
	}
	if !s.ConnectorCanSend() {
		s.queuePendingCodeMap(pending)
		go s.RematchAfterCodeMap()
		return ActionResult{OK: true, Code: "awaiting_approval", Message: "saved locally; sync after approval"}
	}
	installID, _ := s.installID()
	eraDeviceID, _ := s.listenerSendForDevice(deviceName)
	body := map[string]any{
		"deviceCode":  deviceCode,
		"analyteCode": analyteCode,
		"installId":   installID,
	}
	if serviceCode != "" {
		body["serviceCode"] = serviceCode
	}
	if unitFactor != nil {
		body["unitFactor"] = *unitFactor
	}
	if eraDeviceID != "" {
		body["deviceId"] = eraDeviceID
	} else if deviceName != "" {
		body["listenerName"] = deviceName
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if _, err := client.UpsertCodeMap(ctx, body); err != nil {
		s.queuePendingCodeMap(pending)
		go s.RematchAfterCodeMap()
		return ActionResult{OK: true, Code: "sync_pending", Message: err.Error()}
	}
	go func() {
		_ = s.RefreshEraConfig()
		s.RematchAfterCodeMap()
	}()
	return ActionResult{OK: true}
}
