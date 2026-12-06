/**
 * Wails ConnectorService mock for VITE_MOCK=1 / Playwright.
 * Scenario from ?scenario= rows5|rows500|era500|offline|empty|loggedOut
 */

type AnyFn = (...args: unknown[]) => unknown;

function scenario(): string {
  try {
    return new URLSearchParams(window.location.search).get("scenario") || "rows5";
  } catch {
    return "rows5";
  }
}

/** In-memory settings so SetLanguage survives reload within the same Vite session. */
const mockSettings: { language: string; timezone: string } = {
  language: (() => {
    try {
      const v = localStorage.getItem("era.lis.lang");
      if (v === "az" || v === "ru" || v === "en") return v;
    } catch {
      /* ignore */
    }
    return "en";
  })(),
  timezone: "Asia/Baku",
};

function makeRows(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `row-${i + 1}`,
    patientId: `P${1000 + i}`,
    name: `Patient ${i + 1}`,
    code: i % 3 === 0 ? "LYMPH#" : "WBC",
    value: i % 3 === 0 ? "1.2-3.4" : String((i % 10) + 1),
    unit: i % 3 === 0 ? "10^9/L" : "10^9/L",
    flag: "",
    status: "ready",
  }));
}

function boardList() {
  const s = scenario();
  if (s === "empty") return [];
  if (s === "era500") return [];
  if (s === "offline") return [];
  const n = s === "rows500" ? 500 : 5;
  return Array.from({ length: n }, (_, i) => ({
    patientRefId: `ref-${i + 1}`,
    refCode: `P${1000 + i}`,
    fullName: `Patient ${i + 1}`,
    testCount: 3,
    deviceNames: ["Mindray BC-6000"],
    lastReceivedAt: "2026-12-06T08:00:00Z",
  }));
}

/** Detail payload with known-defect values for test.fail backlog. */
function boardDetail() {
  if (scenario() === "oldServer") {
    return {
      patient: { refCode: "P1000", fullName: "Patient 1" },
      panels: [
        {
          key: "o1:i1",
          serviceCode: "LAB-CBC",
          titleAz: "ÜKT",
          titleEn: "CBC",
          orderItemId: "i1",
          analytes: [{ code: "WBC", labelEn: "WBC", valueRaw: "5.1" }],
        },
      ],
      unordered: [],
    };
  }
  if (scenario() === "panels4") {
    return {
      patient: { refCode: "P1000", fullName: "Patient 1" },
      serverCapabilities: ["board.panelStatus", "send-panels"],
      panels: [
        { key: "a", serviceCode: "QAN-UMA", titleAz: "Qan ÜMA", orderItemId: "a", itemStatus: "READY", sendable: true, expectedCount: 2, receivedCount: 2, analytes: [{ code: "WBC", valueRaw: "5", rawResultId: "r1" }] },
        { key: "b", serviceCode: "QAN-BIO", titleAz: "Qan biokimya", orderItemId: "b", itemStatus: "PARTIAL", sendable: true, expectedCount: 2, receivedCount: 1, missingCodes: ["ALT"], analytes: [{ code: "AST", valueRaw: "20", rawResultId: "r2" }] },
        { key: "c", serviceCode: "QAN-INF", titleAz: "Qan biokimya infeksiyalar", orderItemId: "c", itemStatus: "WAITING", sendable: false, expectedCount: 1, receivedCount: 0, analytes: [] },
        { key: "d", serviceCode: "URINE-PANEL", titleAz: "Sidik analizi", orderItemId: "d", itemStatus: "READY", sendable: true, expectedCount: 1, receivedCount: 1, analytes: [{ code: "U-WBC", labelAz: "Leykositlər", valueRaw: "3-5", unitDisplay: "/HPF", valueType: "QUALITATIVE", rawResultId: "r3" }] },
      ],
      unordered: [{ key: "u", serviceCode: "UNORDERED", titleAz: "Sifarişsiz", analytes: [] }],
    };
  }
  if (scenario() === "scroll") {
    const patients = Array.from({ length: 60 }, (_, i) => ({
      patientRefId: `ref-${i + 1}`,
      refCode: `P${1000 + i}`,
      fullName: `Patient ${i + 1}`,
      testCount: 1,
      deviceNames: ["Bench analyzer"],
      lastReceivedAt: "2026-12-06T08:00:00Z",
    }));
    return { patients, detail: true };
  }
  return {
    patient: { refCode: "P1000", fullName: "Patient 1" },
    serverCapabilities: ["board.panelStatus", "send-panels"],
    panels: [
      {
        key: "o1:i1",
        serviceCode: "LAB-CBC",
        titleEn: "CBC",
        titleAz: "ÜKT",
        orderItemId: "i1",
        itemStatus: "READY",
        sendable: true,
        expectedCount: 2,
        receivedCount: 2,
        instanceNo: 1,
        orderCreatedAt: "2026-12-06T08:00:00Z",
        analytes: [
          { code: "LYMPH#", labelEn: "LYMPH#", valueRaw: "1.2-3.4", unitDisplay: "#", rawResultId: "r1" },
          { code: "WBC", labelEn: "WBC", valueRaw: "5.1", rawResultId: "r2" },
        ],
      },
      {
        key: "o1:i2",
        serviceCode: "LAB-CBC",
        titleEn: "CBC repeat",
        orderItemId: "i2",
        itemStatus: "PARTIAL",
        expectedCount: 2,
        receivedCount: 1,
        isRepeat: true,
        instanceNo: 2,
        missingCodes: ["HGB"],
        analytes: [{ code: "WBC", labelEn: "WBC", valueRaw: "4.9", rawResultId: "r3" }],
      },
    ],
    unordered: [
      {
        key: "orphan",
        serviceCode: "ORPHAN",
        titleEn: "Orphan",
        analytes: [{ code: "X", labelEn: "X", valueRaw: "1", rawResultId: "r9" }],
      },
    ],
    rawResults: [
      {
        id: "r1",
        analyteCode: "LYMPH#",
        valueRaw: "1.2-3.4",
        unitRaw: "#",
        deviceName: "Mindray",
      },
      {
        id: "r2",
        analyteCode: "COLOR",
        valueRaw: "LIGHT_YELLOW",
        unitRaw: "",
        deviceName: "Mindray",
      },
      {
        id: "r3",
        analyteCode: "QUAL",
        valueRaw: "NEGATIVE",
        unitRaw: "",
        deviceName: "Mindray",
      },
    ],
  };
}

