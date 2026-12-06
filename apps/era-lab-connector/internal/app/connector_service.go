package app

import (
	"context"
	"crypto/rand"
	"log/slog"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"time"

	"era/lab-connector/internal/core/appconfig"
	"era/lab-connector/internal/core/audit"
	"era/lab-connector/internal/core/autostart"
	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/crypto"
	"era/lab-connector/internal/core/labmap"
	"era/lab-connector/internal/core/outbox"
	"era/lab-connector/internal/core/pausectrl"
	"era/lab-connector/internal/core/rules"
	"era/lab-connector/internal/core/servicepin"
	"era/lab-connector/internal/core/store"
	"era/lab-connector/internal/core/unmatched"
)

// ConnectorService exposes core status to the Wails UI.
// Business logic lives in internal/core; this layer stays thin.
type ConnectorService struct {
	mu            sync.RWMutex
	uiCaptureOnly bool // frontend "receive only without ERA" — treat as working for tray policy
	dataRoot      string
	exeDir        string
	paired        bool
	lang          string
	captureOn     bool
	offline       bool
	engine        *capture.Engine
	engineCtx     context.Context
	cancelEng     context.CancelFunc
	settings      appconfig.Settings
	captureCfg    capture.Config
	captureSaved  bool
	results       *capture.ResultsStore
	mapper        *labmap.Mapper
	auto          autostart.Autostart
	serviceUntil  time.Time
	showWindow    func()
	quitApp       func()
	pinGuard      *servicepin.Guard
	pauseGate     *pausectrl.Gate
	quitGate      *pausectrl.Gate
	db            *store.DB
	audit         *audit.Chain
	worker        *outbox.Worker
	workerCancel  context.CancelFunc
	loopsCancel   context.CancelFunc
	appliedCfgVer string
	umPolicyStore *unmatched.PolicyStore

	connectorStatus       string
	connectorStatusReason string
	attentionPulse        time.Time // last HELD/FAILED pulse for tray badge

	lastHeartbeatOKAt  time.Time
	lastHeartbeatErr   string
	lastHeartbeatErrAt time.Time
	networkOfflineInit bool

	// quitting is set before wailsApp.Quit so WindowClosing does not Hide+Cancel.
	quitting atomic.Bool
}

type Options struct {
	DataRoot    string
	ExeDir      string
	CaptureOnly bool
	Offline     bool
}

func NewConnectorService(dataRoot string) *ConnectorService {
	return NewConnectorServiceOpts(Options{DataRoot: dataRoot})
}

func NewConnectorServiceOpts(opts Options) *ConnectorService {
	s := &ConnectorService{
		dataRoot:  opts.DataRoot,
		exeDir:    opts.ExeDir,
		lang:      "az",
		captureOn: true,
		offline:   true,
		settings:  appconfig.DefaultSettings(),
		auto:      autostart.New(""),
		pinGuard:  servicepin.NewGuard(),
		pauseGate: pausectrl.NewGate(),
		quitGate:  pausectrl.NewGate(),
	}
	if opts.ExeDir != "" {
		settingsPath := filepath.Join(opts.ExeDir, "settings.yaml")
		if st, err := appconfig.LoadAndMigratePIN(settingsPath); err == nil {
			s.settings = st
			s.lang = st.Language
		}
		if _, err := os.Stat(settingsPath); os.IsNotExist(err) {
			_ = appconfig.Save(settingsPath, s.settings)
		}
		exeName := filepath.Join(opts.ExeDir, "era-lab-connector.exe")
		if self, err := os.Executable(); err == nil {
			exeName = self
		}
		s.auto = autostart.New(exeName)
		autostart.SyncPath(s.auto)
	}
	return s
}

func (s *ConnectorService) SetWindowHooks(show, quit func()) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.showWindow = show
	s.quitApp = quit
}

func (s *ConnectorService) ShowMainWindow() {
	s.mu.RLock()
	fn := s.showWindow
	s.mu.RUnlock()
	if fn != nil {
		fn()
	}
}

// BeginQuit marks the process as exiting so WindowClosing does not hide to tray.
func (s *ConnectorService) BeginQuit() {
	s.quitting.Store(true)
}

