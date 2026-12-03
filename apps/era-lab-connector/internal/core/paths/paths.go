package paths

import (
	"os"
	"path/filepath"
)

// Layout holds on-disk directories for the connector.
type Layout struct {
	Root    string
	Data    string
	Logs    string
	Raw     string
	Backup  string
	Keys    string
	DBPath  string
	KeyPath string
}

// Resolve returns portable layout when portable.flag exists beside the executable,
// otherwise %LocalAppData%\EraLabConnector.
func Resolve(exeDir string) (Layout, error) {
	portable := false
	if exeDir != "" {
		if _, err := os.Stat(filepath.Join(exeDir, "portable.flag")); err == nil {
			portable = true
		}
	}
	var root string
	if portable {
		root = filepath.Join(exeDir, "data")
	} else {
		base, err := os.UserCacheDir()
		if err != nil {
			return Layout{}, err
		}
		root = filepath.Join(base, "EraLabConnector")
	}
	l := Layout{
		Root:    root,
		Data:    filepath.Join(root, "data"),
		Logs:    filepath.Join(root, "logs"),
		Raw:     filepath.Join(root, "raw"),
		Backup:  filepath.Join(root, "backup"),
		Keys:    filepath.Join(root, "keys"),
		DBPath:  filepath.Join(root, "data", "connector.db"),
		KeyPath: filepath.Join(root, "keys", "db.key.dpapi"),
	}
	for _, d := range []string{l.Data, l.Logs, l.Raw, l.Backup, l.Keys} {
		if err := os.MkdirAll(d, 0o700); err != nil {
			return Layout{}, err
		}
	}
	return l, nil
}