function json(data: unknown) {
  return JSON.stringify(data);
}

const ok = { ok: true, code: "", message: "" };

const impl: Record<string, AnyFn> = {
  Session: async () =>
    scenario() === "loggedOut"
      ? { loggedIn: false }
      : { loggedIn: true, user: "mock", orgNo: "0000" },
  GetStatusSummary: async () => ({
    connected: scenario() !== "offline",
    unmatched: scenario() === "empty" ? 0 : 2,
    queue: 0,
    language: "en",
  }),
  GetSettings: async () => ({ ...mockSettings }),
  GetCaptureConfig: async () => ({ listeners: [] }),
  ServiceActive: async () => scenario() !== "pinSet",
  HasServicePIN: async () => scenario() === "pinSet",
  PauseConfirmPending: async () => false,
  QuitConfirmPending: async () => false,
  Version: async () => "0.0.0-mock",
  ListUnmatched: async () => {
    if (scenario() === "empty") return [];
    if (scenario() === "unmatchedFlow") {
      return {
        items: [
          { itemId: "u1", packetId: "p1", receivedAt: "2026-12-06T08:00:00Z", device: "Bench", reason: "bad_id", patientRaw: "", count: 2, reviewed: false },
          { itemId: "u2", packetId: "p2", receivedAt: "2026-12-06T08:01:00Z", device: "Bench", reason: "rejected_code", patientRaw: "P1000", rawName: "XYZ", count: 1, reviewed: false },
          { itemId: "u3", packetId: "p3", receivedAt: "2026-12-06T08:02:00Z", device: "Bench", reason: "not_collected", patientRaw: "P1000", count: 1, reviewed: false, closeReason: "moved_to_board", status: "archived" },
        ],
      };
    }
    return makeRows(3);
  },
  UnmatchedSummary: async () => ({ count: scenario() === "empty" ? 0 : 3 }),
  ListDevices: async () => {
    if (scenario() === "devices") {
      return [
        { name: "A", enabled: true, status: "listening", lastPacketAt: "2026-12-06T08:00:00Z" },
        { name: "B", enabled: true, status: "listening", lastPacketAt: "2026-12-06T08:01:00Z" },
        { name: "C", enabled: true, status: "idle" },
        { name: "D", enabled: false, status: "stopped" },
        { name: "E", enabled: false, status: "stopped" },
      ];
    }
    return [{ id: "dev1", name: "Mindray BC-6000", enabled: true, status: "listening", lastPacketAt: "2026-12-06T08:00:00Z" }];
  },
  ListPackets: async () => [],
  ListArchive: async () => [],
  LisPolicyJSON: async () =>
    json({
      sendPolicy: {
        mode: 'MANUAL',
        source: 'global',
        autoSendEnabled: false,
        devices: [{ lisDeviceId: 'd1', name: 'Mindray BC-6000', mode: 'MANUAL', source: 'device' }],
      },
    }),
  EnqueueCorrectPanelJSON: async () => ok,
  PatientsBoardJSON: async (..._args: unknown[]) => {
    if (scenario() === "era500") return json({ error: "ERA 500" });
    if (scenario() === "offline") return json({ offline: true, error: "offline", patients: [] });
    if (scenario() === "scroll") {
      const items = Array.from({ length: 60 }, (_, i) => ({
        patientRefId: `ref-${i + 1}`,
        refCode: `P${1000 + i}`,
        fullName: `Patient ${i + 1}`,
        testCount: 1,
        deviceNames: ["Bench analyzer"],
        lastReceivedAt: "2026-12-06T08:00:00Z",
      }));
      return json({ items, total: items.length });
    }
    const items = boardList();
    return json({ items, total: items.length });
  },
  PatientBoardJSON: async () => {
    if (scenario() === "scroll") {
      const analytes = Array.from({ length: 30 }, (_, i) => ({
        code: `A${i + 1}`,
        labelEn: `Analyte ${i + 1}`,
        valueRaw: String(i + 1),
        rawResultId: `raw-${i}`,
      }));
      return json({
        patient: { refCode: "P1000", fullName: "Patient 1" },
        serverCapabilities: ["board.panelStatus", "send-panels"],
        panels: Array.from({ length: 6 }, (_, i) => ({
          key: `p${i}`,
          serviceCode: `PANEL-${i}`,
          titleAz: `Panel ${i + 1}`,
          orderItemId: `item-${i}`,
          itemStatus: "READY",
          sendable: true,
          expectedCount: 30,
          receivedCount: 30,
          analytes,
        })),
      });
    }
    return json(boardDetail());
  },
  EnqueueSendPanelJSON: async (_ref: unknown, body: unknown) => {
    let parsed: { allowPartial?: boolean; items?: unknown[] } = {};
    try {
      parsed = JSON.parse(String(body || "{}"));
    } catch {
      parsed = {};
    }
    const w = window as unknown as { __eraSends?: unknown[] };
    w.__eraSends = w.__eraSends || [];
    w.__eraSends.push(parsed);
    if (scenario() === "send409" && !parsed.allowPartial) {
      return { ok: false, code: "PARTIAL_REQUIRES_CONFIRM", message: JSON.stringify({ missing: ["HGB"] }) };
    }
    return ok;
  },
  ListLabOrdersJSON: async () => {
    if (scenario() === "era500") return json({ data: [], error: "ERA 500", total: 0 });
    if (scenario() === "offline") return json({ data: [], offline: true, error: "offline", total: 0 });
    const n = scenario() === "rows500" ? 500 : scenario() === "empty" ? 0 : 5;
    return json({ data: makeRows(n), total: n, page: 1, pageSize: 25 });
  },
  ListLabs: async () => json({ connectors: [] }),
  ListUnmappedTests: async () => [],
  ListQueueJSON: async () => json({ items: [] }),
  ListAuditFilteredJSON: async () => json({ items: [] }),
  ListDiagnosticJournalJSON: async () => {
    if (scenario() === "journal") {
      return json({
        currentStatus: [
          {
            device: "mindray-1",
            kind: "device_error",
            summary: "bind: address already in use",
            at: "2026-12-06T10:00:00.000Z",
          },
        ],
        journal: [
          {
            at: "2026-12-06T09:00:00.000Z",
            atEnd: "2026-12-06T09:12:00.000Z",
            count: 3,
            device: "ERA",
            kind: "heartbeat_fail",
            summary: "timeout",
          },
          {
            at: "2026-12-06T08:30:00.000Z",
            count: 1,
            device: "session",
            kind: "shift_login",
            summary: "labuser",
          },
        ],
      });
    }
    return json({ journal: [], currentStatus: [] });
  },
  ListDiagnosticCatalogJSON: async () => json({ items: [] }),
  GetEraConfigCachedJSON: async () => json({}),
  RefreshEraConfig: async () => ok,
  LocalDeviceLinesJSON: async () => json({ lines: [] }),
  GetLabOrderJSON: async () => json({ id: "o1", status: "ready" }),
  ListSpecimensJSON: async () => json({ items: [] }),
  GetPacketDetail: async () =>
    json({
      meta: {
        device: "Mindray BC-6000",
        protocol: "hl7",
        encoding: "utf-8",
        receivedAt: "2026-12-06T08:00:00.000Z",
        size: 2048,
        notes: { testName: "CBC", comment: "mock note" },
      },
      peek: { text: "MSH|...", hl7Fields: [{ selector: "PID-3", value: "P1000" }] },
    }),
  Login: async () => ok,
  Logout: async () => ok,
  SetLanguage: async (lang: unknown) => {
    const l = String(lang || "");
    if (l === "az" || l === "ru" || l === "en") {
      mockSettings.language = l;
      try {
        localStorage.setItem("era.lis.lang", l);
      } catch {
        /* ignore */
      }
      return true;
    }
    return false;
  },
  SetUiCaptureOnly: async () => undefined,
  ResumeReceiving: async () => ok,
  ResolvePauseConfirm: async () => ok,
  ResolveQuitConfirm: async () => undefined,
  RequestQuitConfirm: async () => undefined,
  BeginQuit: async () => undefined,
  OpenFolder: async () => "/mock",
  DataRoot: async () => "/mock/data",
  ExportCapture: async () => "/mock/export",
  SaveSettings: async () => ok,
  CheckForUpdates: async () => ok,
  ClearOrgPref: async () => ok,
  ResolveClinicURLForOrgCode: async () => ok,
  ChangeServicePIN: async () => ({ ok: true }),
  RemoveServicePIN: async () => ({ ok: true }),
  ServiceUnlock: async (pin: unknown) =>
    String(pin) === "2468" ? { ok: true } : { ok: false, code: "wrong_pin" },
  UpsertCodeMapRule: async () => ok,
  RematchAfterCodeMap: async () => ok,
  EnqueueStaffResults: async () => ok,
  SetLocalSendMode: async () => ok,
  ProbeListenerPort: async () => "",
  ApplyListeners: async () => ({ ok: true }),
  AssignID: async () => ok,
  CloseUnmatched: async () => ok,
  RestoreUnmatched: async () => ok,
  Unbind: async () => ok,
  MarkReviewedKind: async () => ok,
  CollectOrder: async () => ok,
  SaveResults: async () => ok,
  PublishOrder: async () => ok,
  CompleteOrder: async () => ok,
  RetryQueue: async () => ok,
  DeleteQueueItemWithPIN: async () => ok,
  Unpair: async () => ok,
  PairWithCode: async () => ok,
  CreateLab: async () => ok,
  ExportAuditCSV: async () => "",
  VerifyAuditChain: async () => ok,
  ListTestMapRulesJSON: async () => json({ rules: [], unmapped: [] }),
  DeleteTestMapRule: async () => ok,
  AppName: async () => "ERA Lab Connector Mock",
  APIBaseOrError: async () => ["http://127.0.0.1:3203", ""],
};

export const ConnectorService = new Proxy(impl, {
  get(target, prop: string) {
    if (prop in target) return target[prop];
    return async (..._args: unknown[]) => ok;
  },
});

export default { ConnectorService };
