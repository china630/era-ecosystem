package app

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/configcache"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/ordermatch"
	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/patientid"
	"era/lab-connector/internal/core/unmatched"
)

type UnmatchedSummary struct {
	Open            int    `json:"open"`
	OpenHighlighted int    `json:"openHighlighted"`
	OldestOpenAt    string `json:"oldestOpenAt,omitempty"`
}

type UnmatchedArchivePage struct {
	Items []capture.UnmatchedRow `json:"items"`
	Total int                    `json:"total"`
}

func (s *ConnectorService) umRepo() *unmatched.Repo {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return nil
	}
	return unmatched.NewRepo(s.db.SQL())
}

func (s *ConnectorService) umPolicy() unmatched.Policy {
	if s.umPolicyStore == nil {
		s.umPolicyStore = unmatched.NewPolicyStore(s.dataRoot)
	}
	return s.umPolicyStore.Get()
}

func (s *ConnectorService) recordUnmatchedHold(meta capture.PacketMeta, outboxID, reason string) {
	repo := s.umRepo()
	if repo == nil {
		return
	}
	id := outboxID
	if id == "" {
		id = meta.ID
	}
	dev := meta.Listener
	if dev == "" {
		dev = meta.Device
	}
	rx, _ := time.Parse(time.RFC3339Nano, meta.ReceivedAt)
	_ = repo.Upsert(context.Background(), unmatched.UpsertInput{
		ID: id, PacketID: meta.ID, OutboxID: outboxID, Device: dev,
		ReceivedAt: rx, PidRaw: meta.PatientRaw, PidCurrent: meta.PatientIDCanon, Reason: reason,
	})
}

func (s *ConnectorService) recordControlJournal(meta capture.PacketMeta) {
	if !meta.IsControl() {
		return
	}
	if err := s.ensureStore(); err != nil || s.db == nil {
		return
	}
	dev := meta.Listener
	if dev == "" {
		dev = meta.Device
	}
	kind := meta.Kind
	if kind == "" {
		kind = "control"
	}
	rx, _ := time.Parse(time.RFC3339Nano, meta.ReceivedAt)
	_ = unmatched.AppendDiagnosticJournal(context.Background(), s.db.SQL(), rx, dev, kind, kind, meta.ID)
}

func (s *ConnectorService) UnmatchedSummary() UnmatchedSummary {
	repo := s.umRepo()
	if repo == nil {
		return UnmatchedSummary{}
	}
	sum, err := repo.Summary(context.Background(), s.umPolicy())
	if err != nil {
		return UnmatchedSummary{}
	}
	return UnmatchedSummary(sum)
}

// UnmatchedPolicyJSON returns active local unmatched archive/retention policy (no secrets).
func (s *ConnectorService) UnmatchedPolicyJSON() json.RawMessage {
	p := s.umPolicy().Normalized()
	b, err := json.Marshal(p)
	if err != nil {
		return json.RawMessage(`{}`)
	}
	return b
}

func (s *ConnectorService) ListArchive(query string, autoOnly bool) UnmatchedArchivePage {
	repo := s.umRepo()
	if repo == nil {
		return UnmatchedArchivePage{}
	}
	items, err := repo.ListArchive(context.Background(), unmatched.ArchiveFilter{
		Query: query, AutoOnly: autoOnly, Limit: 200,
	})
	if err != nil {
		return UnmatchedArchivePage{}
	}
	pol := s.umPolicy()
	now := time.Now().UTC()
	rows := make([]capture.UnmatchedRow, 0, len(items))
	for _, it := range items {
		rows = append(rows, itemToRow(it, pol, now))
	}
	return UnmatchedArchivePage{Items: rows, Total: len(rows)}
}

func (s *ConnectorService) ListDiagnosticJournalJSON() json.RawMessage {
	return s.listDiagnosticJournalPayload()
}

func itemToRow(it unmatched.Item, pol unmatched.Policy, now time.Time) capture.UnmatchedRow {
	pid := it.PidCurrent
	if pid == "" {
		pid = it.PidRaw
	}
	if pid != "" {
		pid = patientid.DisplayP(pid)
	}
	pkt := it.PacketID
	if pkt == "" {
		pkt = it.OutboxID
	}
	return capture.UnmatchedRow{
		ItemID: it.ID, PacketID: pkt, ReceivedAt: it.ReceivedAt.Format(time.RFC3339Nano),
		Device: it.Device, Reason: it.Reason, PatientRaw: pid, PidCurrent: it.PidCurrent,
		Status: it.Status, CloseReason: it.CloseReason, AutoArchived: it.AutoArchived,
		DeliveredERA: it.DeliveredERA, Highlighted: it.Highlighted(now, pol),
		ItemKind: "store",
	}
}

