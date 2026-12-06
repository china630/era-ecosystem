package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/ordermatch"
	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/rules"
	"era/lab-connector/internal/core/store"
)

// handleCapturedResults runs match → auto/manual/hold after a new result set is saved.
func (s *ConnectorService) handleCapturedResults(meta capture.PacketMeta, wire []byte, lines []capture.ResultLine) {
	if meta.Dup || len(lines) == 0 {
		return
	}
	// Never auto-send CRC-failed frames (ACK already skipped in engine); park for review.
	if strings.EqualFold(meta.CRC, "crc_bad") {
		s.holdUnmatched(meta, wire, lines, "", "crc_bad")
		return
	}
	sendLines := linesForRawSend(lines)
	if len(sendLines) == 0 {
		return
	}

	pid := meta.PatientIDCanon
	if pid == "" && len(sendLines) > 0 {
		pid = sendLines[0].PatientID
	}
	canon, st := patientid.Normalize(pid)
	if st != patientid.OK {
		canon = ""
	}

	_, sendMode := s.listenerSendForDevice(meta.Device)
	eff := rules.EffectiveSendMode(sendMode.server, "")
	if eff == rules.CaptureOnly || s.ConnectorCaptureOnly() {
		return
	}

	deviceCodes := make([]string, 0, len(sendLines))
	for _, ln := range sendLines {
		if ln.RawCode != "" {
			deviceCodes = append(deviceCodes, ln.RawCode)
		}
	}
	codeMap := s.codeMapForDevice(meta.Device)

	var decision ordermatch.Decision
	if canon != "" {
		candidates, err := s.fetchMatchCandidates(canon)
		if err != nil {
			wait := s.waitingStatusForFetchErr(err)
			waitStatus := ""
			if s.ConnectorAwaitingApproval() {
				waitStatus = "WAITING_APPROVAL"
			}
			// Always buffer raw results (manual/auto); server holds AWAITING_SEND in manual mode.
			s.enqueueRawResults(meta, wire, sendLines, "", "", waitStatus)
			s.enqueueDeferredMatch(meta, wire, sendLines, wait, err.Error())
			return
		}
		decision = ordermatch.MatchPatientID(canon, candidates, deviceCodes, codeMap)
	} else {
		decision = ordermatch.Decision{Reason: "bad_id"}
	}
	exactOnly := true
	s.mu.RLock()
	exactOnly = s.settings.ERA.ExactMatchOnly
	s.mu.RUnlock()
	if exactOnly && decision.Reason == "ok" {
		// Already unambiguous from MatchPatientID; keep.
	}

	_ = eff // CaptureOnly already returned above; TechReview/AutoSend both buffer.
	s.restoreListenerMeta(&meta)
	waitStatus := ""
	if s.ConnectorAwaitingApproval() {
		waitStatus = "WAITING_APPROVAL"
	}
	// Operator-fixable rows stay in Uyğunsuz. Everything else is a board hint:
	// ORDERED / no panel match still lands in the server buffer.
	if operatorUnmatchedReason(decision.Reason) {
		s.holdUnmatched(meta, wire, sendLines, decision.OrderID, decision.Reason)
		return
	}
	orderID := ""
	if decision.Reason == "ok" {
		orderID = decision.OrderID
	}
	s.enqueueRawResults(meta, wire, sendLines, orderID, canon, waitStatus)
}

func (s *ConnectorService) restoreListenerMeta(meta *capture.PacketMeta) {
	if meta == nil || strings.TrimSpace(meta.Listener) != "" {
		return
	}
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, l := range s.captureCfg.Listeners {
		if strings.EqualFold(l.Device, meta.Device) || strings.EqualFold(l.Name, meta.Device) {
			if strings.TrimSpace(l.Name) != "" {
				meta.Listener = l.Name
			}
			return
		}
	}
}

type sendModes struct {
	server, local string
}

func (s *ConnectorService) listenerSendForDevice(device string) (eraDeviceID string, modes sendModes) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	dev := strings.ToLower(strings.TrimSpace(device))
	for _, l := range s.captureCfg.Listeners {
		if strings.EqualFold(l.Device, device) || strings.EqualFold(l.Name, device) ||
			(dev != "" && strings.Contains(strings.ToLower(l.Device), dev)) {
			return l.EraDeviceID, sendModes{server: l.ServerSendMode}
		}
	}
	return "", sendModes{}
}

