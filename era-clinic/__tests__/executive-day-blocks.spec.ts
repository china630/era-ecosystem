jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureOrder: {
      groupBy: jest.fn(),
      aggregate: jest.fn(),
    },
    diagnosticService: { findMany: jest.fn() },
    labOrder: { findMany: jest.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  addPackageLine,
  applyExtraMoney,
  executiveDayBlocks,
  isDiagnosticModality,
} from "@/domain/ops/executive-day.service";
import { foldLabStatusSplit } from "@/domain/ops/procedure-status-split";

const mockedProcGroup = prisma.procedureOrder.groupBy as jest.Mock;
const mockedProcAgg = prisma.procedureOrder.aggregate as jest.Mock;
const mockedImaging = prisma.diagnosticService.findMany as jest.Mock;
const mockedLab = prisma.labOrder.findMany as jest.Mock;

describe("addPackageLine / applyExtraMoney / isDiagnosticModality", () => {
  it("counts free vs paid from inPackage; money via applyExtraMoney", () => {
    const split = foldLabStatusSplit([]);
    const stat = {
      free: 0,
      paid: 0,
      total: 0,
      amount: 0,
      amountPaid: 0,
      countPaidCash: 0,
      amountCompleted: 0,
      countCompleted: 0,
      amountPending: 0,
      countPending: 0,
      byStatusSplit: split,
    };
    addPackageLine(stat, { inPackage: true });
    addPackageLine(stat, { inPackage: false });
    addPackageLine(stat, { inPackage: false });
    applyExtraMoney(stat, { amountNet: 12.5, paid: true });
    applyExtraMoney(stat, { amountNet: 8, completed: true });
    applyExtraMoney(stat, { amountNet: 3, pending: true });
    expect(stat).toMatchObject({
      free: 1,
      paid: 2,
      total: 3,
      amount: 12.5,
      amountPaid: 12.5,
      countPaidCash: 1,
      amountCompleted: 8,
      countCompleted: 1,
      amountPending: 3,
      countPending: 1,
    });
  });

  it("detects diagnostic modalities", () => {
    expect(isDiagnosticModality("imaging", "XRAY")).toBe(true);
    expect(isDiagnosticModality("lab", "CBC")).toBe(false);
    expect(isDiagnosticModality("lab", "USG")).toBe(true);
  });
});

describe("executiveDayBlocks", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("aggregates procedure money by paidAt/completedAt and routes USG to diagnostics", async () => {
    mockedProcGroup.mockResolvedValue([
      { status: "SCHEDULED", inPackage: true, _count: { _all: 1 } },
      { status: "SCHEDULED", inPackage: false, _count: { _all: 1 } },
      { status: "CANCELLED", inPackage: true, _count: { _all: 1 } },
    ]);
    mockedProcAgg
      .mockResolvedValueOnce({
        _sum: { amountNet: 40 },
        _count: { _all: 1 },
      })
      .mockResolvedValueOnce({
        _sum: { amountNet: 25 },
        _count: { _all: 1 },
      })
      .mockResolvedValueOnce({
        _sum: { amountNet: 15 },
        _count: { _all: 1 },
      });
    mockedImaging.mockResolvedValue([{ id: "img-1" }]);
    mockedLab.mockResolvedValue([
      {
        status: "ORDERED",
        inPackage: true,
        amountNet: 0,
        testCode: "CBC",
        paidAt: null,
        completedAt: null,
        createdAt: new Date("2026-12-02T10:00:00.000Z"),
        items: [{ diagnosticServiceId: "lab-1" }],
      },
      {
        status: "COMPLETED",
        inPackage: false,
        amountNet: 55,
        testCode: "USG-ABD",
        paidAt: new Date("2026-12-02T12:00:00.000Z"),
        completedAt: new Date("2026-12-02T14:00:00.000Z"),
        createdAt: new Date("2026-12-01T08:00:00.000Z"),
        items: [],
      },
      {
        status: "CANCELLED",
        inPackage: false,
        amountNet: 10,
        testCode: "GLU",
        paidAt: null,
        completedAt: null,
        createdAt: new Date("2026-12-02T09:00:00.000Z"),
        items: [{ diagnosticServiceId: "lab-1" }],
      },
    ]);

    const blocks = await executiveDayBlocks({
      from: new Date("2026-12-01T00:00:00.000Z"),
      to: new Date("2026-12-04T00:00:00.000Z"),
    });

    expect(blocks.procedures.free).toBe(1);
    expect(blocks.procedures.paid).toBe(1);
    expect(blocks.procedures.amount).toBe(40);
    expect(blocks.procedures.amountPaid).toBe(40);
    expect(blocks.procedures.amountCompleted).toBe(25);
    expect(blocks.procedures.amountPending).toBe(15);
    expect(blocks.procedures.byStatusSplit.total.SCHEDULED).toBe(2);
    expect(blocks.procedures.byStatusSplit.package.SCHEDULED).toBe(1);
    expect(blocks.procedures.byStatusSplit.extra.SCHEDULED).toBe(1);
    expect(blocks.procedures.byStatusSplit.total.CANCELLED).toBe(1);

    expect(blocks.labs.free).toBe(1);
    expect(blocks.labs.paid).toBe(0);
    expect(blocks.labs.byStatusSplit.total.ORDERED).toBe(1);
    expect(blocks.labs.byStatusSplit.total.CANCELLED).toBe(1);

    expect(blocks.diagnostics.paid).toBe(1);
    expect(blocks.diagnostics.amount).toBe(55);
    expect(blocks.diagnostics.amountPaid).toBe(55);
    expect(blocks.diagnostics.amountCompleted).toBe(55);
    expect(blocks.diagnostics.byStatusSplit.total.COMPLETED).toBe(1);
    expect(blocks.diagnostics.byStatusSplit.extra.COMPLETED).toBe(1);
  });
});
