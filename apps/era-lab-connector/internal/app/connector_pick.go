package app

import (
	"errors"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// PickDirectory opens a native folder picker (empty string when cancelled).
func (s *ConnectorService) PickDirectory(title string) (string, error) {
	app := application.Get()
	if app == nil {
		return "", errors.New("application not available")
	}
	dlg := app.Dialog.OpenFileWithOptions(&application.OpenFileDialogOptions{
		Title:                title,
		CanChooseDirectories: true,
		CanChooseFiles:       false,
	})
	path, err := dlg.PromptForSingleSelection()
	if err != nil {
		return "", err
	}
	return path, nil
}
