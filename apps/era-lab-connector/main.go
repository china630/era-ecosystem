package main

import (
	"embed"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"runtime/debug"
	"sync"
	"time"

	_ "time/tzdata"

	"era/lab-connector/internal/app"
	"era/lab-connector/internal/core/capture"
	"era/lab-connector/internal/core/logx"
	"era/lab-connector/internal/core/paths"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"gopkg.in/yaml.v3"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	defer func() {
		if r := recover(); r != nil {
			msg := fmt.Sprintf("ERA Lab Connector crashed: %v\n%s", r, debug.Stack())
			slog.Error(msg)
			nativeAlert("ERA Lab Connector", msg)
		}
	}()

	minimized := flag.Bool("minimized", false, "start hidden to tray (autostart)")
	postUpdate := flag.Bool("post-update", false, "health-check after operator update")
	fromVersion := flag.String("from", "", "previous version for --post-update")
	rolledBack := flag.Bool("rolled-back", false, "started after automatic rollback")
	_ = flag.Bool("capture-only", true, "compat: receive-only (default in 0.2.0)")
	_ = flag.Bool("offline", true, "compat: offline (default in 0.2.0)")
	flag.Parse()

	exe, _ := os.Executable()
	exeDir := filepath.Dir(exe)
	_ = os.WriteFile(filepath.Join(exeDir, "portable.flag"), []byte("1\n"), 0o600)

	layout, err := paths.Resolve(exeDir)
	if err != nil {
		nativeAlert("ERA Lab Connector", err.Error())
		os.Exit(1)
	}
	setupFileLog(layout.Logs)
	ensureCaptureYAML(exeDir)

	svc := app.NewConnectorServiceOpts(app.Options{
		DataRoot:    layout.Root,
		ExeDir:      exeDir,
		CaptureOnly: true,
		Offline:     true,
	})
	if *rolledBack {
		svc.HandleRolledBack()
	}
	if err := svc.StartCapture(); err != nil {
		slog.Error("capture start", "err", err)
	} else {
		slog.Info("receive-only mode active", "version", svc.Version())
	}
	if *postUpdate {
		go svc.HandlePostUpdate(*fromVersion)
	}

	var winMu sync.Mutex
	var current *application.WebviewWindow
	var wailsApp *application.App

	tryFocusWindow := func(w *application.WebviewWindow) (ok bool) {
		defer func() {
			if recover() != nil {
				ok = false
			}
		}()
		w.UnMinimise()
		w.Restore()
		w.Show()
		w.Focus()
		return true
	}

	attachWindow := func(w *application.WebviewWindow) {
		w.RegisterHook(events.Common.WindowClosing, func(ev *application.WindowEvent) {
			quitting := svc.IsQuitting()
			working := svc.Session().LoggedIn || svc.IsUiCaptureOnly()
			if app.ShouldHideToTray(quitting, working) {
				w.Hide()
				ev.Cancel()
				return
			}
			if !quitting && !working {
				// Login screen: confirm quit instead of hiding to tray.
				svc.RequestQuitConfirm()
				ev.Cancel()
				return
			}
			// Confirmed quit/restart: allow the window to close so Quit completes.
		})
		w.OnWindowEvent(events.Common.WindowClosing, func(ev *application.WindowEvent) {
			if ev.IsCancelled() {
				return
			}
			winMu.Lock()
			if current == w {
				current = nil
			}
			winMu.Unlock()
		})
	}

	openWindow := func() {
		slog.Info("tray", "action", "open-window")
		winMu.Lock()
		defer winMu.Unlock()
		if current != nil && tryFocusWindow(current) {
			return
		}
		current = nil
		if wailsApp == nil {
			return
		}
		minW, minH := app.WindowMinSize()
		w := wailsApp.Window.NewWithOptions(application.WebviewWindowOptions{
			Title:            "ERA Lab Connector",
			Width:            1280,
			Height:           800,
			MinWidth:         minW,
			MinHeight:        minH,
			BackgroundColour: application.NewRGB(235, 237, 240),
			URL:              "/",
		})
		attachWindow(w)
		current = w
		tryFocusWindow(w)
	}

	svc.SetWindowHooks(openWindow, func() {
		if wailsApp != nil {
			wailsApp.Quit()
		}
	})

	appOpts := application.Options{
		Name:        "ERA Lab Connector",
		Description: "ERA Clinic laboratory connector",
		Services:    []application.Service{application.NewService(svc)},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "online.era365.labconnector",
			OnSecondInstanceLaunch: func(_ application.SecondInstanceData) {
				openWindow()
			},
			ExitCode: 0,
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
		Windows: application.WindowsOptions{
			DisableQuitOnLastWindowClosed: true,
		},
	}

	wailsApp = application.New(appOpts)

	if tray := wailsApp.SystemTray.New(); tray != nil {
		tray.SetTooltip("ERA Lab Connector 0.4.7")
		tray.OnClick(func() {
			slog.Info("tray", "action", "icon-click")
			openWindow()
		})
		tray.OnDoubleClick(func() {
			slog.Info("tray", "action", "icon-double-click")
			openWindow()
		})
		var rebuildTray func()
		rebuildTray = func() {
			// TODO: refresh tray menu on main thread via Wails Invoke when available from background ticker.
			lang := svc.GetLanguage()
			menu := wailsApp.NewMenu()
			menu.Add(trayLabel(lang, "openWindow")).OnClick(func(*application.Context) {
				slog.Info("tray", "action", "menu-open")
				openWindow()
			})
			st := menu.AddSubmenu(trayLabel(lang, "devices"))
			for _, d := range svc.ListDevices() {
				label := fmt.Sprintf("● %s — %s (%s)", d.Name, d.Status, d.Addr)
				st.Add(label).SetEnabled(false)
			}
			pauseLabel := trayLabel(lang, "pause")
			if svc.IsPaused() {
				pauseLabel = trayLabel(lang, "resume")
			}
			menu.Add(pauseLabel).OnClick(func(*application.Context) {
				slog.Info("tray", "action", "pause-toggle")
				if svc.IsPaused() {
					_ = svc.ResumeReceiving()
				} else {
					svc.RequestPauseConfirm()
				}
				rebuildTray()
			})
			menu.Add(trayLabel(lang, "checkUpdates")).OnClick(func(*application.Context) {
				slog.Info("tray", "action", "check-updates")
				_ = svc.CheckForUpdates()
				openWindow()
			})
			menu.Add(trayLabel(lang, "quit")).OnClick(func(*application.Context) {
				slog.Info("tray", "action", "quit-request")
				svc.RequestQuitConfirm()
			})
			tray.SetMenu(menu)
			sum := svc.GetStatusSummary()
			qs := svc.QueueSummary()
			q := qs.Pending
			att := qs.Attention
			ver := svc.Version()
			tip := fmt.Sprintf("ERA Lab Connector %s — %d/%d", ver, sum.Listening, sum.Total)
			sess := svc.Session()
			if sess.Offline {
				tip = fmt.Sprintf("ERA Lab Connector %s — oflayn", ver)
			} else if !sess.LoggedIn {
				tip = fmt.Sprintf("ERA Lab Connector %s — giriş yoxdur", ver)
			} else if sess.Paired {
				tip = fmt.Sprintf("ERA Lab Connector %s — qoşulub · %d/%d", ver, sum.Listening, sum.Total)
			}
			um := svc.UnmatchedSummary()
			if um.Open > 0 {
				tip = fmt.Sprintf("%s · %s: %d", tip, trayLabel(lang, "unmatched"), um.Open)
			}
			if q > 0 {
				tip = fmt.Sprintf("%s · Növbədə: %d", tip, q)
			}
			if att > 0 {
				tip = fmt.Sprintf("%s · Diqqət: %d", tip, att)
			}
			ub := svc.GetUpdateBanner()
			if ub.Dot {
				tip = fmt.Sprintf("%s · Yeniləmə!", tip)
			}
			if sum.Paused {
				tip = fmt.Sprintf("ERA Lab Connector %s — %s", ver, trayPausedTip(lang))
			}
			if sum.LastError != "" {
				tip = "ERA Lab Connector — error: " + sum.LastError
			}
			tray.SetTooltip(tip)
		}
		rebuildTray()
		go func() {
			t := time.NewTicker(5 * time.Second)
			defer t.Stop()
			for range t.C {
				rebuildTray()
			}
		}()
	}

	if !*minimized {
		openWindow()
	}

	if err := wailsApp.Run(); err != nil {
		svc.StopCapture()
		slog.Error("run", "err", err)
		nativeAlert("ERA Lab Connector", err.Error())
		os.Exit(1)
	}
	svc.StopCapture()
}