func (s *ConnectorService) fetchMatchCandidates(canon string) ([]ordermatch.CandidateOrder, error) {
	tok := s.sessionJWT()
	ref := patientid.DisplayP(canon)
	var raw []byte
	if tok != "" && !s.IsOffline() {
		client := eraapi.NewStaffClient(s.apiBase(), tok)
		ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
		defer cancel()
		page, err := client.ListLabOrders(ctx, eraapi.LabOrdersFilter{
			Q: ref, PageSize: 100, Unclassified: true, Kinds: "lab_panel", IncludeAnalytes: true,
		})
		if err != nil {
			return nil, err
		}
		raw = page.Data
	} else if err := s.ensureStore(); err == nil && s.db != nil {
		plain, _, err := s.db.LoadLabOrdersPage(context.Background())
		if err != nil || len(plain) == 0 {
			return nil, err
		}
		var page struct {
			Data json.RawMessage `json:"data"`
		}
		if json.Unmarshal(plain, &page) != nil {
			return nil, err
		}
		raw = page.Data
	} else {
		return nil, context.Canceled
	}
	return parseCandidateOrders(raw, ref), nil
}

func parseCandidateOrders(data json.RawMessage, wantRef string) []ordermatch.CandidateOrder {
	var rows []struct {
		ID          string `json:"id"`
		Status      string `json:"status"`
		UpdatedAt   string `json:"updatedAt"`
		OrderedAt   string `json:"orderedAt"`
		CollectedAt string `json:"collectedAt"`
		CreatedAt   string `json:"createdAt"`
		PatientRef  struct {
			RefCode string `json:"refCode"`
		} `json:"patientRef"`
		Items []struct {
			ID                string `json:"id"`
			CreatedAt         string `json:"createdAt"`
			DiagnosticService struct {
				Code     string `json:"code"`
				Analytes []struct {
					Code string `json:"code"`
				} `json:"analytes"`
			} `json:"diagnosticService"`
			Code string `json:"code"`
		} `json:"items"`
	}
	if json.Unmarshal(data, &rows) != nil {
		return nil
	}
	parseTS := func(ts string) time.Time {
		if ts == "" {
			return time.Time{}
		}
		t, _ := time.Parse(time.RFC3339, ts)
		if t.IsZero() {
			t, _ = time.Parse(time.RFC3339Nano, ts)
		}
		return t
	}
	out := make([]ordermatch.CandidateOrder, 0, len(rows))
	for _, r := range rows {
		ref := r.PatientRef.RefCode
		if wantRef != "" && !strings.EqualFold(ref, wantRef) {
			continue
		}
		services := make([]string, 0, len(r.Items))
		analytes := make([]string, 0, len(r.Items))
		lineItems := make([]ordermatch.CandidateOrderItem, 0, len(r.Items))
		for _, it := range r.Items {
			c := it.DiagnosticService.Code
			if c == "" {
				c = it.Code
			}
			itemServices := make([]string, 0, 1)
			itemAnalytes := make([]string, 0, 4)
			if c != "" {
				services = append(services, c)
				itemServices = append(itemServices, c)
			}
			for _, a := range it.DiagnosticService.Analytes {
				if a.Code != "" {
					analytes = append(analytes, a.Code)
					itemAnalytes = append(itemAnalytes, a.Code)
				}
			}
			lineItems = append(lineItems, ordermatch.CandidateOrderItem{
				ID: it.ID, CreatedAt: parseTS(it.CreatedAt),
				ServiceCodes: itemServices, AnalyteCodes: itemAnalytes,
			})
		}
		out = append(out, ordermatch.CandidateOrder{
			ID: r.ID, RefCode: ref, Status: r.Status,
			UpdatedAt: parseTS(r.UpdatedAt), CollectedAt: parseTS(r.CollectedAt), CreatedAt: parseTS(r.CreatedAt),
			ServiceCodes: services, AnalyteCodes: analytes, Items: lineItems,
		})
	}
	return out
}

func splitSendableLines(lines []capture.ResultLine) (usable, skipped []capture.ResultLine) {
	for _, ln := range lines {
		if ln.Dup || ln.Ignored || ln.Value == "" {
			continue
		}
		if ln.UnknownTest || ln.ManualOnly || ln.ERACode == "" {
			skipped = append(skipped, ln)
			continue
		}
		usable = append(usable, ln)
	}
	return usable, skipped
}

func (s *ConnectorService) waitingStatusForFetchErr(err error) string {
	if s.sessionJWT() == "" || errors.Is(err, eraapi.ErrUnauthorized) {
		return "WAITING_SESSION"
	}
	if errors.Is(err, eraapi.ErrNetwork) {
		return "WAITING_NETWORK"
	}
	if errors.Is(err, context.Canceled) {
		return "WAITING_SESSION"
	}
	return "WAITING_NETWORK"
}

