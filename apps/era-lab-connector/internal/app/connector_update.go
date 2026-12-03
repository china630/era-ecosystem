package app

import (
	"context"
	"encoding/json"
	"log/slog"
	"os"
	"time"

	"era/lab-connector/internal/core/eraapi"
	"era/lab-connector/internal/core/secrets"
	"era/lab-connector/internal/core/update"
)

type UpdateBannerDTO struct {
	Visible   bool   `json:"visible"`
	Version   string `json:"version"`
	Mandatory bool   `json:"mandatory"`
	NotesAz   string `json:"notesAz"`
	NotesRu   string `json:"notesRu"`
	NotesEn   string `json:"notesEn"`
	Status    string `json:"status"`
	Dot       bool   `json:"dot"`
	Error     string `json:"error,omitempty"`
}

type UpdateConfirmDTO struct {
	DevicesBusy bool              `json:"devicesBusy"`
	QueueDepth  int               `json:"queueDepth"`
	Devices     []UpdateDeviceRow `json:"devices"`
	HasPIN      bool              `json:"hasPin"`
}

type UpdateDeviceRow struct {
	Name       string `json:"name"`
	Status     string `json:"status"`
	SecondsAgo int    `json:"secondsAgo"`
	Busy       bool   `json:"busy"`
}

func (s *ConnectorService) updateState() *update.State {
	return update.LoadState(s.dataRoot)
}

func (s *ConnectorService) GetUpdateBanner() UpdateBannerDTO {
	st := s.updateState()
	dot := st.Available != nil && (st.Status == "ready" || st.Status == "available")
	out := UpdateBannerDTO{
		Visible: st.BannerVisible(),
		Status:  st.Status,
		Dot:     dot,
		Error:   st.LastError,
	}
	if st.Available != nil {
		out.Version = st.Available.Version
		out.Mandatory = st.Available.Mandatory
		out.NotesAz = st.Available.Notes.Az
		out.NotesRu = st.Available.Notes.Ru
		out.NotesEn = st.Available.Notes.En
	}
	return out
}

func (s *ConnectorService) DismissUpdateBanner() ActionResult {
	st := s.updateState()
	st.Dismiss(24)
	_ = st.Save(s.dataRoot)
	return ActionResult{OK: true}
}

func (s *ConnectorService) CheckForUpdates() ActionResult {
	go s.runUpdateCheck(true)
	return ActionResult{OK: true}
}

func (s *ConnectorService) runUpdateCheck(manual bool) {
	conn, err := s.secretsStore().LoadConnector()
	if err != nil || conn.Token == "" {
		if manual {
			slog.Info("update check skipped: not paired")
		}
		return
	}
	client := eraapi.NewMachineClient(s.apiBase(), conn.Token)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	resp, err := update.Check(ctx, client, s.Version(), "stable")
	if err != nil {
		if manual {
			slog.Warn("update check", "err", err)
		}
		return
	}
	st := s.updateState()
	if !resp.Available {
		if st.Status == "ready" || st.Status == "available" {
			// keep ready package until applied/dismissed naturally
		} else {
			st.Status = "idle"
			st.Available = nil
			_ = st.Save(s.dataRoot)
		}
		return
	}
	for _, rej := range st.RejectedSHA {
		if rej == resp.SHA256 {
			return
		}
	}
	avail := update.Available{
		ID:        resp.ID,
		Version:   resp.Version,
		SHA256:    resp.SHA256,
		Size:      resp.Size,
		Signature: resp.Signature,
		Notes:     resp.Notes,
		Mandatory: resp.Mandatory,
		URL:       resp.URL,
	}
	st.Status = "downloading"
	st.Available = &avail
	_ = st.Save(s.dataRoot)

	path, err := update.DownloadToPart(ctx, client, s.dataRoot, avail)
	if err != nil {
		slog.Warn("update download/verify failed", "err", err)
		st.Status = "failed"
		st.LastError = err.Error()
		st.RejectedSHA = append(st.RejectedSHA, resp.SHA256)
		st.Available = nil
		_ = st.Save(s.dataRoot)
		_ = update.Report(ctx, client, s.Version(), resp.Version, "failed", err.Error())
		return
	}
	avail.LocalPath = path
	st.Available = &avail
	st.Status = "ready"
	st.LastError = ""
	_ = st.Save(s.dataRoot)
	slog.Info("update ready", "version", resp.Version)
	if s.showWindow != nil {
		// tray notification path: main rebuilds tip; optional show
	}
}

func (s *ConnectorService) GetUpdateConfirmStatus() UpdateConfirmDTO {
	devs := []UpdateDeviceRow{}
	busy := false
	if e := s.eng(); e != nil {
		for _, d := range e.ListDevices() {
			b := d.Status == "connected" || (d.SecondsAgo > 0 && d.SecondsAgo < 120)
			if b {
				busy = true
			}
			devs = append(devs, UpdateDeviceRow{
				Name:       d.Name,
				Status:     d.Status,
				SecondsAgo: d.SecondsAgo,
				Busy:       b,
			})
		}
	}
	return UpdateConfirmDTO{
		DevicesBusy: busy,
		QueueDepth:  s.QueueSummary().Pending,
		Devices:     devs,
		HasPIN:      s.HasServicePIN(),
	}
}

