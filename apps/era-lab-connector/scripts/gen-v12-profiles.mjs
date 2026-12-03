import fs from "fs";
import path from "path";

const root = "D:/My Projects/era-ecosystem/apps/era-lab-connector";
const write = (rel, content) => {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content.replace(/\r?\n/g, "\n"), "utf8");
  console.log("wrote", rel);
};

write(
  "profiles/schema/profile.v2.json",
  JSON.stringify(
    {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      $id: "era-lab-connector/profile.v2.json",
      title: "ERA Lab Connector device profile v2",
      type: "object",
      required: ["templateKey", "schemaVersion", "status", "driver"],
      properties: {
        templateKey: { type: "string", minLength: 3 },
        schemaVersion: { type: "integer", const: 2 },
        status: { type: "string", enum: ["draft", "unverified", "verified"] },
        driver: {
          type: "string",
          enum: [
            "hl7-generic",
            "astm-generic",
            "raw-capture",
            "mythic-c2",
            "fixed-width",
            "file-csv",
          ],
        },
        dialect: { type: "string" },
        sources: { type: "array", items: { type: "string" } },
        minConnectorVersion: { type: "string" },
        extends: { type: "string" },
        displayName: { type: "string" },
        sendMode: {
          type: "string",
          enum: ["AUTO_SEND", "TECH_REVIEW", "CAPTURE_ONLY", "AUTO_PUBLISH"],
        },
        enabled: { type: "boolean" },
        captureMode: { type: "boolean" },
        device: { type: "object" },
        transport: {
          type: "object",
          properties: {
            type: {
              type: "string",
              enum: ["tcp-server", "tcp-client", "serial", "file-watch"],
            },
          },
        },
        pipeline: { type: "object" },
        hostQuery: { type: "object" },
        selectors: { type: "object" },
        mapping: { type: "array" },
        astm: { type: "object" },
        hl7: { type: "object" },
        kind: { type: "array" },
        valueSpecials: { type: "object" },
        graphics: { type: "string" },
        grouping: { type: "object" },
      },
      additionalProperties: true,
    },
    null,
    2,
  ) + "\n",
);

