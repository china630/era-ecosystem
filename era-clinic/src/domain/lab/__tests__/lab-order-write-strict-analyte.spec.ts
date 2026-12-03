const txMock = {
  labResult: { upsert: jest.fn().mockResolvedValue({}) },
  labOrder: { update: jest.fn().mockResolvedValue({}) },
  labOrderItem: { create: jest.fn() },
};

const prismaMock = {
  labOrder: {
    findUnique: jest.fn(),
    findUniqueOrThrow: jest.fn(),
  },
  $transaction: jest.fn(async (fn: (tx: typeof txMock) => unknown) => fn(txMock)),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-test",
}));

import { writeLabResultsForOrder } from "@/domain/lab/lab-order-write.service";

const orderId = "lo-1";
const orderSnapshot = {
  id: orderId,
  testCode: "LAB-CBC",
  status: "COLLECTED",
  resultJson: null,
  patientRef: { sex: "M" },
  items: [
    {
      id: "item-1",
      sortOrder: 0,
      diagnosticService: {
        id: "svc-cbc",
        analytes: [{ code: "WBC", valueOptions: [] }],
      },
    },
  ],
};

describe("writeLabResultsForOrder strictAnalyteMatch (LIS channel)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labOrder.findUnique.mockResolvedValue(orderSnapshot);
    prismaMock.labOrder.findUniqueOrThrow.mockResolvedValue({
      ...orderSnapshot,
      status: "RESULT_READY",
      visit: null,
      patientRef: true,
      items: orderSnapshot.items.map((it) => ({
        ...it,
        diagnosticService: { ...it.diagnosticService, modality: null },
        results: [],
      })),
    });
  });

  it("returns skippedCodes when a line code is not on the order catalog", async () => {
    const result = await writeLabResultsForOrder(
      orderId,
      [
        { code: "WBC", value: "6.2" },
        { code: "PCT", value: "0.25" },
      ],
      { strictAnalyteMatch: true, entrySource: "LIS" },
    );

    expect(result).not.toBeNull();
    expect(result!.savedCodes).toEqual(["WBC"]);
    expect(result!.skippedCodes).toEqual(["PCT"]);
    expect(txMock.labResult.upsert).toHaveBeenCalledTimes(1);
    expect(txMock.labResult.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { labOrderItemId_code: { labOrderItemId: "item-1", code: "WBC" } },
      }),
    );
  });

  it("without strictAnalyteMatch falls back and saves unknown codes on first item", async () => {
    const result = await writeLabResultsForOrder(orderId, [{ code: "PCT", value: "0.25" }]);

    expect(result!.savedCodes).toEqual(["PCT"]);
    expect(result!.skippedCodes).toEqual([]);
    expect(txMock.labResult.upsert).toHaveBeenCalledTimes(1);
  });
});