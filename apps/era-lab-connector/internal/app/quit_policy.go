package app

// ShouldHideToTray reports whether WindowClosing must Hide+Cancel (tray)
// instead of allowing a real process exit.
//
// authenticated: staff session logged in OR capture-only receive mode (working reason to stay in tray).
// loginScreen: true when the UI shows the login form (no session and not capture-only).
func ShouldHideToTray(quitting, authenticated bool) bool {
	if quitting {
		return false
	}
	if !authenticated {
		// Login screen: × / Alt+F4 must not hide to tray — request quit confirm instead.
		return false
	}
	return true
}