func (s *ConnectorService) AssignID(itemID, rawPID string) ActionResult {
	repo := s.umRepo()
	if repo == nil {
		return ActionResult{OK: false, Code: "store", Message: "store unavailable"}
	}
	ctx := context.Background()
	it, err := repo.Get(ctx, itemID)
	if err != nil {
		return ActionResult{OK: false, Code: "not_found", Message: err.Error()}
	}
	if it.DeliveredERA {
		return ActionResult{OK: false, Code: "delivered", Message: "already delivered to ERA"}
	}
	canon, st := patientid.Normalize(rawPID)
	if st != patientid.OK {
		return ActionResult{OK: false, Code: "bad_id", Message: string(st)}
	}
	old := it.PidCurrent
	if old == "" {
		old = it.PidRaw
	}
	if err := repo.SetPid(ctx, itemID, reviewActor(s), old, canon); err != nil {
		return ActionResult{OK: false, Code: "save_failed", Message: err.Error()}
	}
	res := s.sendUnmatchedItem(it, canon)
	s.scheduleUnmatchedSync()
	return res
}

func (s *ConnectorService) Unbind(itemID string) ActionResult {
	repo := s.umRepo()
	if repo == nil {
		return ActionResult{OK: false, Code: "store"}
	}
	if err := repo.Unbind(context.Background(), itemID, reviewActor(s)); err != nil {
		return ActionResult{OK: false, Code: "unbind", Message: err.Error()}
	}
	s.scheduleUnmatchedSync()
	return ActionResult{OK: true}
}

func (s *ConnectorService) CloseUnmatched(itemID, reason, comment string) ActionResult {
	if err := unmatched.ValidateClose(reason, comment); err != nil {
		return ActionResult{OK: false, Code: "invalid", Message: err.Error()}
	}
	repo := s.umRepo()
	if repo == nil {
		return ActionResult{OK: false, Code: "store"}
	}
	if err := repo.Close(context.Background(), itemID, reviewActor(s), reason, strings.TrimSpace(comment)); err != nil {
		return ActionResult{OK: false, Code: "close", Message: err.Error()}
	}
	s.scheduleUnmatchedSync()
	return ActionResult{OK: true, Message: "closed"}
}

func (s *ConnectorService) RestoreUnmatched(itemID string) ActionResult {
	repo := s.umRepo()
	if repo == nil {
		return ActionResult{OK: false, Code: "store"}
	}
	if err := repo.Restore(context.Background(), itemID, reviewActor(s)); err != nil {
		return ActionResult{OK: false, Code: "restore", Message: err.Error()}
	}
	s.scheduleUnmatchedSync()
	return ActionResult{OK: true, Message: "restored"}
}