func (s *ConnectorService) enqueueDeferredMatch(meta capture.PacketMeta, wire []byte, lines []capture.ResultLine, status, lastErr string) {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	rawSHA := sha256Hex(wire)
	key := "defer:" + meta.ID + ":" + rawSHA
	id := key
	if len(id) > 32 {
		id = sha256Hex([]byte(key))[:32]
	}
	next := time.Now().UTC().Add(60 * time.Second)
	payload := map[string]any{
		"packetId": meta.ID, "device": meta.Device, "patientCanon": meta.PatientIDCanon,
		"rawSha256": rawSHA,
	}
	_ = s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: "defer_match",
		PatientID: meta.PatientIDCanon, DeviceID: meta.Device,
		Payload: payload, Status: status, HeldReason: lastErr, ServerState: "DEFER_MATCH",
	})
	_ = s.db.MarkOutboxWaiting(context.Background(), id, status, lastErr, next)
	s.auditEvent("results_deferred", map[string]string{
		"status": status, "packetId": meta.ID, "reason": lastErr,
	})
}

func (s *ConnectorService) ReprocessDeferredMatches() {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	rows, err := s.db.ListDeferredMatch(context.Background(), 20)
	if err != nil {
		return
	}
	e := s.eng()
	if e == nil {
		return
	}
	for _, r := range rows {
		var payload struct {
			PacketID string `json:"packetId"`
		}
		plain, err := s.db.DecryptOutboxPayload(r.PayloadCipher)
		if err != nil || json.Unmarshal(plain, &payload) != nil || payload.PacketID == "" {
			continue
		}
		meta, ok := e.Packets().GetMeta(payload.PacketID)
		if !ok {
			continue
		}
		raw, err := e.Packets().ReadRaw(payload.PacketID)
		if err != nil {
			continue
		}
		s.mu.RLock()
		rs := s.results
		mapper := s.mapper
		s.mu.RUnlock()
		if rs == nil {
			continue
		}
		lines, ok := rs.Get(payload.PacketID)
		if !ok && mapper != nil {
			lines = capture.ExtractResults(meta, raw, capture.Encoding(meta.Encoding), mapper)
		}
		s.handleCapturedResults(meta, raw, lines)
		_ = s.db.MarkOutboxDone(context.Background(), r.ID)
	}
}

func (s *ConnectorService) enqueueRawResults(meta capture.PacketMeta, wire []byte, lines []capture.ResultLine, labOrderID, canon, waitStatus string) {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	deviceID, _ := s.listenerSendForDevice(meta.Device)
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	rawSHA := sha256Hex(wire)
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
	key := outbox.ResultIdempotencyKey(connID, deviceID, rawSHA, labOrderID, outbox.SortedCodeValues(idemLines))
	id := key
	if len(id) > 32 {
		id = id[:32]
	}
	payload := s.buildRawResultsPayload(meta, lines, rawSHA, deviceID, labOrderID, canon, key)
	if connID != "" {
		payload["connectorId"] = connID
	}
	useMachine := connID != "" && s.ConnectorCanSend()
	channel := "staff"
	if useMachine {
		channel = "machine"
	}
	st := "PENDING"
	if waitStatus != "" {
		st = waitStatus
	}
	err := s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: channel,
		LabOrderID: labOrderID, DeviceID: deviceID, PatientID: canon,
		Payload: payload, Status: st,
	})
	if err != nil {
		return
	}
	if st != "PENDING" {
		_ = s.db.MarkOutboxWaiting(context.Background(), id, st, st, time.Now().UTC().Add(60*time.Second))
	}
	s.auditEvent("results_raw_queued", map[string]string{
		"labOrderId": labOrderID, "deviceId": deviceID, "idempotencyKey": key,
		"patientRef": patientid.DisplayP(canon), "channel": channel,
	})
}

