// SYNTHETIC chaos: garbage between MLLP frames and oversized partials.
package main

import (
	"flag"
	"fmt"
	"net"
	"os"
	"time"

	"era/lab-connector/internal/core/framer"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:7118", "connector TCP address")
	flag.Parse()

	conn, err := net.DialTimeout("tcp", *addr, 5*time.Second)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer conn.Close()

	_, _ = conn.Write([]byte("GARBAGE\x00\x01BEFORE"))
	good := "MSH|^~\\&|BS240|MINDRAY|ERA|CONN|20260101120000||ORU^R01|CHAOS1|P|2.3.1||||0\rOBR|1|0000123455|S1||||20260101120000\rOBX|1|NM|GLU||5.1|mmol/L||||F\r"
	_, _ = conn.Write(framer.Wrap([]byte(good)))
	_, _ = conn.Write([]byte{0x0B, 'M', 'S', 'H'}) // incomplete frame
	fmt.Printf("chaos bytes sent to %s\n", *addr)
}