const templates = [
  {
    file: "profiles/builtin/sysmex/xn-l.astm.yaml",
    body: `# status: unverified — field numbers [уточнить] per live capture
templateKey: sysmex.xn-l.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
dialect: sysmex-astm
sources:
  - "https://pdfcoffee.com/xn-550-series-astm-host-interface-specifications-en-rev6-r315005-pdf-free.html"
device: { vendor: Sysmex, model: "XN-550 / XN-350", category: HEMATOLOGY }
transport: { type: tcp-server, port: 0, allowedRemoteIps: [] }
astm: { lowLevel: auto, frameMax: 63993, checksum: verify, queryResponse: orders }
selectors:
  barcode: "O-4.3 | O-3" # [уточнить]
  testCode: "R-3.5" # [уточнить]
  value: "R-4"
  units: "R-5"
  flags: "R-7"
  observedAt: "R-13"
kind:
  - { when: "O-12 == Q", kind: qc } # [уточнить]
valueSpecials: { "----": ERROR, "++++": OUT_OF_RANGE }
graphics: ignore
mapping: []
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/roche/cobas-e411.astm.yaml",
    body: `templateKey: roche.cobas-e411.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
dialect: roche-astm
sources:
  - "https://www.bikalims.org/downloads/instrument-interface-specifications/cobas-e411-host-interface-manual-us-2016.pdf"
device: { vendor: Roche, model: "cobas e 411", category: IMMUNO }
transport: { type: serial, port: COM1, baud: 9600, dataBits: 8, parity: none, stopBits: 1, handshake: none }
astm: { lowLevel: e1381, frameMax: 247, checksum: verify, queryResponse: orders }
selectors:
  barcode: "O-3"
  devicePosition: "O-4" # [уточнить]
  testCode: "R-3.4" # [уточнить]
  value: "R-4"
  units: "R-5"
  flags: "R-7"
  observedAt: "R-13"
kind:
  - { when: "O-12 == Q", kind: qc }
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/roche/cobas-6000.astm.yaml",
    body: `templateKey: roche.cobas-6000.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
dialect: roche-astm
sources:
  - "https://www.scribd.com/document/255263723/Cobas-6000-Host-Interface-Manual"
device: { vendor: Roche, model: "cobas 6000 / c 311", category: CHEMISTRY }
transport: { type: serial, port: COM1, baud: 9600, dataBits: 8, parity: none, stopBits: 1 } # TCP on field [уточнить]
astm: { lowLevel: e1381, frameMax: 247, queryResponse: orders }
selectors: { barcode: "O-3", testCode: "R-3.4", value: "R-4", units: "R-5", flags: "R-7", observedAt: "R-13" }
grouping: { bySampleKey: ["O-3"], windowSec: 120 }
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/abbott/architect.astm.yaml",
    body: `templateKey: abbott.architect.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
dialect: abbott-astm
sources:
  - "https://yoctobe.com/wp-content/uploads/2025/08/architect1.pdf"
device: { vendor: Abbott, model: "ARCHITECT", category: IMMUNO }
transport: { type: serial, port: COM1, baud: 9600, dataBits: 8, parity: none, stopBits: 1 } # [уточнить]
astm: { lowLevel: e1381, queryResponse: orders }
selectors:
  barcode: "O-3"
  testCode: "R-3.4" # [уточнить]
  testName: "R-3.5"
  value: "R-4"
  units: "R-5"
  flags: "R-7"
  observedAt: "R-13"
finalOnly: { field: "R-3.7", equals: "F" } # [уточнить]
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/abbott/alinity.astm.yaml",
    body: `templateKey: abbott.alinity.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
dialect: abbott-astm
sources:
  - "https://pdfcoffee.com/alinity-interfacing-mannual-astm-pdf-free.html"
device: { vendor: Abbott, model: "Alinity c / ci", category: CHEMISTRY }
transport: { type: tcp-server, port: 0, allowedRemoteIps: [], maxConnections: 1 }
astm: { lowLevel: e1381, queryResponse: orders, maxOutstandingQueries: 1 }
selectors: { barcode: "O-3", testCode: "R-3.4", value: "R-4", units: "R-5", flags: "R-7", observedAt: "R-13" }
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/beckman/dxi.astm.yaml",
    body: `templateKey: beckman.dxi.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
sources:
  - "https://www.beckmancoulter.com/download/file/wsr-228138/C03112AF?type=pdf"
device: { vendor: Beckman Coulter, model: "UniCel DxI 800 / Access 2", category: IMMUNO }
transport: { type: serial, port: COM1, baud: 9600, dataBits: 8, parity: none, stopBits: 1 }
astm: { lowLevel: e1381, queryResponse: orders }
selectors: { barcode: "O-3", testCode: "R-3.4", value: "R-4", units: "R-5", flags: "R-7", observedAt: "R-13" }
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/siemens/immulite-2000.astm.yaml",
    body: `templateKey: siemens.immulite-2000.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
sources:
  - "https://pdfcoffee.com/immulite-2000xpi-lismanual-h-pdf-pdf-free.html"
device: { vendor: Siemens, model: "IMMULITE 2000", category: IMMUNO }
transport: { type: serial, port: COM1, baud: 9600, dataBits: 8, parity: none, stopBits: 1 } # [уточнить]
astm: { lowLevel: e1381, queryResponse: orders }
selectors: { barcode: "O-3", testCode: "R-3.4", value: "R-4", units: "R-5", flags: "R-7", observedAt: "R-13" }
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/mindray/bc-6000.hl7.yaml",
    body: `templateKey: mindray.bc-6000.hl7@1.0.0
schemaVersion: 2
status: unverified
driver: hl7-generic
dialect: mindray-hl7
sources:
  - "https://pdfcoffee.com/bc-6000-series-communication-protocol-v10-english-pdf-free.html"
device: { vendor: Mindray, model: "BC-6000 / BC-6200", category: HEMATOLOGY }
transport: { type: tcp-client, host: "127.0.0.1", port: 0, reconnectBackoff: "5s..60s" }
pipeline: { framer: mllp, parser: hl7v2, hl7: { expectedVersion: "2.3.1", encoding: utf-8 } } # MSH-18 UNICODE [уточнить]
ack: { type: hl7-ack, messageType: "ACK^R01", code: AA, when: after-persist }
hostQuery: { enabled: false, request: "ORM^O01", respond: ["ORR^O02"], deadlineSec: 10 }
selectors:
  barcode: "OBR-3 | OBR-2" # [уточнить]
  testCode: "OBX-3.2 | OBX-3.1" # [уточнить]
  value: "OBX-5"
  units: "OBX-6"
  refRange: "OBX-7"
  flags: "OBX-8"
graphics: ignore
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/mindray/bs-480.hl7.yaml",
    body: `templateKey: mindray.bs-480.hl7@1.0.0
schemaVersion: 2
status: unverified
extends: mindray.bs-240pro.hl7v231
sources:
  - "https://pdfcoffee.com/host-interface-manual-for-bs-800-v10-pdf-free.html"
device: { vendor: Mindray, model: "BS-480 / BS-800", category: CHEMISTRY }
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/sysmex/cs-2500.astm.yaml",
    body: `templateKey: sysmex.cs-2500.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
dialect: sysmex-astm
sources:
  - "https://www.scribd.com/document/492142332/CS-2500-ASTM-Host-Interface-Specifications-for-out-of-US-2-00-DXDCM-0900ac6d80e03f8e-1502296444396"
device: { vendor: Sysmex, model: "CS-2500", category: COAG }
transport: { type: tcp-server, port: 0, allowedRemoteIps: [] }
astm: { lowLevel: auto, queryResponse: orders }
selectors: { barcode: "O-3 | O-4.3", testCode: "R-3.5 | R-3.4", value: "R-4", units: "R-5", flags: "R-7", observedAt: "R-13" }
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/snibe/maglumi.astm.yaml",
    body: `templateKey: snibe.maglumi.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
sources:
  - "https://pdfcoffee.com/1-host-interface-manual-version-11-pdf-free.html"
device: { vendor: Snibe, model: "MAGLUMI 800 / 2000 / X3", category: IMMUNO }
transport: { type: serial, port: COM1, baud: 9600, dataBits: 8, parity: none, stopBits: 1 } # or TCP [уточнить]
astm: { lowLevel: auto, queryResponse: orders }
selectors: { barcode: "O-3", testCode: "R-3.4", value: "R-4", units: "R-5", flags: "R-7", observedAt: "R-13" }
sendMode: TECH_REVIEW
`,
  },
  {
    file: "profiles/builtin/biorad/d-10.astm.yaml",
    body: `templateKey: biorad.d-10.astm@1.0.0
schemaVersion: 2
status: unverified
driver: astm-generic
sources:
  - "https://pdfcoffee.com/d-10-lis-manual-pdf-free.html"
device: { vendor: Bio-Rad, model: "D-10", category: HBA1C }
transport: { type: serial, port: COM1, baud: 9600, dataBits: 8, parity: none, stopBits: 1 } # [уточнить]
astm: { lowLevel: e1381, queryResponse: orders }
selectors: { barcode: "O-3", testCode: "R-3.4", value: "R-4", units: "R-5", flags: "R-7", observedAt: "R-13" }
sendMode: TECH_REVIEW
`,
  },
];

