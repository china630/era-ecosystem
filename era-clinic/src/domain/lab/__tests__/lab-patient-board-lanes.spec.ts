const prismaMock = {
  patientRef: { findFirst: jest.fn(), findMany: jest.fn() },
  labOrder: { findMany: jest.fn() },
  labRawResult: { findMany: jest.fn(), groupBy: jest.fn() },
  labResult: { findMany: jest.fn() },
  user: { findMany: jest.fn() },
  lisDevice: { findMany: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@era/satellite-kit/time", () => ({
  bakuDayBounds: (ymd: string) => ({
    start: new Date(`${ymd}T00:00:00.000Z`),
    end: new Date(`${ymd}T23:59:59.999Z`),
  }),
}));

import { getPatientBoardDetail, listPatientBoardIndex } from "@/domain/lab/lab-patient-board.service";

function analyte(code: string) {
  return {
    code,
    labelEn: code,
    labelRu: code,
    labelAz: code,
    unit: null,
    sortOrder: 0,
    section: null,
    decimals: null,
    valueType: "NUMERIC",
    refMin: null,
    refMax: null,
    normTextEn: null,
  };
}

function service(opts: {
  code: string;
  title: string;
  kind: string;
  menuSurface: string | null;
  analytes: ReturnType<typeof analyte>[];
}) {
  return {
    code: opts.code,
    kind: opts.kind,
    menuSurface: opts.menuSurface,
    titleEn: opts.title,
    titleRu: opts.title,
    titleAz: opts.title,
    fulfillRequiredCodesJson: null,
    modality: {
      code: opts.kind.toUpperCase(),
      kind: opts.kind,
      titleEn: opts.title,
      titleRu: opts.title,
      titleAz: opts.title,
    },
    analytes: opts.analytes,
  };
}

function item(id: string, svc: ReturnType<typeof service>, sortOrder = 1) {
  return {
    id,
    sortOrder,
    serviceCode: svc.code,
    results: [],
    diagnosticService: svc,
  };
}