// IsQuitting reports whether a confirmed quit/restart is in progress.
func (s *ConnectorService) IsQuitting() bool {
	return s.quitting.Load()
}

func (s *ConnectorService) Quit() {
	slog.Info("quit-confirm")
	s.StopCapture()
	s.BeginQuit()
	slog.Info("quit")
	s.mu.RLock()
	fn := s.quitApp
	s.mu.RUnlock()
	if fn != nil {
		fn()
	}
}

func (s *ConnectorService) Ping() string { return "ok" }

func (s *ConnectorService) AppName() string { return "ERA Lab Connector" }

func (s *ConnectorService) DataRoot() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.dataRoot
}

func (s *ConnectorService) GetLanguage() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.lang
}

func (s *ConnectorService) SetLanguage(lang string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	switch lang {
	case "az", "ru", "en":
		s.lang = lang
		s.settings.Language = lang
		path := filepath.Join(s.exeDir, "settings.yaml")
		_ = appconfig.Save(path, s.settings)
		return true
	default:
		return false
	}
}

// SetUiCaptureOnly marks the UI receive-only (no ERA login) mode for tray/quit policy.
func (s *ConnectorService) SetUiCaptureOnly(on bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.uiCaptureOnly = on
}

// IsUiCaptureOnly reports whether the UI is in capture-only (no staff session) mode.
func (s *ConnectorService) IsUiCaptureOnly() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.uiCaptureOnly
}

func (s *ConnectorService) IsPaired() bool {
	return s.ConnectorCanSend()
}

func (s *ConnectorService) SetPaired(paired bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.paired = paired
}

func (s *ConnectorService) IsCaptureMode() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.captureOn
}

func (s *ConnectorService) IsOffline() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.offline
}

type StreamItem struct {
	Barcode string `json:"barcode"`
	State   string `json:"state"`
	Kind    string `json:"kind"`
}

type ScreenStub struct {
	ID    string `json:"id"`
	Ready bool   `json:"ready"`
}

func (s *ConnectorService) Screens() []ScreenStub {
	ids := []string{"analyses", "unmatched", "devices", "settings", "service"}
	out := make([]ScreenStub, len(ids))
	for i, id := range ids {
		out[i] = ScreenStub{ID: id, Ready: true}
	}
	return out
}

func (s *ConnectorService) DefaultSendMode() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, l := range s.captureCfg.Listeners {
		if l.EraDeviceID != "" {
			return string(rules.EffectiveSendMode(l.ServerSendMode, l.LocalSendMode))
		}
	}
	return string(rules.TechReview)
}

// StartCapture boots listeners from capture.yaml (or defaults). Safe to call once at process start.
func (s *ConnectorService) StartCapture() error {
	s.mu.Lock()
	if s.engine != nil {
		s.mu.Unlock()
		return nil
	}
	cfgPath := filepath.Join(s.exeDir, "capture.yaml")
	cfg, err := capture.LoadConfig(cfgPath)
	if err != nil {
		cfg = capture.EnsurePilotListeners(capture.DefaultConfig())
	}
	key, err := loadOrCreateLocalKey(filepath.Join(s.dataRoot, "keys", "capture.key.dpapi"))
	if err != nil {
		s.mu.Unlock()
		return err
	}
	cipher, err := store.NewCipher(key)
	if err != nil {
		s.mu.Unlock()
		return err
	}
	packetDir := filepath.Join(s.dataRoot, "capture", "packets")
	exportDir := filepath.Join(s.exeDir, "capture-export")
	if s.exeDir == "" {
		exportDir = filepath.Join(s.dataRoot, "capture-export")
	}
	eng, err := capture.NewEngine(cfg, packetDir, exportDir, cipher)
	if err != nil {
		s.mu.Unlock()
		return err
	}
	mapper := labmap.New(filepath.Join(s.exeDir, "testmap.yaml"))
	results := capture.NewResultsStore(filepath.Join(packetDir, "results"), mapper)
	eng.SetOnResult(func(meta capture.PacketMeta, wire []byte) {
		enc := capture.Encoding(meta.Encoding)
		lines := capture.ExtractResults(meta, wire, enc, mapper)
		_ = results.Save(meta.ID, lines)
		go s.handleCapturedResults(meta, wire, lines)
	})
	eng.SetOnPacket(func() {
		s.reindexLatest()
	})
	eng.SetOnControl(func(meta capture.PacketMeta) {
		s.recordControlJournal(meta)
	})
	eng.SetOnDeviceEvent(s.onCaptureDeviceEvent)
	ctx, cancel := context.WithCancel(context.Background())
	if err := eng.Start(ctx); err != nil {
		cancel()
		s.mu.Unlock()
		return err
	}
	s.engine = eng
	s.engineCtx = ctx
	s.cancelEng = cancel
	s.captureOn = true
	s.offline = true
	s.captureCfg = cfg
	s.mapper = mapper
	s.results = results
	go results.Backfill(eng.ListPackets(), func(id string) ([]byte, error) {
		return eng.Packets().ReadRaw(id)
	})
	// Unlock before ensureStore — it also takes s.mu (avoid self-deadlock).
	s.mu.Unlock()
	_ = s.ensureStore()
	s.StartRuntimeLoops()
	return nil
}