for (const t of templates) write(t.file, t.body);

// Pilot templates under profiles/builtin (canonical path in v1.2)
write(
  "profiles/builtin/mindray/bs-240pro.hl7v231.yaml",
  `templateKey: mindray.bs-240pro.hl7v231
schemaVersion: 2
status: unverified
driver: hl7-generic
dialect: mindray-hl7
displayName: "Mindray BS-240Pro (biochemistry)"
sendMode: AUTO_SEND
device: { vendor: Mindray, model: BS-240Pro, category: CHEMISTRY }
transport:
  type: tcp-server
  port: 7118
  allowedRemoteIps: []
pipeline:
  framer: mllp
  parser: hl7v2
hostQuery:
  enabled: false
  barcodeField: "QRD-8"
selectors:
  barcode: "OBR-2"
  deviceSampleId: "OBR-3"
  kind:
    field: "MSH-16"
    map: { "0": patient, "1": calibration, "2": qc }
  testCode: "OBX-3.1"
  value: "OBX-5"
  units: "OBX-6"
  flags: "OBX-8"
mapping: []
`,
);

write(
  "profiles/builtin/wondfo/finecare-plus.capture.yaml",
  `templateKey: wondfo.finecare-plus.capture
schemaVersion: 2
status: draft
driver: raw-capture
displayName: "Wondfo Finecare Plus (capture)"
sendMode: CAPTURE_ONLY
captureMode: true
enabled: true
device: { vendor: Wondfo, model: "Finecare Plus", category: POCT }
transport:
  type: tcp-server
  port: 8001
  allowedRemoteIps: []
pipeline:
  framer: autodetect
  parser: autodetect
selectors:
  barcode: "" # [уточнить by raw capture]
mapping: []
`,
);

