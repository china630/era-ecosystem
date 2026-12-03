// SYNTHETIC flood: N ORU frames to stress the connector.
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
	n := flag.Int("n", 100, "message count")
	flag.Parse()

	conn, err := net.DialTimeout("tcp", *addr, 5*time.Second)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer conn.Close()

	for i := 0; i < *n; i++ {
		ctrl := fmt.Sprintf("FLD%05d", i)
		barcode := fmt.Sprintf("%09d", i+1)
		// append Luhn-ish last digit placeholder (sim only; matcher may reject)
		barcode = barcode + "0"
		oru := fmt.Sprintf(
			"MSH|^~\\&|BS240|MINDRAY|ERA|CONN|%s||ORU^R01|%s|P|2.3.1||||0\rOBR|1|%s|S%d||||%s\rOBX|1|NM|GLU||5.0|mmol/L||||F\r",
			time.Now().UTC().Format("20060102150405"), ctrl, barcode, i, time.Now().UTC().Format("20060102150405"),
		)
		if _, err := conn.Write(framer.Wrap([]byte(oru))); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		buf := make([]byte, 2048)
		_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
		_, _ = conn.Read(buf)
	}
	fmt.Printf("flooded %d messages to %s\n", *n, *addr)
}
