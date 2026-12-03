import fs from "fs";
import path from "path";

const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1")), "..");
const dir = path.join(root, "internal/core/profile/builtin");
fs.mkdirSync(dir, { recursive: true });

const templates = [
  {
    file: "mindray.bs-240pro.hl7v231.yaml",
    body: `templateKey: mindray.bs-240pro.hl7v231
displayName: Mindray BS-240Pro
status: verified
driver: hl7generic
dialect: mindray-hl7
sendMode: AUTO_SEND
transport:
  type: tcp-server
  port: 7118
  allowedRemoteIps: ["127.0.0.1"]
pipeline:
  framer: mllp
  parser: hl7v2
hostQuery:
  enabled: false
  barcodeField: QRD-8
selectors:
  barcode: OBR-2
  deviceSampleId: OBR-3
  kind:
    field: MSH-16
    map: { "0": patient, "1": calibration, "2": qc }
  testCode: OBX-3.1
  value: OBX-5
  units: OBX-6
  flags: OBX-8
mapping:
  - { device: GLU, era: GLUCOSE, units: mmol/L }
  - { device: ALT, era: ALT, units: U/L }
`,
  },
  {
    file: "wondfo.finecare-plus.capture.yaml",
    body: `templateKey: wondfo.finecare-plus.capture
displayName: Wondfo Finecare Plus
status: unverified
driver: rawcapture
captureMode: true
sendMode: TECH_REVIEW
transport:
  type: tcp-server
  port: 8001
pipeline:
  framer: autodetect
  parser: autodetect
selectors:
  barcode: "[TBD]"
mapping: []
`,
  },
  {
    file: "orphee.mythic18.c2.yaml",
    body: `templateKey: orphee.mythic18.c2
displayName: Orphee Mythic 18
status: draft
enabled: false
driver: mythicc2
sendMode: AUTO_SEND
selectors:
  barcode: SID
mapping: []
`,
  },
  { file: "sysmex.xn-l.astm.yaml", key: "sysmex.xn-l.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "roche.cobas-e411.astm.yaml", key: "roche.cobas-e411.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "roche.cobas-6000.astm.yaml", key: "roche.cobas-6000.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "abbott.architect.astm.yaml", key: "abbott.architect.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "abbott.alinity.astm.yaml", key: "abbott.alinity.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "beckman.dxi.astm.yaml", key: "beckman.dxi.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "siemens.immulite-2000.astm.yaml", key: "siemens.immulite-2000.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "mindray.bc-6000.hl7.yaml", key: "mindray.bc-6000.hl7@1.0.0", driver: "hl7generic", status: "unverified" },
  {
    file: "mindray.bs-480.hl7.yaml",
    key: "mindray.bs-480.hl7@1.0.0",
    driver: "hl7generic",
    status: "unverified",
    extends: "mindray.bs-240pro.hl7v231",
  },
  { file: "sysmex.cs-2500.astm.yaml", key: "sysmex.cs-2500.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "snibe.maglumi.astm.yaml", key: "snibe.maglumi.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
  { file: "biorad.d-10.astm.yaml", key: "biorad.d-10.astm@1.0.0", driver: "astmgeneric", status: "unverified" },
];

for (const t of templates) {
  if (t.body) {
    fs.writeFileSync(path.join(dir, t.file), t.body.replace(/\n/g, "\n"), "utf8");
    continue;
  }
  const body = `templateKey: ${t.key}
displayName: ${t.key}
status: ${t.status}
driver: ${t.driver}
sendMode: TECH_REVIEW
sources: ["docs/era-lab-connector-spec.md#21.6"]
${t.extends ? `extends: ${t.extends}\n` : ""}selectors:
  barcode: "[TBD]"
mapping: []
`;
  fs.writeFileSync(path.join(dir, t.file), body, "utf8");
}

const testdata = path.join(root, "testdata/mindray");
fs.mkdirSync(testdata, { recursive: true });
fs.writeFileSync(
  path.join(testdata, "oru_patient.SYNTHETIC.hl7"),
  `MSH|^~\\&|DEV|LAB|ERA|CONN|20260101120000||ORU^R01|SYN001|P|2.3.1|||0\r` +
    `PID|1||DO NOT LOG PHI||TEST^SYNTHETIC||19800101|M\r` +
    `OBR|1||0000123455|SID-SYN-001||||20260101120000\r` +
    `OBX|1|NM|GLU^Glucose||5.6|mmol/L|3.5-6.1|N||F\r`,
  "utf8"
);

console.log("profiles", templates.length, "testdata ok");