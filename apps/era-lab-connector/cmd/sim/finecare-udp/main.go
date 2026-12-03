// SYNTHETIC Finecare FS-113 style UDP datagram (manual sample line).
package main

import (
	"flag"
	"fmt"
	"net"
	"os"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:20035", "connector UDP address")
	payload := flag.String("payload", "FF&1&<0.5&0.93&2012-07-30 13:59:33& Whole Range CRP&EE", "SYNTHETIC Finecare line")
	flag.Parse()

	conn, err := net.Dial("udp", *addr)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer conn.Close()
	n, err := conn.Write([]byte(*payload))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Printf("SYNTHETIC finecare-udp sent %d bytes to %s\n", n, *addr)
}
