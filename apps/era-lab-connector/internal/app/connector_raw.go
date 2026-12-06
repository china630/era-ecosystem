package app

import (
	"context"
	"strings"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/patientid"
)

func linesForRawSend(lines []capture.ResultLine) []capture.ResultLine {
	out := make([]capture.ResultLine, 0, len(lines))
	for _, ln := range lines {
		if ln.Dup || strings.TrimSpace(ln.Value) == "" {
			continue
		}
		out = append(out, ln)
	}
	return out
}

func listenerProtocol(l capture.ListenerConfig) string {
	if strings.EqualFold(l.Transport, "udp-server") {
		return "UDP"
	}
	if strings.EqualFold(l.Device, "mythic") {
		return "Mythic-C2"
	}
	return "HL7"
}

func deviceVendorModel(device string) (vendor, model, protocol string) {
	d := strings.ToLower(strings.TrimSpace(device))
	switch d {
	case "mindray":
		return "Mindray", "BS", "HL7"
	case "finecare":
		return "Finecare", "Finecare", "HL7"
	case "mythic":
		return "Orphee", "Mythic", "Mythic-C2"
	default:
		return d, d, ""
	}
}

func (s *ConnectorService) deviceInfoForListener(listenerName, device string) (vendor, model, firmware, protocol string) {
	vendor, model, protocol = deviceVendorModel(device)
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, l := range s.captureCfg.Listeners {
		if l.Name == listenerName || l.Device == device {
			if p := listenerProtocol(l); p != "" {
				protocol = p
			}
			break
		}
	}
	return vendor, model, "", protocol
}

func (s *ConnectorService) buildRawResultsPayload(
	meta capture.PacketMeta,
	lines []capture.ResultLine,
	rawSHA, deviceID, labOrderHint, patientCanon, idemKey string,
) map[string]any {
	vendor, model, firmware, protocol := s.deviceInfoForListener(meta.Listener, meta.Device)
	patientRaw := meta.PatientIDCanon
	if patientRaw == "" && len(lines) > 0 {
		patientRaw = lines[0].PatientID
		if patientRaw == "" {
			patientRaw = lines[0].PatientRaw
		}
	}
	sampleKey := meta.Notes.SampleID
	if sampleKey == "" && len(lines) > 0 {
		sampleKey = lines[0].SampleRef
	}
	observedAt := meta.DeviceTime
	if observedAt == "" && len(lines) > 0 {
		observedAt = lines[0].DeviceTime
	}
	if observedAt == "" {
		observedAt = meta.ReceivedAt
	}
	packetDeviceName := strings.TrimSpace(meta.Listener)
	if packetDeviceName == "" {
		packetDeviceName = strings.TrimSpace(meta.Device)
	}
	rawLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		code := ln.RawCode
		if code == "" {
			code = ln.ERACode
		}
		if code == "" {
			continue
		}
		valueRaw := ln.DeviceValue
		if valueRaw == "" {
			valueRaw = ln.Value
		}
		unitRaw := ln.DeviceUnits
		if unitRaw == "" {
			unitRaw = ln.Units
		}
		deviceName := packetDeviceName
		if deviceName == "" {
			deviceName = strings.TrimSpace(ln.Device)
		}
		if deviceName == "" {
			deviceName = strings.TrimSpace(meta.Listener)
		}
		row := map[string]any{
			"deviceCode":    code,
			"valueRaw":      valueRaw,
			"unitConverted": false,
			"unitRaw":       unitRaw,
			"observedAt":    observedAt,
			"deviceName":    deviceName,
			"vendor":        vendor,
			"model":         model,
			"protocol":      protocol,
			"analyteCode":   ln.ERACode,
		}
		if ln.Flag != "" && ln.FlagSource == "device" {
			row["deviceFlags"] = []string{ln.Flag}
		}
		if refMin, refMax := capture.RefBoundsFromText(ln.NormText); refMin != "" || refMax != "" {
			row["refRaw"] = strings.TrimSpace(refMin + "-" + refMax)
		}
		rawLines = append(rawLines, row)
	}
	body := map[string]any{
		"schema":         "raw-results",
		"source":         "INSTRUMENT",
		"idempotencyKey": idemKey,
		"receivedAt":     time.Now().UTC().Format(time.RFC3339),
		"patientIdRaw":   patientRaw,
		"vendor":         vendor,
		"model":          model,
		"firmware":       firmware,
		"protocol":       protocol,
		"sampleKey":      sampleKey,
		"lines":          rawLines,
		"raw": map[string]any{
			"sha256": rawSHA,
		},
	}
	if deviceID != "" {
		body["lisDeviceId"] = deviceID
		body["deviceId"] = deviceID
	}
	if patientCanon != "" {
		body["patientRefCode"] = patientid.DisplayP(patientCanon)
	}
	if labOrderHint != "" {
		body["labOrderId"] = labOrderHint
	}
	return body
}

func (s *ConnectorService) tryPostRawResults(
	meta capture.PacketMeta,
	raw []byte,
	lines []capture.ResultLine,
	canon, labOrderID, deviceID string,
) (*eraapi.RawResultsResponse, error) {
	tok := s.sessionJWT()
	if tok == "" {
		return nil, eraapi.ErrUnauthorized
	}
	rawSHA := sha256Hex(raw)
	idemLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		code := ln.RawCode
		if code == "" {
			code = ln.ERACode
		}
		if code == "" {
			continue
		}
		idemLines = append(idemLines, map[string]any{"code": code, "value": ln.Value})
	}
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	key := outbox.ResultIdempotencyKey(connID, deviceID, rawSHA, labOrderID, outbox.SortedCodeValues(idemLines))
	body := s.buildRawResultsPayload(meta, lines, rawSHA, deviceID, labOrderID, canon, key)
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	return client.PostRawResults(ctx, body)
}
