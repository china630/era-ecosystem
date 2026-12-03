//go:build !windows

package autostart

func New(exe string) Autostart {
	return &Fake{Path: exe}
}

func SyncPath(a Autostart) {}