func (s *ConnectorService) sendUnmatchedItem(it unmatched.Item, canon string) ActionResult {
	e := s.eng()
	if e == nil {
		return ActionResult{OK: false, Code: "engine", Message: "receive engine not started"}
	}
	packetID := it.PacketID
	if packetID == "" {
		packetID = it.OutboxID
	}
	meta, ok := e.Packets().GetMeta(packetID)
	if !ok {
		return ActionResult{OK: false, Code: "not_found", Message: "packet missing"}
	}
	meta.PatientIDCanon = canon
	meta.PatientRaw = patientid.DisplayP(canon)
	meta.IDStatus = "ok"
	_ = e.Packets().UpdateMeta(meta)
	raw, err := e.Packets().ReadRaw(packetID)
	if err != nil {
		return ActionResult{OK: false, Code: "read_failed", Message: err.Error()}
	}
	s.mu.RLock()
	rs, mapper := s.results, s.mapper
	s.mu.RUnlock()
	var lines []capture.ResultLine
	if rs != nil {
		lines, ok = rs.Get(packetID)
	}
	if !ok && mapper != nil {
		lines = capture.ExtractResults(meta, raw, capture.Encoding(meta.Encoding), mapper)
	}
	for i := range lines {
		lines[i].PatientID = canon
		lines[i].PatientRaw = meta.PatientRaw
	}

	deviceCodes := make([]string, 0, len(lines))
	for _, ln := range lines {
		if ln.RawCode != "" {
			deviceCodes = append(deviceCodes, ln.RawCode)
		}
	}
	candidates, err := s.fetchMatchCandidates(canon)
	if err != nil {
		return ActionResult{OK: false, Code: "orders", Message: err.Error()}
	}
	s.restoreListenerMeta(&meta)
	decision := ordermatch.MatchPatientID(canon, candidates, deviceCodes, s.codeMapForDevice(meta.Device))
	repo := s.umRepo()
	switch decision.Reason {
	case "ok":
		deviceID, _ := s.listenerSendForDevice(meta.Device)
		if s.sessionJWT() != "" {
			if resp, err := s.tryPostRawResults(meta, raw, lines, canon, decision.OrderID, deviceID); err == nil && resp != nil {
				code, msg := rawResultsToastCode(resp)
				if repo != nil {
					_ = repo.MarkDelivered(context.Background(), it.ID)
					_ = repo.MarkClosedSuccess(context.Background(), it.ID, reviewActor(s))
				}
				return ActionResult{OK: true, Code: code, Message: msg}
			}
		}
		s.enqueueRawResults(meta, raw, lines, decision.OrderID, canon, "")
		if repo != nil {
			_ = repo.MarkDelivered(context.Background(), it.ID)
			_ = repo.MarkClosedSuccess(context.Background(), it.ID, reviewActor(s))
		}
		return ActionResult{OK: true, Code: "sent", Message: "sent"}
	case "no_patient_orders":
		if repo != nil {
			_ = repo.SetPid(context.Background(), it.ID, reviewActor(s), it.PidCurrent, canon)
		}
		return ActionResult{OK: false, Code: "no_patient_orders", Message: decision.Reason}
	default:
		deviceID, _ := s.listenerSendForDevice(meta.Device)
		if s.sessionJWT() != "" {
			if resp, err := s.tryPostRawResults(meta, raw, lines, canon, "", deviceID); err == nil && resp != nil {
				code, msg := rawResultsToastCode(resp)
				if repo != nil {
					_ = repo.MarkClosedSuccess(context.Background(), it.ID, reviewActor(s))
				}
				return ActionResult{OK: true, Code: code, Message: msg}
			}
		}
		if repo != nil {
			_ = repo.MarkClosedSuccess(context.Background(), it.ID, reviewActor(s))
		}
		return ActionResult{OK: true, Code: "stored", Message: "stored"}
	}
}

