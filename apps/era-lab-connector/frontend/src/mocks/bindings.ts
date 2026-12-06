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
  return {
    patient: { refCode: "P1000", fullName: "Patient 1" },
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
  ServiceActive: async () => true,
  HasServicePIN: async () => false,
  PauseConfirmPending: async () => false,
  QuitConfirmPending: async () => false,
  Version: async () => "0.0.0-mock",
  ListUnmatched: async () => (scenario() === "empty" ? [] : makeRows(3)),
  UnmatchedSummary: async () => ({ count: scenario() === "empty" ? 0 : 3 }),
  ListDevices: async () => [{ id: "dev1", name: "Mindray BC-6000" }],
  ListPackets: async () => [],
  ListArchive: async () => [],
  PatientsBoardJSON: async () => {
    if (scenario() === "era500") return json({ error: "ERA 500" });
    if (scenario() === "offline") return json({ offline: true, error: "offline", patients: [] });
    return json({ patients: boardList(), total: boardList().length });
  },
  PatientBoardJSON: async () => json(boardDetail()),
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
  GetPacketDetail: async () => ({}),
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
  ServiceUnlock: async () => ({ ok: true }),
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
