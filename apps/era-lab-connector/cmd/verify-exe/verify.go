package main

import (
	"debug/pe"
	"fmt"
	"os"
)

type Info struct {
	Subsystem string
	Version   string
	HasIcon   bool
	Size      int64
}

func Verify(path string) (Info, error) {
	st, err := os.Stat(path)
	if err != nil {
		return Info{}, err
	}
	f, err := pe.Open(path)
	if err != nil {
		return Info{}, err
	}
	defer f.Close()
	info := Info{Size: st.Size()}
	switch oh := f.OptionalHeader.(type) {
	case *pe.OptionalHeader64:
		info.Subsystem = subsystemName(oh.Subsystem)
		if oh.Subsystem != 2 {
			return info, fmt.Errorf("subsystem=%d want IMAGE_SUBSYSTEM_WINDOWS_GUI (2)", oh.Subsystem)
		}
	case *pe.OptionalHeader32:
		info.Subsystem = subsystemName(oh.Subsystem)
		if oh.Subsystem != 2 {
			return info, fmt.Errorf("subsystem=%d want GUI (2)", oh.Subsystem)
		}
	default:
		return info, fmt.Errorf("no optional header")
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return info, err
	}
	if containsASCII(raw, "0.4.0") {
		info.Version = "0.4.0"
	} else {
		return info, fmt.Errorf("version string 0.4.0 not found in binary")
	}
	info.HasIcon = hasIconDir(f) || containsASCII(raw, "ICON")
	if !info.HasIcon {
		return info, fmt.Errorf("icon resource not detected")
	}
	return info, nil
}

func subsystemName(v uint16) string {
	if v == 2 {
		return "GUI"
	}
	if v == 3 {
		return "Console"
	}
	return fmt.Sprintf("%d", v)
}

func containsASCII(b []byte, s string) bool {
	needle := []byte(s)
	for i := 0; i+len(needle) <= len(b); i++ {
		ok := true
		for j := 0; j < len(needle); j++ {
			if b[i+j] != needle[j] {
				ok = false
				break
			}
		}
		if ok {
			return true
		}
	}
	return false
}

func hasIconDir(f *pe.File) bool {
	for _, s := range f.Sections {
		if s.Name == ".rsrc" {
			return true
		}
	}
	return false
}
