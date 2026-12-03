package update

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"time"
)

// SwapAndRelaunch renames current exe to .old, places newExe as current, starts new with --post-update.
func SwapAndRelaunch(exePath, newExe, fromVersion string) error {
	if runtime.GOOS != "windows" {
		return fmt.Errorf("update apply only supported on windows")
	}
	oldPath := exePath + ".old.exe"
	// Normalize: prefer sibling name era-lab-connector.old.exe
	dir := filepath.Dir(exePath)
	base := filepath.Base(exePath)
	oldPath = filepath.Join(dir, trimExt(base)+".old.exe")

	_ = os.Remove(oldPath)
	if err := os.Rename(exePath, oldPath); err != nil {
		return fmt.Errorf("rename current: %w", err)
	}
	if err := copyFile(newExe, exePath); err != nil {
		_ = os.Rename(oldPath, exePath)
		return fmt.Errorf("place new: %w", err)
	}
	_ = os.Remove(newExe)

	cmd := exec.Command(exePath, "--post-update", "--from="+fromVersion)
	cmd.Dir = dir
	if err := cmd.Start(); err != nil {
		_ = os.Remove(exePath)
		_ = os.Rename(oldPath, exePath)
		return fmt.Errorf("start new: %w", err)
	}
	return nil
}

func Rollback(exePath string) error {
	dir := filepath.Dir(exePath)
	base := filepath.Base(exePath)
	oldPath := filepath.Join(dir, trimExt(base)+".old.exe")
	if _, err := os.Stat(oldPath); err != nil {
		return err
	}
	_ = os.Remove(exePath)
	if err := os.Rename(oldPath, exePath); err != nil {
		return err
	}
	cmd := exec.Command(exePath, "--rolled-back")
	cmd.Dir = dir
	return cmd.Start()
}

func CleanupOld(exePath string) {
	dir := filepath.Dir(exePath)
	base := filepath.Base(exePath)
	oldPath := filepath.Join(dir, trimExt(base)+".old.exe")
	_ = os.Remove(oldPath)
}

func trimExt(name string) string {
	ext := filepath.Ext(name)
	if ext == "" {
		return name
	}
	return name[:len(name)-len(ext)]
}

func copyFile(src, dst string) error {
	in, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	tmp := dst + ".tmp"
	if err := os.WriteFile(tmp, in, 0o755); err != nil {
		return err
	}
	_ = os.Remove(dst)
	return os.Rename(tmp, dst)
}

// SelfHealthOK is a lightweight post-update gate (DB open + listeners expected later by caller).
func SelfHealthOK(deadline time.Duration, check func() error) error {
	until := time.Now().Add(deadline)
	var last error
	for time.Now().Before(until) {
		if err := check(); err == nil {
			return nil
		} else {
			last = err
		}
		time.Sleep(500 * time.Millisecond)
	}
	if last == nil {
		last = fmt.Errorf("health timeout")
	}
	return last
}
