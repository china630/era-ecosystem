//go:build windows

package crypto

import (
	"fmt"
	"os"
	"path/filepath"
	"unsafe"

	"golang.org/x/sys/windows"
)

func blobFromBytes(b []byte) windows.DataBlob {
	if len(b) == 0 {
		return windows.DataBlob{}
	}
	return windows.DataBlob{
		Size: uint32(len(b)),
		Data: &b[0],
	}
}

func bytesFromBlob(blob windows.DataBlob) []byte {
	if blob.Size == 0 || blob.Data == nil {
		return nil
	}
	out := make([]byte, blob.Size)
	copy(out, unsafe.Slice(blob.Data, blob.Size))
	windows.LocalFree(windows.Handle(unsafe.Pointer(blob.Data)))
	return out
}

// ProtectCurrentUser wraps data with DPAPI CurrentUser scope.
func ProtectCurrentUser(data []byte) ([]byte, error) {
	in := blobFromBytes(data)
	var out windows.DataBlob
	name, err := windows.UTF16PtrFromString("EraLabConnector")
	if err != nil {
		return nil, err
	}
	if err := windows.CryptProtectData(&in, name, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out); err != nil {
		return nil, fmt.Errorf("CryptProtectData: %w", err)
	}
	return bytesFromBlob(out), nil
}

// UnprotectCurrentUser unwraps DPAPI CurrentUser blob.
func UnprotectCurrentUser(blob []byte) ([]byte, error) {
	in := blobFromBytes(blob)
	var out windows.DataBlob
	if err := windows.CryptUnprotectData(&in, nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out); err != nil {
		return nil, fmt.Errorf("CryptUnprotectData: %w", err)
	}
	return bytesFromBlob(out), nil
}

// LoadOrCreateKey loads AES key from DPAPI file or creates one.
func LoadOrCreateKey(keyPath string) ([]byte, error) {
	if err := os.MkdirAll(filepath.Dir(keyPath), 0o700); err != nil {
		return nil, err
	}
	if b, err := os.ReadFile(keyPath); err == nil && len(b) > 0 {
		return UnprotectCurrentUser(b)
	}
	key, err := RandomKey()
	if err != nil {
		return nil, err
	}
	sealed, err := ProtectCurrentUser(key)
	if err != nil {
		return nil, err
	}
	if err := os.WriteFile(keyPath, sealed, 0o600); err != nil {
		return nil, err
	}
	return key, nil
}
