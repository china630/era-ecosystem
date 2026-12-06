package app

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"path/filepath"
	"strings"
	"time"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/secrets"
)

type SessionInfo struct {
	LoggedIn              bool     `json:"loggedIn"`
	UserID                string   `json:"userId"`
	Login                 string   `json:"login"`
	FullName              string   `json:"fullName"`
	Role                  string   `json:"role"`
	OrganizationID        string   `json:"organizationId"`
	OrganizationName      string   `json:"organizationName"`
	OrgNo                 string   `json:"orgNo"`
	Permissions           []string `json:"permissions"`
	Paired                bool     `json:"paired"`
	LabName               string   `json:"labName"`
	ConnectorID           string   `json:"connectorId"`
	ConnectorStatus       string   `json:"connectorStatus"`
	ConnectorStatusReason string   `json:"connectorStatusReason"`
	ConnectorHostname     string   `json:"connectorHostname"`
	AwaitingApproval      bool     `json:"awaitingApproval"`
	Offline               bool     `json:"offline"`
	APIURL                string   `json:"apiUrl"`
	ExpUnix               int64    `json:"expUnix"`
}

type ActionResult struct {
	OK      bool   `json:"ok"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

func (s *ConnectorService) secretsStore() *secrets.Store {
	return secrets.NewStore(s.dataRoot)
}

func (s *ConnectorService) Session() SessionInfo {
	s.mu.RLock()
	offline := s.offline
	api := s.settings.ERA.APIURL
	orgNo := s.settings.ERA.OrgNo
	s.mu.RUnlock()
	out := SessionInfo{Offline: offline, APIURL: api, OrgNo: orgNo}
	st := s.secretsStore()
	sess, err := st.LoadSession()
	if err == nil && sess.JWT != "" && time.Now().Before(sess.Exp.Add(30*time.Second)) {
		out.LoggedIn = true
		out.UserID = sess.UserID
		out.Login = sess.Login
		out.FullName = sess.Name
		out.Role = sess.Role
		out.OrganizationID = sess.OrgID
		out.OrgNo = sess.OrgNo
		out.ExpUnix = sess.Exp.Unix()
		out.Permissions = sess.Permissions
		out.OrganizationName = sess.OrgName
		if len(out.Permissions) == 0 || out.OrganizationName == "" {
			client := eraapi.NewStaffClient(api, sess.JWT)
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			if me, err := client.Me(ctx); err == nil && me != nil {
				out.Permissions = me.Permissions
				out.FullName = me.FullName
				out.OrganizationName = me.OrganizationName
				out.Role = me.Role
			}
			cancel()
		}
	}
	conn, err := st.LoadConnector()
	if err == nil {
		out.LabName = conn.LabName
		out.ConnectorID = conn.ConnectorID
		out.ConnectorStatus = strings.ToUpper(strings.TrimSpace(conn.Status))
		out.ConnectorStatusReason = conn.StatusReason
		out.ConnectorHostname = conn.Hostname
	}
	st2, reason := s.connectorStatusLocked()
	if st2 != "" {
		out.ConnectorStatus = st2
		out.ConnectorStatusReason = reason
	}
	out.AwaitingApproval = strings.EqualFold(out.ConnectorStatus, "PENDING")
	out.Paired = s.ConnectorCanSend()
	return out
}

func (s *ConnectorService) Login(login, password, orgNo string) ActionResult {
	base := s.apiBase()
	if err := eraapi.ValidateAPIURL(base, false); err != nil {
		return ActionResult{OK: false, Code: "invalid_url", Message: err.Error()}
	}
	client := eraapi.NewStaffClient(base, "")
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	res, err := client.Login(ctx, login, password, orgNo)
	// wipe password from caller responsibility — we never store it
	password = ""
	_ = password
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	exp := time.Now().UTC().Add(4 * time.Hour)
	// Prefer JWT exp claim if present (unsigned decode).
	if e := jwtExp(res.Token); !e.IsZero() {
		exp = e
	}
	me, _ := client.Me(ctx)
	name, role, orgName, perms := res.User.FullName, res.User.Role, "", []string(nil)
	uid := res.User.ID
	if me != nil {
		name = me.FullName
		role = me.Role
		orgName = me.OrganizationName
		perms = me.Permissions
		uid = me.ID
	}
	if err := s.secretsStore().SaveSession(secrets.Session{
		JWT:         res.Token,
		UserID:      uid,
		Login:       res.User.Login,
		Name:        name,
		Role:        role,
		OrgID:       res.User.OrganizationID,
		OrgName:     orgName,
		OrgNo:       orgNo,
		Permissions: perms,
		Exp:         exp,
	}); err != nil {
		return ActionResult{OK: false, Code: "save_failed", Message: err.Error()}
	}
	s.mu.Lock()
	s.settings.ERA.OrgNo = orgNo
	s.settings.ERA.Login = login
	s.settings.ERA.Enabled = true
	path := filepath.Join(s.exeDir, "settings.yaml")
	_ = appconfig.Save(path, s.settings)
	s.mu.Unlock()
	go s.registerAfterLogin()
	s.SetPaired(s.ConnectorCanSend())
	s.auditEvent("login", map[string]string{"userId": uid, "login": res.User.Login})
	s.appendDiag(time.Now().UTC(), "session", "shift_login", res.User.Login, "")
	return ActionResult{OK: true}
}

func (s *ConnectorService) Logout() ActionResult {
	login := ""
	if sess, err := s.secretsStore().LoadSession(); err == nil {
		login = sess.Login
	}
	s.auditEvent("logout", nil)
	_ = s.secretsStore().ClearSession()
	s.appendDiag(time.Now().UTC(), "session", "shift_logout", login, "")
	return ActionResult{OK: true}
}

func (s *ConnectorService) ClearOrgPref() ActionResult {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.settings.ERA.OrgNo = ""
	_ = appconfig.Save(filepath.Join(s.exeDir, "settings.yaml"), s.settings)
	return ActionResult{OK: true}
}

func (s *ConnectorService) ListLabs() json.RawMessage {
	tok := s.sessionJWT()
	if tok == "" {
		return json.RawMessage(`{"error":"unauthorized"}`)
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.ListLabs(ctx)
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	return raw
}

func (s *ConnectorService) ReissueLabPairing(connectorID string) json.RawMessage {
	tok := s.sessionJWT()
	if tok == "" {
		return json.RawMessage(`{"error":"unauthorized"}`)
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.ReissuePairingCode(ctx, connectorID)
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	return raw
}

func (s *ConnectorService) CreateLab(name string) ActionResult {
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.CreateLab(ctx, name)
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	var parsed struct {
		ConnectorID string `json:"connectorId"`
		PairingCode string `json:"pairingCode"`
	}
	_ = json.Unmarshal(raw, &parsed)
	if parsed.PairingCode == "" {
		return ActionResult{OK: false, Code: "no_pairing_code", Message: string(raw)}
	}
	return s.PairWithCode(parsed.PairingCode)
}

func (s *ConnectorService) PairWithCode(pairingCode string) ActionResult {
	s.mu.RLock()
	orgNo := s.settings.ERA.OrgNo
	s.mu.RUnlock()
	if orgNo == "" {
		if sess, err := s.secretsStore().LoadSession(); err == nil {
			orgNo = sess.OrgNo
		}
	}
	fp, err := secrets.MachineFingerprint()
	if err != nil {
		return ActionResult{OK: false, Code: "fingerprint", Message: err.Error()}
	}
	mc := eraapi.NewMachineClient(s.apiBase(), "")
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	res, err := mc.Pair(ctx, eraapi.PairRequest{
		OrgCode:            orgNo,
		PairingCode:        pairingCode,
		MachineFingerprint: fp,
		AppVersion:         s.Version(),
	})
	if err != nil {
		msg := err.Error()
		code := errCode(err)
		if strings.Contains(msg, "Unknown organization") || strings.Contains(msg, "organization") {
			return ActionResult{OK: false, Code: "server_upgrade", Message: "Привязка требует обновления сервера ERA"}
		}
		return ActionResult{OK: false, Code: code, Message: msg}
	}
	labName := ""
	_ = s.secretsStore().SaveConnector(secrets.Connector{
		ConnectorID: res.ConnectorID,
		Token:       res.Token,
		OrgID:       res.OrganizationID,
		LabName:     labName,
		Status:      "ACTIVE",
	})
	s.setConnectorStatus("ACTIVE", "")
	s.SetPaired(true)
	s.auditEvent("lab_paired", map[string]string{"connectorId": res.ConnectorID})
	go func() { _ = s.RefreshEraConfig() }()
	return ActionResult{OK: true, Message: res.ConnectorID}
}

func (s *ConnectorService) Unpair(revokeRemote bool) ActionResult {
	st := s.secretsStore()
	if revokeRemote {
		if conn, err := st.LoadConnector(); err == nil && conn.ConnectorID != "" {
			if tok := s.sessionJWT(); tok != "" {
				client := eraapi.NewStaffClient(s.apiBase(), tok)
				ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
				_ = client.RevokeLab(ctx, conn.ConnectorID)
				cancel()
			}
		}
	}
	_ = st.ClearConnector()
	s.SetPaired(false)
	s.auditEvent("lab_unpaired", nil)
	return ActionResult{OK: true}
}

func (s *ConnectorService) ListLabOrdersJSON(filterJSON string) json.RawMessage {
	tok := s.sessionJWT()
	var f eraapi.LabOrdersFilter
	_ = json.Unmarshal([]byte(filterJSON), &f)
	f.Unclassified = true
	if f.Kinds == "" {
		f.Kinds = "lab_panel"
	}
	if tok == "" || s.IsOffline() {
		return s.cachedLabOrdersJSON(true)
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	page, err := client.ListLabOrders(ctx, f)
	if err != nil {
		if cached := s.cachedLabOrdersJSON(true); len(cached) > 0 && !strings.Contains(string(cached), `"error"`) {
			return cached
		}
		b, _ := json.Marshal(map[string]any{"error": err.Error(), "offline": true})
		return b
	}
	b, _ := json.Marshal(page)
	if err := s.ensureStore(); err == nil && s.db != nil {
		_ = s.db.CacheLabOrdersPage(context.Background(), b)
	}
	return b
}

func (s *ConnectorService) cachedLabOrdersJSON(offline bool) json.RawMessage {
	if err := s.ensureStore(); err != nil || s.db == nil {
		return json.RawMessage(`{"error":"unauthorized","offline":true}`)
	}
	plain, at, err := s.db.LoadLabOrdersPage(context.Background())
	if err != nil || len(plain) == 0 {
		return json.RawMessage(`{"data":[],"total":0,"page":1,"pageSize":25,"offline":true}`)
	}
	var page map[string]any
	if json.Unmarshal(plain, &page) != nil {
		return json.RawMessage(plain)
	}
	page["offline"] = offline
	page["cachedAt"] = at
	b, _ := json.Marshal(page)
	return b
}

func (s *ConnectorService) GetLabOrderJSON(id string) json.RawMessage {
	tok := s.sessionJWT()
	if tok == "" {
		return json.RawMessage(`{"error":"unauthorized"}`)
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.GetLabOrder(ctx, id)
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	return raw
}

func (s *ConnectorService) CollectOrder(id string) ActionResult {
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	// TODO(verify): label print stays off in 0.3; enable when connector printer path is UAT-ready.
	_, err := client.Collect(ctx, id, false)
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	s.auditEvent("specimen_collected", map[string]string{"labOrderId": id})
	return ActionResult{OK: true}
}

func (s *ConnectorService) ListSpecimensJSON(orderID string) json.RawMessage {
	tok := s.sessionJWT()
	if tok == "" {
		return json.RawMessage(`{"error":"unauthorized"}`)
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.ListSpecimens(ctx, orderID)
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	return raw
}

// PatientsBoardJSON lists patients with buffer activity for dateYmd (Asia/Baku YYYY-MM-DD).
func (s *ConnectorService) PatientsBoardJSON(dateYmd string) json.RawMessage {
	tok := s.sessionJWT()
	if tok == "" {
		return json.RawMessage(`{"error":"unauthorized"}`)
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.ListPatientsBoard(ctx, strings.TrimSpace(dateYmd))
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	return raw
}

// LocalDeviceLinesJSON returns local capture lines for a patient P-code (or 6 digits).
func (s *ConnectorService) PatientBoardJSON(patientRef string) json.RawMessage {
	tok := s.sessionJWT()
	if tok == "" {
		return json.RawMessage(`{"error":"unauthorized"}`)
	}
	ref := strings.TrimSpace(patientRef)
	ref = strings.TrimPrefix(strings.ToUpper(ref), "P-")
	ref = strings.TrimPrefix(ref, "P")
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	raw, err := client.GetPatientBoard(ctx, ref)
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return b
	}
	return raw
}

func (s *ConnectorService) LocalDeviceLinesJSON(patientRef string) json.RawMessage {
	canon, st := patientidNormalize(patientRef)
	if st != "ok" {
		return json.RawMessage(`[]`)
	}
	type line struct {
		Code    string `json:"code"`
		Value   string `json:"value"`
		Unit    string `json:"unit,omitempty"`
		Flag    string `json:"flag,omitempty"`
		RawName string `json:"rawName,omitempty"`
		Device  string `json:"device,omitempty"`
		At      string `json:"receivedAt,omitempty"`
	}
	out := []line{}
	seen := map[string]bool{}
	for _, rl := range s.allResultLines() {
		if rl.PatientID != canon || rl.ERACode == "" || rl.Dup || rl.Ignored {
			continue
		}
		k := rl.ERACode
		if seen[k] {
			continue
		}
		seen[k] = true
		out = append(out, line{
			Code: rl.ERACode, Value: rl.Value, Unit: rl.Units, Flag: rl.Flag,
			RawName: rl.RawName, Device: rl.Device, At: rl.ReceivedAt,
		})
	}
	b, _ := json.Marshal(out)
	return b
}

func patientidNormalize(raw string) (string, string) {
	// Local helper to avoid importing patientid in every call site name clash.
	s := strings.TrimSpace(raw)
	s = strings.TrimPrefix(strings.ToUpper(s), "P-")
	s = strings.TrimPrefix(s, "P")
	if len(s) == 6 {
		ok := true
		for _, c := range s {
			if c < '0' || c > '9' {
				ok = false
				break
			}
		}
		if ok {
			return s, "ok"
		}
	}
	return "", "bad"
}

func (s *ConnectorService) SaveResults(id string, linesJSON string) ActionResult {
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	var lines []map[string]any
	if err := json.Unmarshal([]byte(linesJSON), &lines); err != nil {
		return ActionResult{OK: false, Code: "bad_json", Message: err.Error()}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	_, err := client.WriteResults(ctx, id, lines)
	if err != nil {
		// Offline / network → queue for later
		if err == eraapi.ErrNetwork || s.IsOffline() {
			q := s.EnqueueStaffResults(id, linesJSON)
			if q.OK {
				return ActionResult{OK: true, Code: "queued", Message: "queued"}
			}
		}
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	s.auditEvent("results_sent", map[string]string{"labOrderId": id})
	return ActionResult{OK: true}
}

func (s *ConnectorService) PublishOrder(id string) ActionResult {
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	_, err := client.Publish(ctx, id)
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	s.auditEvent("published", map[string]string{"labOrderId": id})
	return ActionResult{OK: true}
}

func (s *ConnectorService) CompleteOrder(id string) ActionResult {
	tok := s.sessionJWT()
	if tok == "" {
		return ActionResult{OK: false, Code: "unauthorized"}
	}
	client := eraapi.NewStaffClient(s.apiBase(), tok)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	_, err := client.Complete(ctx, id)
	if err != nil {
		return ActionResult{OK: false, Code: errCode(err), Message: err.Error()}
	}
	s.auditEvent("completed", map[string]string{"labOrderId": id})
	return ActionResult{OK: true}
}

func (s *ConnectorService) RefreshNetworkFlag() {
	client := eraapi.NewStaffClient(s.apiBase(), "")
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	err := client.PingLoginEndpoint(ctx)
	nowOffline := err != nil
	s.mu.Lock()
	prevOffline := s.offline
	inited := s.networkOfflineInit
	s.offline = nowOffline
	s.networkOfflineInit = true
	s.mu.Unlock()
	if !inited {
		return
	}
	if !prevOffline && nowOffline {
		msg := "network_offline"
		if err != nil {
			msg = err.Error()
		}
		s.appendDiag(time.Now().UTC(), "ERA", "era_unavailable", msg, "")
	}
	if prevOffline && !nowOffline {
		s.appendDiag(time.Now().UTC(), "ERA", "era_restored", "", "")
	}
}

func (s *ConnectorService) HasMachinePair() bool {
	_, err := s.secretsStore().LoadConnector()
	return err == nil
}

func (s *ConnectorService) sessionJWT() string {
	sess, err := s.secretsStore().LoadSession()
	if err != nil || sess.JWT == "" {
		return ""
	}
	if time.Now().After(sess.Exp) {
		return ""
	}
	return sess.JWT
}

func errCode(err error) string {
	if err == nil {
		return ""
	}
	switch {
	case err == eraapi.ErrUnauthorized:
		return "unauthorized"
	case err == eraapi.ErrRevoked:
		return "revoked"
	case err == eraapi.ErrForbidden:
		return "forbidden"
	case err == eraapi.ErrNetwork:
		return "network"
	case eraapi.IsGate(err):
		return "gate"
	default:
		return "error"
	}
}

func jwtExp(token string) time.Time {
	parts := strings.Split(token, ".")
	if len(parts) < 2 {
		return time.Time{}
	}
	payload := parts[1]
	// base64url pad
	for len(payload)%4 != 0 {
		payload += "="
	}
	raw, err := decodeB64URL(payload)
	if err != nil {
		return time.Time{}
	}
	var claims struct {
		Exp int64 `json:"exp"`
	}
	if json.Unmarshal(raw, &claims) != nil || claims.Exp == 0 {
		return time.Time{}
	}
	return time.Unix(claims.Exp, 0).UTC()
}

func decodeB64URL(s string) ([]byte, error) {
	return base64.URLEncoding.DecodeString(s)
}
