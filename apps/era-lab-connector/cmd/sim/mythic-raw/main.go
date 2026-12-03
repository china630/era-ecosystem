// SYNTHETIC Mythic 18-style TCP client — C2-like payload for capture tests.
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
	addr := flag.String("addr", "127.0.0.1:8002", "connector TCP address")
	sid := flag.String("sid", "002615", "SID token (sample ref; not used for patient match)")
	pid := flag.String("pid", "002615", "PID token (try p-002683 / P002683 / empty / 6)")
	complete := flag.Bool("complete", false, "append END_RESULT;0000 so framer marks complete")
	flag.Parse()

	payload := fmt.Sprintf(
		"MYTHIC 1;;RESULT\rDATE;%s\rTIME;%s\rMODE;NORMAL\rUNIT;1\rSEQ;1;0\rSID;%s\rPID;%s\rID;\rTYPE;STANDARD\rTEST;LMG\rOPERATOR;\rWBC;6.1  ;;;2.0  ;4.0  ;12.0 ;15.0  \r",
		time.Now().Format("02/01/2006"),
		time.Now().Format("15:04:05"),
		*sid,
		*pid,
	)
	if *complete {
		payload += "END_RESULT;0000\r"
	}

	conn, err := net.DialTimeout("tcp", *addr, 5*time.Second)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	defer conn.Close()
	n, err := conn.Write([]byte(payload))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	_ = conn.SetReadDeadline(time.Now().Add(2 * time.Second))
	buf := make([]byte, 256)
	an, aerr := conn.Read(buf)
	fmt.Printf("SYNTHETIC mythic-raw sent %d bytes sid=%s pid=%s to %s\n", n, *sid, *pid, *addr)
	if aerr == nil && an > 0 {
		fmt.Printf("ack hex=%s text=%q\n", hex.EncodeToString(buf[:an]), string(buf[:an]))
	} else {
		fmt.Printf("ack: %v\n", aerr)
	}
}