func (s *ConnectorService) reindexLatest() {
	e := s.eng()
	s.mu.RLock()
	rs, mapper := s.results, s.mapper
	s.mu.RUnlock()
	if e == nil || rs == nil {
		return
	}
	metas := e.ListPackets()
	if len(metas) == 0 {
		return
	}
	// newest first in list — re-extract a few latest
	n := 5
	if len(metas) < n {
		n = len(metas)
	}
	for i := 0; i < n; i++ {
		m := metas[i]
		raw, err := e.Packets().ReadRaw(m.ID)
		if err != nil {
			continue
		}
		_ = rs.Save(m.ID, capture.ExtractResults(m, raw, capture.Encoding(m.Encoding), mapper))
	}
}

func (s *ConnectorService) StopCapture() {
	s.StopRuntimeLoops()
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.workerCancel != nil {
		s.workerCancel()
		s.workerCancel = nil
	}
	if s.worker != nil {
		s.worker.Stop()
		s.worker = nil
	}
	if s.cancelEng != nil {
		s.cancelEng()
		s.cancelEng = nil
	}
	if s.engine != nil {
		s.engine.Stop()
	}
	if s.db != nil {
		_ = s.db.Close()
		s.db = nil
	}
}

func (s *ConnectorService) eng() *capture.Engine {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.engine
}

func (s *ConnectorService) ListDevices() []capture.DeviceStatus {
	if e := s.eng(); e != nil {
		return e.ListDevices()
	}
	return []capture.DeviceStatus{}
}

func (s *ConnectorService) ListPackets() []capture.PacketMeta {
	if e := s.eng(); e != nil {
		return e.ListPackets()
	}
	return []capture.PacketMeta{}
}

type PacketDetail struct {
	Meta capture.PacketMeta `json:"meta"`
	Peek capture.PacketPeek `json:"peek"`
}

func (s *ConnectorService) GetPacketDetail(id string) (PacketDetail, error) {
	e := s.eng()
	if e == nil {
		return PacketDetail{}, os.ErrInvalid
	}
	meta, peek, err := e.GetPacketDetail(id)
	if err != nil {
		return PacketDetail{}, err
	}
	return PacketDetail{Meta: meta, Peek: peek}, nil
}

func (s *ConnectorService) SavePacketNotes(id, sampleID, patientID, testName, screenValue, comment string) error {
	e := s.eng()
	if e == nil {
		return os.ErrInvalid
	}
	return e.SaveNotes(id, capture.OperatorNotes{
		SampleID: sampleID, PatientID: patientID, TestName: testName,
		ScreenValue: screenValue, Comment: comment,
	})
}

func (s *ConnectorService) ExportCapture() (string, error) {
	return s.exportCaptureDir()
}

func loadOrCreateLocalKey(path string) ([]byte, error) {
	if key, err := crypto.LoadOrCreateKey(path); err == nil {
		return key, nil
	}
	// Non-Windows / DPAPI failure: plaintext fallback for capture-only pilot
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, err
	}
	plain := path + ".plain"
	if b, err := os.ReadFile(plain); err == nil && len(b) == 32 {
		return b, nil
	}
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	if err := os.WriteFile(plain, key, 0o600); err != nil {
		return nil, err
	}
	return key, nil
}
