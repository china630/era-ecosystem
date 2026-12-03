jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureOrder: { findMany: jest.fn() },
    labOrder: { findMany: jest.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import {
  addPackageLine,
  executiveDayBlocks,
  isDiagnosticModality,
} from "@/domain/ops/executive-day.service";
import { foldLabStatusSplit } from "@/domain/ops/procedure-status-split";

const mockedProc = prisma.procedureOrder.findMany as jest.Mock;
const mockedLab = prisma.labOrder.findMany as jest.Mock;

describe("addPackageLine / isDiagnosticModality", () => {
  it("counts free vs paid from inPackage, not amount alone", () => {
    const split = foldLabStatusSplit([]);
    const stat = { free: 0, paid: 0, total: 0, amount: 0, byStatusSplit: split };
    addPackageLine(stat, { inPackage: true, amountNet: 0 });
    addPackageLine(stat, { inPackage: false, amountNet: 12.5 });
    addPackageLine(stat, { inPackage: false, amountNet: 0 });
    expect(stat).toMatchObject({ free: 1, paid: 2, total: 3, amount: 12.5 });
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

  it("builds status×package splits and routes USG to diagnostics", async () => {
    mockedProc.mockResolvedValue([
      { status: "SCHEDULED", inPackage: true, amountNet: 0 },
      { status: "SCHEDULED", inPackage: false, amountNet: 40 },
      { status: "CANCELLED", inPackage: true, amountNet: 0 },
    ]);
    mockedLab.mockResolvedValue([
      {
        status: "ORDERED",
        inPackage: true,
        amountNet: 0,
        testCode: "CBC",
        items: [{ diagnosticService: { modality: { kind: "lab", code: "LAB" } } }],
      },
      {
        status: "COMPLETED",
        inPackage: false,
        amountNet: 55,
        testCode: "USG-ABD",
        items: [],
      },
      {
        status: "CANCELLED",
        inPackage: false,
        amountNet: 10,
        testCode: "GLU",
        items: [{ diagnosticService: { modality: { kind: "lab", code: "LAB" } } }],
      },
    ]);

    const blocks = await executiveDayBlocks({
      from: new Date("2026-12-01T00:00:00.000Z"),
      to: new Date("2026-12-04T00:00:00.000Z"),
    });

    expect(blocks.procedures.free).toBe(1);
    expect(blocks.procedures.paid).toBe(1);
    expect(blocks.procedures.amount).toBe(40);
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
    expect(blocks.diagnostics.byStatusSplit.total.COMPLETED).toBe(1);
    expect(blocks.diagnostics.byStatusSplit.extra.COMPLETED).toBe(1);
  });
});
