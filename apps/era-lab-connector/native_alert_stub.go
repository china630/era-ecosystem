//go:build !windows

package main

import (
	"fmt"
	"os"
)

func nativeAlert(title, message string) {
	fmt.Fprintf(os.Stderr, "%s: %s\n", title, message)
}

func nativeConfirm(title, message string) bool {
	fmt.Fprintf(os.Stderr, "%s: %s [yes]\n", title, message)
	return true
}
