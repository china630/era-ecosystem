//go:build windows

package autostart

import (
	"os"
	"path/filepath"

	"golang.org/x/sys/windows/registry"
)

const valueName = "EraLabConnector"

type Windows struct {
	exe string
}

func New(exe string) Autostart {
	if exe == "" {
		exe, _ = os.Executable()
	}
	exe, _ = filepath.Abs(exe)
	return &Windows{exe: exe}
}

func (w *Windows) ExePath() string { return w.exe }

func (w *Windows) Enabled() bool {
	k, err := registry.OpenKey(registry.CURRENT_USER, `Software\Microsoft\Windows\CurrentVersion\Run`, registry.QUERY_VALUE)
	if err != nil {
		return false
	}
	defer k.Close()
	_, _, err = k.GetStringValue(valueName)
	return err == nil
}

func (w *Windows) Set(enabled bool) error {
	k, err := registry.OpenKey(registry.CURRENT_USER, `Software\Microsoft\Windows\CurrentVersion\Run`, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer k.Close()
	if !enabled {
		_ = k.DeleteValue(valueName)
		return nil
	}
	cmd := `"` + w.exe + `" --minimized`
	return k.SetStringValue(valueName, cmd)
}

// SyncPath rewrites registry value when enabled and path drifted (portable move).
func SyncPath(a Autostart) {
	w, ok := a.(*Windows)
	if !ok || !a.Enabled() {
		return
	}
	_ = w.Set(true)
}
