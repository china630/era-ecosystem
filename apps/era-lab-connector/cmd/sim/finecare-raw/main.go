// SYNTHETIC Finecare bare-HL7 TCP client (FS-114 style).
package main

import (
	"encoding/hex"
	"flag"
	"fmt"
	"net"
	"os"
	"time"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8001", "connector TCP address")
	patient := flag.String("patient", "002615", "OBR-3 patient id (try p-002683 / P002683 / empty / 6)")
	flag.Parse()

	ctrl := fmt.Sprintf("%d", time.Now().Unix()%100000)
	ts := time.Now().Format("20060102150405")
	payload := fmt.Sprintf(
		"MSH|^~\\&|QIAnalyzer|FS114||^^|%s||ORU^R01^ORU_R01|%s|P|2.4||||0|CHN|Unicode||||\r"+
			"OBR|SIM_%s||%s||||%s\r"+
			"OBX|1|NM|27|T3|2.74|nmol/L|1.23-3.07|T3^27|||F||2.74|%s||||||\r",
		ts, ctrl, *patient, *patient, ts, ts,
	)

	conn, err := net.DialTimeout("tcp", *addr, 5*time.Second)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer conn.Close()
	if _, err := conn.Write([]byte(payload)); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	_ = conn.SetReadDeadline(time.Now().Add(3 * time.Second))
	buf := make([]byte, 4096)
	n, err := conn.Read(buf)
	fmt.Printf("SYNTHETIC finecare-raw patient=%s to %s\n", *patient, *addr)
	if err != nil {
		fmt.Printf("ack: %v\n", err)
		return
	}
	fmt.Printf("ack hex=%s\n", hex.EncodeToString(buf[:n]))
	fmt.Printf("ack text=%q\n", string(buf[:n]))
}
