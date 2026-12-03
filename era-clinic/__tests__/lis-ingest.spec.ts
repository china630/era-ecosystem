import type { LisResultSetRequest } from "@era/contracts";

const prismaMock = {
  lisInboundResultSet: {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  labSpecimen: { findFirst: jest.fn(), update: jest.fn() },
  labOrder: { findFirst: jest.fn() },
  lisDevice: { findFirst: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/domain/lab/lab-order-write.service", () => ({
  writeLabResultsForOrder: jest.fn(async () => ({
    order: { status: "RESULT_READY" },
    enrichedLines: [],
    hasCritical: false,
  })),
}));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@era/satellite-kit", () => ({
  runWithSatelliteTenant: (_ctx: unknown, fn: () => unknown) => fn(),
}));

import { ingestLisResultSet } from "@/domain/lis/lis-ingest.service";

const baseRequest: LisResultSetRequest = {
  idempotencyKey: "idem-1",
  deviceId: "dev-1",
  kind: "patient",
  barcode: "0000123455",
  lines: [{ deviceCode: "GLU", analyteCode: "GLUCOSE", value: "5.1", flag: "NORMAL" }],
};

describe("lis ingest service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.lisInboundResultSet.findUnique.mockResolvedValue(null);
  });

  it("returns DUPLICATE when idempotency key exists", async () => {
    prismaMock.lisInboundResultSet.findUnique.mockResolvedValue({
      state: "APPLIED",
      specimenId: "sp1",
      labOrderId: "lo1",
      heldReason: null,
    });
    const res = await ingestLisResultSet("org1", "con1", baseRequest);
    expect(res.duplicate).toBe(true);
    expect(res.state).toBe("APPLIED");
  });

  it("holds REJECTED specimens", async () => {
    prismaMock.labSpecimen.findFirst.mockResolvedValue({
      id: "sp1",
      status: "REJECTED",
      labOrderId: "lo1",
      labOrder: { status: "COLLECTED" },
    });
    prismaMock.lisInboundResultSet.create.mockImplementation(async ({ data }: { data: { state: string } }) => ({
      ...data,
      id: "in1",
    }));
    const res = await ingestLisResultSet("org1", "con1", baseRequest);
    expect(res.state).toBe("HELD");
    expect(res.heldReason).toBe("SPECIMEN_REJECTED");
  });

  it("rejects non-patient kinds", async () => {
    prismaMock.lisInboundResultSet.create.mockImplementation(async ({ data }: { data: { state: string } }) => data);
    const res = await ingestLisResultSet("org1", "con1", { ...baseRequest, kind: "qc" });
    expect(res.state).toBe("REJECTED");
  });
});