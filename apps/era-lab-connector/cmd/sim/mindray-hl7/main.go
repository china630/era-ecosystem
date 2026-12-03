// SYNTHETIC Mindray ORU^R01 TCP client simulator (MLLP).
package main

import (
	"encoding/hex"
	"flag"
	"fmt"
	"net"
	"os"
	"time"

	"era/lab-connector/internal/core/framer"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:7118", "connector TCP address")
	barcode := flag.String("barcode", "0000123455", "specimen barcode (OBR-2)")
	patient := flag.String("patient", "002615", "patient id written to PID-2 (6 digits; try p-002683 / P002683 / empty / 6)")
	sample := flag.String("sample", "SID1", "sample id written to OBR-3")
	qc := flag.Bool("qc", false, "send QC (MSH-16=2)")
	flag.Parse()

	kind := "0"
	if *qc {
		kind = "2"
	}
	ctrl := fmt.Sprintf("SIM%d", time.Now().Unix()%100000)
	oru := fmt.Sprintf(
		"MSH|^~\\&|BS240|MINDRAY|ERA|CONN|%s||ORU^R01|%s|P|2.3.1||||%s\r"+
			"PID|1|%s\r"+
			"OBR|1|%s|%s||||%s\r"+
			"OBX|1|NM|GLU^Glucose||5.8|mmol/L|3.9-6.1|N|||F\r"+
			"OBX|2|NM|UREA^Urea||4.1|mmol/L|||N|||F\r",
		time.Now().UTC().Format("20060102150405"),
		ctrl,
		kind,
		*patient,
		*barcode,
		*sample,
		time.Now().UTC().Format("20060102150405"),
	)

	conn, err := net.DialTimeout("tcp", *addr, 5*time.Second)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer conn.Close()

	frame := framer.Wrap([]byte(oru))
	if _, err := conn.Write(frame); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	_ = conn.SetReadDeadline(time.Now().Add(3 * time.Second))
	buf := make([]byte, 4096)
	n, err := conn.Read(buf)
	if err != nil {
		fmt.Fprintln(os.Stderr, "read ack:", err)
		os.Exit(1)
	}
	fmt.Printf("SYNTHETIC sent ORU patient=%s barcode=%s sample=%s kind=%s\n", *patient, *barcode, *sample, kind)
	fmt.Printf("ack hex=%s\n", hex.EncodeToString(buf[:n]))
	fmt.Printf("ack text=%q\n", string(buf[:n]))
}