write(
  "profiles/builtin/orphee/mythic18.c2.yaml",
  `templateKey: orphee.mythic18.c2
schemaVersion: 2
status: draft
driver: mythic-c2
displayName: "Orphee Mythic 18 (hematology)"
sendMode: AUTO_SEND
enabled: false
device: { vendor: Orphee, model: "Mythic 18", category: HEMATOLOGY }
transport:
  type: tcp-server
  port: 8002
  allowedRemoteIps: []
pipeline:
  framer: mythic-c2
  parser: mythic-c2
selectors:
  barcode: "SID"
mapping: []
`,
);

write(
  "internal/core/transport/tcpclient.go",
  `package transport

import (
	"context"
	"errors"
	"io"
	"net"
	"time"
)

// TCPClient dials an instrument that acts as TCP server (e.g. Mindray BC-6000, Atellica).
type TCPClient struct {
	Addr             string
	ReconnectMin     time.Duration
	ReconnectMax     time.Duration
	OnConn           func(net.Conn)
}

func (c *TCPClient) Run(ctx context.Context) error {
	if c.Addr == "" {
		return errors.New("tcp-client: empty addr")
	}
	min := c.ReconnectMin
	if min <= 0 {
		min = 5 * time.Second
	}
	max := c.ReconnectMax
	if max <= 0 {
		max = 60 * time.Second
	}
	backoff := min
	for {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		d := net.Dialer{Timeout: 10 * time.Second}
		conn, err := d.DialContext(ctx, "tcp", c.Addr)
		if err != nil {
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(backoff):
			}
			backoff *= 2
			if backoff > max {
				backoff = max
			}
			continue
		}
		backoff = min
		if c.OnConn != nil {
			c.OnConn(conn)
		} else {
			_, _ = io.Copy(io.Discard, conn)
		}
		_ = conn.Close()
	}
}
`,
);

write(
  "internal/core/transport/serial.go",
  `package transport

import (
	"errors"
	"io"
)

// Port is the serial abstraction. Production uses go.bug.st/serial; tests use io.Pipe.
type Port interface {
	io.ReadWriteCloser
}

// SerialConfig comes from profile.transport when type=serial.
type SerialConfig struct {
	Port     string
	Baud     int
	DataBits int
	Parity   string
	StopBits int
	Handshake string
}

// ErrSerialNotWired is returned until C16 wires go.bug.st/serial behind build tags.
var ErrSerialNotWired = errors.New("serial: real COM ports not opened in MVP tests; use Port interface / pipe")

// OpenSerial is a stub for wave-1. Real open happens behind OS build tags later.
func OpenSerial(cfg SerialConfig) (Port, error) {
	return nil, ErrSerialNotWired
}
`,
);

write(
  "internal/core/driver/astmgeneric/stub.go",
  `package astmgeneric

import "errors"

// ErrNotImplemented marks wave-1 ASTM driver work (prompt C15).
var ErrNotImplemented = errors.New("astm-generic: not implemented yet; see era-lab-connector-spec.md §7 and §21")

// Driver is the ASTM family entry point (E1381 + E1394). Dialects are data in profiles.
type Driver struct{}

func (d *Driver) Name() string { return "astm-generic" }
`,
);

write(
  "internal/core/driver/hl7generic/driver.go",
  `package hl7generic

// Driver wraps the shared HL7/MLLP pipeline used by Mindray, Human 5D, Atellica HL7, etc.
// Dialect-specific behaviour lives in profile data (kind map, encoding, graphics: ignore).
type Driver struct{}

func (d *Driver) Name() string { return "hl7-generic" }
`,
);

write(
  "internal/core/driver/rawcapture/driver.go",
  `package rawcapture

// Driver stores raw bytes for unknown protocols (Finecare, Boditech, Getein, …).
type Driver struct{}

func (d *Driver) Name() string { return "raw-capture" }
`,
);

write(
  "internal/core/driver/mythicc2/stub.go",
  `package mythicc2

import "errors"

// ErrNotImplemented — Mythic C2 is out of MVP live traffic (needs service password).
var ErrNotImplemented = errors.New("mythic-c2: not implemented; see era-lab-connector-spec.md §7.4")

type Driver struct{}

func (d *Driver) Name() string { return "mythic-c2" }
`,
);

console.log("v1.2 profiles+drivers ok");