describe("lab board lanes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.lisDevice.findMany.mockResolvedValue([]);
    prismaMock.user.findMany.mockResolvedValue([]);
    prismaMock.labResult.findMany.mockResolvedValue([]);
  });

  it("keeps ordered lab panels separate and drops imaging from the board", async () => {
    const created = new Date("2026-12-06T08:00:00Z");
    prismaMock.patientRef.findFirst.mockResolvedValue({
      id: "pat-1",
      refCode: "P-002688",
      fullName: "Board Patient",
    });
    prismaMock.labOrder.findMany.mockResolvedValue([
      {
        id: "order-1",
        patientRefId: "pat-1",
        status: "ORDERED",
        testCode: "BUNDLE",
        createdAt: created,
        collectedAt: null,
        items: [
          item("uma", service({ code: "QAN-UMA", title: "Qan ÜMA", kind: "lab_panel", menuSurface: "LAB", analytes: [analyte("WBC"), analyte("HGB")] })),
          item("bio", service({ code: "QAN-BIO", title: "Qan biokimya", kind: "lab_panel", menuSurface: "LAB", analytes: [analyte("ALT")] }), 2),
          item("inf", service({ code: "QAN-INF", title: "Qan biokimya infeksiyalar", kind: "lab_panel", menuSurface: "LAB", analytes: [analyte("CRP")] }), 3),
          item("urine", service({ code: "URINE-PANEL", title: "Sidik analizi", kind: "lab_panel", menuSurface: "LAB", analytes: [analyte("U-WBC")] }), 4),
          item("ecg", service({ code: "CARDIO-ECG", title: "EKQ (12 aparat)", kind: "functional", menuSurface: "DIAGNOSTIC", analytes: [] }), 5),
          item("us", service({ code: "USG-PELVIS", title: "Qarın boşluğu və kiçik çanaq USM", kind: "imaging", menuSurface: null, analytes: [] }), 6),
        ],
      },
    ]);
    prismaMock.labRawResult.findMany.mockResolvedValue([
      {
        id: "raw-extra",
        deviceCode: "EXTRA",
        analyteCode: "EXTRA",
        valueRaw: "9",
        unitRaw: null,
        source: "INSTRUMENT",
        distState: "STORED",
        observedAt: created,
        receivedAt: created,
        labResultId: null,
        labOrderIdHint: null,
        deviceName: "Bench",
        lisDeviceId: null,
        vendor: null,
        model: null,
        protocol: null,
        connectorId: null,
        refRaw: null,
        enteredByUserId: null,
        editedByUserId: null,
        editReason: null,
        supersededAt: null,
        conflictLabResultId: null,
        originRawResultId: null,
      },
    ]);

    const detail = await getPatientBoardDetail({ organizationId: "org-1", ref: "002688" });
    expect(detail.panels.map((p) => p.titleAz)).toEqual([
      "Qan ÜMA",
      "Qan biokimya",
      "Qan biokimya infeksiyalar",
      "Sidik analizi",
    ]);
    expect(detail.panels.map((p) => p.serviceCode)).toEqual(["QAN-UMA", "QAN-BIO", "QAN-INF", "URINE-PANEL"]);
    expect(JSON.stringify(detail.panels)).not.toMatch(/EKQ|USM|CARDIO-ECG|USG-PELVIS/);
    expect(detail.unordered[0]?.serviceCode).toBe("UNORDERED");
    expect(detail.unordered[0]?.analytes.map((a) => a.code)).toContain("EXTRA");
    expect(detail.serverCapabilities).toEqual(expect.arrayContaining(["board.panelStatus"]));
    expect(detail.panels.every((p) => p.laneKind === "lab")).toBe(true);
    expect(detail.panels[0]?.analytes[0]?.valueType).toBe("NUMERIC");
  });

  it("numbers a repeated panel as a second instance", async () => {
    const created = new Date("2026-12-06T09:00:00Z");
    const later = new Date("2026-12-06T11:00:00Z");
    const cbc = service({
      code: "CBC-PANEL",
      title: "CBC",
      kind: "lab_panel",
      menuSurface: "LAB",
      analytes: [analyte("WBC")],
    });
    prismaMock.patientRef.findFirst.mockResolvedValue({
      id: "pat-1",
      refCode: "P-1",
      fullName: "Repeat Patient",
    });
    prismaMock.labOrder.findMany.mockResolvedValue([
      {
        id: "order-a",
        patientRefId: "pat-1",
        status: "IN_PROGRESS",
        testCode: "CBC-PANEL",
        createdAt: created,
        collectedAt: created,
        items: [item("cbc-1", cbc)],
      },
      {
        id: "order-b",
        patientRefId: "pat-1",
        status: "ORDERED",
        testCode: "CBC-PANEL",
        createdAt: later,
        collectedAt: null,
        items: [item("cbc-2", cbc)],
      },
    ]);
    prismaMock.labRawResult.findMany.mockResolvedValue([]);

    const detail = await getPatientBoardDetail({ organizationId: "org-1", ref: "1" });
    const repeat = detail.panels.find((p) => p.orderItemId === "cbc-2");
    expect(detail.panels).toHaveLength(2);
    expect(repeat?.instanceNo).toBe(2);
    expect(repeat?.isRepeat).toBe(true);
  });

  it("does not count imaging panels on the index", async () => {
    const receivedAt = new Date("2026-12-06T12:00:00Z");
    prismaMock.labRawResult.groupBy.mockResolvedValueOnce([
      { patientRefId: "pat-1", _max: { receivedAt }, _count: { _all: 1 } },
    ]).mockResolvedValueOnce([]);
    const mixedOrder = {
      id: "order-1",
      patientRefId: "pat-1",
      testCode: "CARDIO-ECG",
      status: "ORDERED",
      createdAt: receivedAt,
      items: [
        {
          id: "ecg",
          sortOrder: 1,
          serviceCode: "CARDIO-ECG",
          results: [],
          diagnosticService: {
            code: "CARDIO-ECG",
            kind: "functional",
            menuSurface: "DIAGNOSTIC",
            fulfillRequiredCodesJson: null,
            titleEn: "EKQ",
            titleRu: "EKQ",
            titleAz: "EKQ",
            modality: { kind: "functional" },
            analytes: [{ code: "ECG-TRACE" }],
          },
        },
        {
          id: "uma",
          sortOrder: 2,
          serviceCode: "QAN-UMA",
          results: [],
          diagnosticService: {
            code: "QAN-UMA",
            kind: "lab_panel",
            menuSurface: "LAB",
            fulfillRequiredCodesJson: null,
            titleEn: "Qan ÜMA",
            titleRu: "Qan ÜMA",
            titleAz: "Qan ÜMA",
            modality: { kind: "lab_panel" },
            analytes: [{ code: "WBC" }],
          },
        },
      ],
    };
    prismaMock.labOrder.findMany.mockResolvedValueOnce([mixedOrder]).mockResolvedValueOnce([mixedOrder]);
    prismaMock.labRawResult.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        id: "raw-wbc",
        patientRefId: "pat-1",
        analyteCode: "WBC",
        deviceCode: "WBC",
        distState: "STORED",
        valueRaw: "5",
        unitRaw: null,
        labResultId: null,
        observedAt: receivedAt,
        receivedAt,
      },
    ]);
    prismaMock.patientRef.findMany.mockResolvedValue([
      { id: "pat-1", refCode: "P-1", fullName: "Index Patient" },
    ]);

    const rows = await listPatientBoardIndex({ organizationId: "org-1", date: "2026-12-06" });
    expect(rows[0]?.panelsSummary).toEqual(["Qan ÜMA"]);
    expect(rows[0]?.openOrderCount).toBe(1);
    expect(rows[0]?.panelsStatus).toEqual({ waiting: 0, partial: 0, ready: 1, sent: 0 });
  });
});