func trayLabel(lang, key string) string {
	az := map[string]string{
		"openWindow": "Pəncərəni aç", "devices": "Cihaz statusu", "pause": "Qəbulu dayandır", "resume": "Qəbulu davam et",
		"checkUpdates": "Yeniləmələri yoxla", "quit": "Proqramdan çıx", "unmatched": "Uyğunsuz",
	}
	ru := map[string]string{
		"openWindow": "Открыть окно", "devices": "Статус приборов", "pause": "Пауза приёма", "resume": "Возобновить приём",
		"checkUpdates": "Проверить обновления", "quit": "Выйти", "unmatched": "Несопост.",
	}
	en := map[string]string{
		"openWindow": "Open window", "devices": "Device status", "pause": "Pause receiving", "resume": "Resume receiving",
		"checkUpdates": "Check for updates", "quit": "Quit", "unmatched": "Unmatched",
	}
	switch lang {
	case "ru":
		if v, ok := ru[key]; ok {
			return v
		}
	case "en":
		if v, ok := en[key]; ok {
			return v
		}
	}
	if v, ok := az[key]; ok {
		return v
	}
	return key
}

func trayPausedTip(lang string) string {
	switch lang {
	case "ru":
		return "приём на паузе"
	case "en":
		return "receiving paused"
	default:
		return "qəbul dayandırılıb"
	}
}

func setupFileLog(logsDir string) {
	_ = os.MkdirAll(logsDir, 0o700)
	name := filepath.Join(logsDir, "connector-"+time.Now().Format("20060102")+".log")
	f, err := os.OpenFile(name, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	var w io.Writer = io.Discard
	if err == nil {
		w = f
	}
	// GUI subsystem: do not attach stdout
	slog.SetDefault(slog.New(logx.Handler{Next: slog.NewTextHandler(w, &slog.HandlerOptions{Level: slog.LevelInfo})}))
}

func ensureCaptureYAML(exeDir string) {
	// Always refresh the example next to the exe so an outdated capture.yaml is not mistaken for SoR.
	cfg := capture.DefaultConfig()
	b, err := yaml.Marshal(&cfg)
	if err != nil {
		return
	}
	_ = os.WriteFile(filepath.Join(exeDir, "capture.yaml.example"), b, 0o600)
	dst := filepath.Join(exeDir, "capture.yaml")
	if _, err := os.Stat(dst); err == nil {
		// Existing file wins (may be operator-edited); do not overwrite.
		return
	}
	_ = os.WriteFile(dst, b, 0o600)
}