func (s *ConnectorService) enqueueAutoResults(meta capture.PacketMeta, wire []byte, lines []capture.ResultLine, labOrderID, deviceID, canon, waitStatus string) {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	rawSHA := sha256Hex(wire)
	payloadLines := make([]map[string]any, 0, len(lines))
	staffLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		listenerName := meta.Listener
		if listenerName == "" {
			listenerName = meta.Device
		}
		vendor, model, _, protocol := s.deviceInfoForListener(meta.Listener, meta.Device)
		payloadLines = append(payloadLines, map[string]any{
			"deviceCode":  ln.RawCode,
			"analyteCode": ln.ERACode,
			"value":       ln.Value,
			"unit":        ln.Units,
			"flag":        ln.Flag,
			"deviceName":  listenerName,
			"vendor":      vendor,
			"model":       model,
			"protocol":    protocol,
		})
		staffLines = append(staffLines, map[string]any{
			"code":       ln.ERACode,
			"value":      ln.Value,
			"unit":       ln.Units,
			"flag":       ln.Flag,
			"deviceName": listenerName,
			"vendor":     vendor,
			"model":      model,
			"protocol":   protocol,
		})
	}
	sorted := outbox.SortedCodeValues(staffLines)
	key := outbox.ResultIdempotencyKey(connID, deviceID, rawSHA, labOrderID, sorted)
	id := key
	if len(id) > 32 {
		id = id[:32]
	}

	// Prefer machine channel only when ACTIVE token exists, device is bound, and server advertises match.labOrderId.
	useMachine := deviceID != "" && connID != "" && s.connectorHasMatchLabOrderID()
	channel := "staff"
	var payload any
	if useMachine {
		channel = "machine"
		payload = map[string]any{
			"idempotencyKey": key,
			"deviceId":       deviceID,
			"kind":           "patient",
			"receivedAt":     time.Now().UTC().Format(time.RFC3339),
			"patientRefCode": patientid.DisplayP(canon),
			"match": map[string]any{
				"labOrderId": labOrderID,
				"method":     "MANUAL",
			},
			"lines": payloadLines,
			"raw": map[string]any{
				"sha256": rawSHA,
			},
		}
	} else {
		listenerName := meta.Listener
		if listenerName == "" {
			listenerName = meta.Device
		}
		payload = map[string]any{
			"labOrderId":     labOrderID,
			"lines":          staffLines,
			"idempotencyKey": key,
			"source": map[string]any{
				"kind":         "LIS",
				"deviceName":   listenerName,
				"packetSha256": rawSHA,
			},
		}
	}

	st := "PENDING"
	if waitStatus != "" {
		st = waitStatus
	}
	err := s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: channel,
		LabOrderID: labOrderID, DeviceID: deviceID, PatientID: canon,
		Payload: payload, Status: st,
	})
	if err != nil {
		return
	}
	if st != "PENDING" {
		_ = s.db.MarkOutboxWaiting(context.Background(), id, st, st, time.Now().UTC().Add(60*time.Second))
	}
	s.auditEvent("results_auto_queued", map[string]string{
		"labOrderId": labOrderID, "deviceId": deviceID, "idempotencyKey": key,
		"patientRef": patientid.DisplayP(canon), "channel": channel,
	})
}

func (s *ConnectorService) holdUnmatched(meta capture.PacketMeta, wire []byte, lines []capture.ResultLine, labOrderID, reason string) {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	deviceID, _ := s.listenerSendForDevice(meta.Device)
	rawSHA := sha256Hex(wire)
	staffLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		staffLines = append(staffLines, map[string]any{"code": ln.ERACode, "value": ln.Value})
	}
	sorted := outbox.SortedCodeValues(staffLines)
	key := outbox.ResultIdempotencyKey(connID, deviceID, rawSHA, "HELD:"+reason, sorted)
	id := key
	if len(id) > 32 {
		id = id[:32]
	}
	listenerName := meta.Listener
	if listenerName == "" {
		listenerName = meta.Device
	}
	payload := map[string]any{
		"reason": reason, "packetId": meta.ID, "device": meta.Device,
		"listener": listenerName, "patientId": meta.PatientIDCanon, "labOrderId": labOrderID,
	}
	_ = s.db.EnqueueOutboxV2(context.Background(), store.EnqueueArgs{
		ID: id, IdempotencyKey: key, Channel: "held",
		LabOrderID: labOrderID, DeviceID: deviceID, PatientID: meta.PatientIDCanon,
		Payload: payload, Status: "HELD", ServerState: "UNMATCHED", HeldReason: reason,
	})
	s.auditEvent("results_held", map[string]string{
		"reason": reason, "deviceId": deviceID, "patientRef": patientid.DisplayP(meta.PatientIDCanon),
		"labOrderId": labOrderID, "idempotencyKey": key,
	})
	s.recordUnmatchedHold(meta, id, reason)
}

func sha256Hex(b []byte) string {
	h := sha256.Sum256(b)
	return hex.EncodeToString(h[:])
}
