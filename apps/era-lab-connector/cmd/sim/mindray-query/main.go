// SYNTHETIC Mindray host-query client: QRY^Q02 then expect QCK/DSR.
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
	barcode := flag.String("barcode", "0000123455", "QRD-8 barcode")
	flag.Parse()

	ctrl := fmt.Sprintf("QRY%d", time.Now().Unix()%100000)
	qry := fmt.Sprintf(
		"MSH|^~\\&|BS240|MINDRAY|ERA|CONN|%s||QRY^Q02|%s|P|2.3.1\r"+
			"QRD|%s|R|I|%s|||||OTH\r"+
			"QRF|BS240|||",
		time.Now().UTC().Format("20060102150405"),
		ctrl,
		time.Now().UTC().Format("20060102150405"),
		*barcode,
	)

	conn, err := net.DialTimeout("tcp", *addr, 5*time.Second)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer conn.Close()
	if _, err := conn.Write(framer.Wrap([]byte(qry))); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	_ = conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	buf := make([]byte, 8192)
	n, err := conn.Read(buf)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Printf("query barcode=%s\nresponse=%q\n", *barcode, string(buf[:n]))
}
