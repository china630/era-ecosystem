package main

import (
	"fmt"
	"os"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: verify-exe <path-to-exe>")
		os.Exit(2)
	}
	info, err := Verify(os.Args[1])
	if err != nil {
		fmt.Fprintln(os.Stderr, "FAIL:", err)
		os.Exit(1)
	}
	fmt.Printf("OK Subsystem=%s version=%s hasIcon=%v size=%d\n",
		info.Subsystem, info.Version, info.HasIcon, info.Size)
}
