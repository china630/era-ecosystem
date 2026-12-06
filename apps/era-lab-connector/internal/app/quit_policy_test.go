package app

import "testing"

func TestShouldHideToTray(t *testing.T) {
	cases := []struct {
		name          string
		quitting      bool
		authenticated bool
		wantHide      bool
	}{
		{name: "login_screen_no_hide", quitting: false, authenticated: false, wantHide: false},
		{name: "working_session_hides", quitting: false, authenticated: true, wantHide: true},
		{name: "confirmed_quit_allows_close", quitting: true, authenticated: true, wantHide: false},
		{name: "confirmed_quit_from_login", quitting: true, authenticated: false, wantHide: false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := ShouldHideToTray(tc.quitting, tc.authenticated); got != tc.wantHide {
				t.Fatalf("ShouldHideToTray(%v,%v)=%v want %v", tc.quitting, tc.authenticated, got, tc.wantHide)
			}
		})
	}
}