func (s *ConnectorService) tryPostDeviceResults(
	meta capture.PacketMeta,
	raw []byte,
	lines []capture.ResultLine,
	canon, labOrderID, deviceID string,
) (*eraapi.DeviceResultsResponse, error) {
	tok := s.sessionJWT()
	if tok == "" {
		return nil, errors.New("no staff session")
	}
	if deviceID == "" {
		deviceID, _ = s.listenerSendForDevice(meta.Device)
	}
	if deviceID == "" {
		return nil, errors.New("device not bound")
	}
	connID := ""
	if conn, err := s.secretsStore().LoadConnector(); err == nil {
		connID = conn.ConnectorID
	}
	rawSHA := sha256Hex(raw)
	payloadLines := make([]map[string]any, 0, len(lines))
	idemLines := make([]map[string]any, 0, len(lines))
	for _, ln := range lines {
		row := map[string]any{
			"deviceCode": ln.RawCode,
			"value":      ln.Value,
		}
		if ln.ERACode != "" {
			row["analyteCode"] = ln.ERACode
		}
		if ln.Units != "" {
			row["unit"] = ln.Units
		}
		if ln.DeviceValue != "" && ln.DeviceValue != ln.Value {
			row["unitConverted"] = true
		}
		if ln.Flag != "" {
			row["flag"] = ln.Flag
		}
		if ln.FlagSource == "device" && ln.Flag != "" && ln.Flag != "NORMAL" {
			row["deviceFlags"] = []string{ln.Flag}
		}
		if refMin, refMax := capture.RefBoundsFromText(ln.NormText); refMin != "" || refMax != "" {
			if refMin != "" {
				row["refMin"] = refMin
			}
			if refMax != "" {
				row["refMax"] = refMax
			}
		}
		payloadLines = append(payloadLines, row)
		idemLines = append(idemLines, map[string]any{
			"code":  ln.ERACode,
			"value": ln.Value,
		})
	}
	key := outbox.ResultIdempotencyKey(connID, deviceID, rawSHA, labOrderID, outbox.SortedCodeValues(idemLines))
	body := map[string]any{
		"idempotencyKey": key,
		"deviceId":       deviceID,
		"kind":           "patient",
		"receivedAt":     time.Now().UTC().Format(time.RFC3339),
		"patientRefCode": patientid.DisplayP(canon),
		"lines":          payloadLines,
		"rules":          []any{},
		"deviceAlarms":   []any{},
		"raw": map[string]any{
			"sha256": rawSHA,
		},
	}
	if labOrderID != "" {
		body["labOrderId"] = labOrderID
		body["match"] = map[string]any{
			"labOrderId": labOrderID,
			"method":     "MANUAL",
		}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	return client.PostDeviceResults(ctx, body)
}

func rawResultsToastCode(resp *eraapi.RawResultsResponse) (code, message string) {
	if resp == nil {
		return "sent", "sent"
	}
	if resp.Accepted > 0 {
		return "sent", "sent"
	}
	if resp.Duplicates > 0 {
		return "duplicate", "duplicate"
	}
	return "stored", "stored"
}

func deviceResultsToastCode(resp *eraapi.DeviceResultsResponse) (code, message string) {
	if len(resp.AppliedCodes) > 0 {
		return "sent", "sent"
	}
	if len(resp.StoredCodes) > 0 || len(resp.UnrecognizedCodes) > 0 {
		return "stored", "stored"
	}
	return "sent", "sent"
}

func (s *ConnectorService) scheduleUnmatchedSync() {
	go s.syncUnmatchedToERA()
}

func (s *ConnectorService) syncUnmatchedToERA() {
	if s.IsOffline() {
		return
	}
	tok := s.sessionJWT()
	if tok == "" {
		return
	}
	repo := s.umRepo()
	if repo == nil {
		return
	}
	open, _ := repo.ListByStatus(context.Background(), unmatched.StatusOpen, 50)
	arch, _ := repo.ListByStatus(context.Background(), unmatched.StatusArchived, 50)
	items := append(open, arch...)
	if len(items) == 0 {
		return
	}
	conn, err := s.secretsStore().LoadConnector()
	if err != nil {
		return
	}
	payload := eraapi.UnmatchedSyncPayload{ConnectorID: conn.ConnectorID}
	for _, it := range items {
		payload.Items = append(payload.Items, map[string]any{
			"externalId": it.ID, "deviceName": it.Device, "pidRaw": it.PidRaw,
			"pidCurrent": it.PidCurrent, "reason": it.Reason, "status": it.Status,
			"closeReason": it.CloseReason, "closeComment": it.CloseComment,
			"autoArchived": it.AutoArchived, "firstSeenAt": it.ReceivedAt.Format(time.RFC3339),
			"lastEventAt": it.LastActionAt.Format(time.RFC3339),
		})
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	_, err = client.SyncUnmatched(ctx, payload)
	if err != nil && !errors.Is(err, eraapi.ErrNotFound) {
		slogUnmatchedSync(err)
	}
}

func slogUnmatchedSync(err error) {
	_ = err
}

func (s *ConnectorService) refreshUnmatchedPolicyFromERA() {
	if s.IsOffline() {
		return
	}
	tok := s.sessionJWT()
	if tok == "" {
		return
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	raw, err := client.FetchUnmatchedPolicy(ctx)
	if err != nil {
		if errors.Is(err, eraapi.ErrNotFound) {
			if snap, e := configcache.Load(s.dataRoot); e == nil {
				_ = snap
				pol := unmatched.ParsePolicyFromConfig(snap.Raw)
				if s.umPolicyStore == nil {
					s.umPolicyStore = unmatched.NewPolicyStore(s.dataRoot)
				}
				_ = s.umPolicyStore.Save(pol)
			}
		}
		return
	}
	pol := unmatched.PolicyFromJSON(raw)
	if s.umPolicyStore == nil {
		s.umPolicyStore = unmatched.NewPolicyStore(s.dataRoot)
	}
	_ = s.umPolicyStore.Save(pol)
}

func (s *ConnectorService) runUnmatchedMaintenance() {
	repo := s.umRepo()
	if repo == nil {
		return
	}
	_, _ = repo.ArchiveMovedToBoard(context.Background(), movedToBoardReasons())
	pol := s.umPolicy()
	ctx := context.Background()
	hours := pol.AutoArchiveHours
	if hours <= 0 {
		hours = 72
	}
	cutoff := time.Now().UTC().Add(-time.Duration(hours) * time.Hour)
	_, _ = repo.AutoArchive(ctx, cutoff)
	retainDays := pol.LocalRetentionDays
	if retainDays <= 0 {
		retainDays = 30
	}
	retain := time.Now().UTC().Add(-time.Duration(retainDays) * 24 * time.Hour)
	_, _ = repo.PurgeRetention(ctx, retain)
	s.refreshUnmatchedPolicyFromERA()
}
