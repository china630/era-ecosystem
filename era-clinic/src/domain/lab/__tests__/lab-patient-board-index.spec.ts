const prismaMock = {
  labRawResult: {
    groupBy: jest.fn(),
    findMany: jest.fn(),
  },
  labOrder: { findMany: jest.fn() },
  patientRef: { findMany: jest.fn() },
  lisDevice: { findMany: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@era/satellite-kit/time", () => ({
  bakuDayBounds: (ymd: string) => ({
    start: new Date(`${ymd}T00:00:00.000Z`),
    end: new Date(`${ymd}T23:59:59.999Z`),
  }),
}));

import {
  listPatientBoardIndex,
  UNKNOWN_LIS_DEVICE_DISPLAY_NAME,
} from "@/domain/lab/lab-patient-board.service";

describe("listPatientBoardIndex", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.lisDevice.findMany.mockResolvedValue([]);
  });

  it("includes only patients with raw results for the day, not open-order-only patients", async () => {
    const receivedAt = new Date("2026-12-04T12:00:00Z");
    prismaMock.labRawResult.groupBy
      .mockResolvedValueOnce([
        { patientRefId: "patient-with-raw", _max: { receivedAt }, _count: { _all: 3 } },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.labOrder.findMany.mockResolvedValue([
      {
        id: "order-open-only",
        patientRefId: "patient-order-only",
        testCode: "CBC",
        status: "ORDERED",
        createdAt: new Date(),
        items: [],
      },
      {
        id: "order-for-raw",
        patientRefId: "patient-with-raw",
        testCode: "CBC",
        status: "IN_PROGRESS",
        createdAt: new Date(),
        items: [{ serviceCode: "LAB-CBC", diagnosticService: { code: "LAB-CBC", titleEn: "CBC", titleRu: "CBC", titleAz: "CBC" } }],
      },
    ]);
    prismaMock.labRawResult.findMany.mockResolvedValue([
      {
        patientRefId: "patient-with-raw",
        deviceCode: "WBC",
        analyteCode: "WBC",
        deviceName: "Hematology",
        lisDeviceId: null,
      },
    ]);
    prismaMock.patientRef.findMany.mockResolvedValue([
      { id: "patient-with-raw", refCode: "P-000042", fullName: "Test Patient" },
    ]);

    const rows = await listPatientBoardIndex({
      organizationId: "org-1",
      date: "2026-12-04",
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.patientRefId).toBe("patient-with-raw");
    expect(rows[0]?.openOrderCount).toBe(1);
    expect(rows[0]?.testCount).toBe(1);
    expect(prismaMock.patientRef.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["patient-with-raw"] },
        }),
      }),
    );
  });

  it("dedupes testCount by analyte+device and uses unknown device label when unnamed", async () => {
    const receivedAt = new Date("2026-12-04T12:00:00Z");
    prismaMock.labRawResult.groupBy
      .mockResolvedValueOnce([
        { patientRefId: "p1", _max: { receivedAt }, _count: { _all: 4 } },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.labOrder.findMany.mockResolvedValue([]);
    prismaMock.labRawResult.findMany.mockResolvedValue([
      {
        patientRefId: "p1",
        deviceCode: "DEV1",
        analyteCode: "GLU",
        deviceName: null,
        lisDeviceId: null,
      },
      {
        patientRefId: "p1",
        deviceCode: "DEV1",
        analyteCode: "GLU",
        deviceName: null,
        lisDeviceId: null,
      },
      {
        patientRefId: "p1",
        deviceCode: "DEV1",
        analyteCode: "CRP",
        deviceName: "Mindray",
        lisDeviceId: null,
      },
    ]);
    prismaMock.patientRef.findMany.mockResolvedValue([
      { id: "p1", refCode: "P-1", fullName: "Patient One" },
    ]);

    const rows = await listPatientBoardIndex({
      organizationId: "org-1",
      date: "2026-12-04",
    });

    expect(rows[0]?.testCount).toBe(2);
    expect(rows[0]?.deviceNames).toEqual(
      expect.arrayContaining([UNKNOWN_LIS_DEVICE_DISPLAY_NAME, "Mindray"]),
    );
  });
});