func (s *ConnectorService) ApplyUpdate(pin string) ActionResult {
	st := s.updateState()
	if st.Available == nil || st.Status != "ready" || st.Available.LocalPath == "" {
		return ActionResult{OK: false, Code: "no_update"}
	}
	confirm := s.GetUpdateConfirmStatus()
	if confirm.DevicesBusy {
		return ActionResult{OK: false, Code: "devices_busy"}
	}
	if s.HasServicePIN() {
		if err := s.pinGuard.Check(s.settings.Service.ServicePIN, pin); err != nil {
			return ActionResult{OK: false, Code: err.Error()}
		}
	}

	conn, err := s.secretsStore().LoadConnector()
	client := (*eraapi.MachineClient)(nil)
	if err == nil && conn.Token != "" {
		client = eraapi.NewMachineClient(s.apiBase(), conn.Token)
	}
	from := s.Version()
	to := st.Available.Version
	if client != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		_ = update.Report(ctx, client, from, to, "started", "")
		cancel()
	}

	// Drain receive.
	s.PauseReceiving()
	deadline := time.Now().Add(30 * time.Second)
	for time.Now().Before(deadline) {
		c := s.GetUpdateConfirmStatus()
		if !c.DevicesBusy {
			break
		}
		time.Sleep(500 * time.Millisecond)
	}
	if e := s.eng(); e != nil {
		e.Stop()
	}
	if s.db != nil {
		_ = s.db.Close()
		s.db = nil
	}

	exe, err := os.Executable()
	if err != nil {
		return ActionResult{OK: false, Code: "exe_path", Message: err.Error()}
	}
	st.Status = "started"
	st.FromVersion = from
	st.ToVersion = to
	_ = st.Save(s.dataRoot)

	if err := update.SwapAndRelaunch(exe, st.Available.LocalPath, from); err != nil {
		st.Status = "failed"
		st.LastError = err.Error()
		_ = st.Save(s.dataRoot)
		if client != nil {
			ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			_ = update.Report(ctx, client, from, to, "failed", err.Error())
			cancel()
		}
		_ = s.StartCapture()
		return ActionResult{OK: false, Code: "apply_failed", Message: err.Error()}
	}
	// Quit old process after new started.
	go func() {
		time.Sleep(400 * time.Millisecond)
		s.Quit()
	}()
	return ActionResult{OK: true}
}

func (s *ConnectorService) HandlePostUpdate(fromVersion string) {
	st := s.updateState()
	to := s.Version()
	check := func() error {
		if err := s.ensureStore(); err != nil {
			return err
		}
		sum := s.GetStatusSummary()
		if sum.Total > 0 && sum.Listening == 0 && !sum.Paused {
			return context.DeadlineExceeded
		}
		return nil
	}
	err := update.SelfHealthOK(60*time.Second, check)
	conn, loadErr := secrets.NewStore(s.dataRoot).LoadConnector()
	var client *eraapi.MachineClient
	if loadErr == nil && conn.Token != "" {
		client = eraapi.NewMachineClient(s.apiBase(), conn.Token)
	}
	if err != nil {
		slog.Error("post-update health failed", "err", err)
		st.Status = "rolled_back"
		st.LastError = err.Error()
		if st.Available != nil {
			st.RejectedSHA = append(st.RejectedSHA, st.Available.SHA256)
		}
		_ = st.Save(s.dataRoot)
		if client != nil {
			ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			_ = update.Report(ctx, client, fromVersion, to, "rolled_back", err.Error())
			cancel()
		}
		exe, _ := os.Executable()
		_ = update.Rollback(exe)
		os.Exit(1)
		return
	}
	st.Status = "success"
	st.PostUpdateDone = true
	st.Available = nil
	_ = st.Save(s.dataRoot)
	if client != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		_ = update.Report(ctx, client, fromVersion, to, "success", "")
		cancel()
	}
	exe, _ := os.Executable()
	update.CleanupOld(exe)
	slog.Info("post-update success", "from", fromVersion, "to", to)
}

func (s *ConnectorService) HandleRolledBack() {
	st := s.updateState()
	st.Status = "rolled_back"
	_ = st.Save(s.dataRoot)
}

func (s *ConnectorService) UpdateStatusForHeartbeat() string {
	st := s.updateState()
	if st.Status == "" {
		return "idle"
	}
	return st.Status
}

func (s *ConnectorService) GetUpdateToastJSON() json.RawMessage {
	st := s.updateState()
	if st.Status == "success" && st.PostUpdateDone {
		b, _ := json.Marshal(map[string]any{"toast": "installed", "version": s.Version()})
		st.PostUpdateDone = false
		_ = st.Save(s.dataRoot)
		return b
	}
	if st.Status == "rolled_back" {
		b, _ := json.Marshal(map[string]any{"toast": "rolled_back"})
		return b
	}
	return json.RawMessage(`{}`)
}
