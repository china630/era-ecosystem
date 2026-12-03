package autostart

// Autostart toggles OS login start (Windows registry HKCU Run).
type Autostart interface {
	Enabled() bool
	Set(enabled bool) error
	ExePath() string
}

type Fake struct {
	On   bool
	Path string
}

func (f *Fake) Enabled() bool   { return f.On }
func (f *Fake) ExePath() string { return f.Path }
func (f *Fake) Set(enabled bool) error {
	f.On = enabled
	return nil
}
