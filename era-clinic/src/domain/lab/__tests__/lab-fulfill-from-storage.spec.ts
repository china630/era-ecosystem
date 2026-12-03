type PrismaMock = {
  labOrder: { findFirst: jest.Mock; update: jest.Mock };
  labOrderItem: { update: jest.Mock };
  labDeviceResult: { findFirst: jest.Mock; updateMany: jest.Mock };
  $transaction: jest.Mock;
};

const prismaMock: PrismaMock = {
  labOrder: { findFirst: jest.fn(), update: jest.fn() },
  labOrderItem: { update: jest.fn() },
  labDeviceResult: { findFirst: jest.fn(), updateMany: jest.fn() },
  $transaction: jest.fn(async (fn: (tx: PrismaMock) => Promise<unknown>) => fn(prismaMock)),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));
jest.mock("@/domain/settings/settings.service", () => ({
  getDefaultTenant: jest.fn().mockResolvedValue({
    labStabilityDefaultHours: 2,
    labAutoPublishDefault: false,
  }),
}));
jest.mock("@/domain/lab/lab-order-write.service", () => ({
  writeLabResultsForOrder: jest.fn(),
  publishLabOrder: jest.fn(),
}));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));

import { fulfillOrderFromStorage } from "@/domain/lab/lab-order-fulfill-from-storage.service";
import {
  writeLabResultsForOrder,
  publishLabOrder,
} from "@/domain/lab/lab-order-write.service";

const freshRow = {
  id: "stor-1",
  value: "12.5",
  unit: "g/L",
  refMin: null,
  refMax: null,
  flag: "NORMAL",
  sourceSpecimenId: "spec-1",
  observedAt: new Date("2026-12-03T10:00:00.000Z"),
};

function baseOrder(over: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    organizationId: "org-1",
    patientRefId: "pat-1",
    visitId: "vis-1",
    clinicalEpisodeId: null,
    status: "ORDERED",
    amountNet: 0,
    settledAt: null,
    items: [
      {
        id: "item-1",
        sortOrder: 0,
        diagnosticService: {
          stabilityHours: 4,
          autoPublish: false,
          fulfillRequiredCodesJson: null,
          analytes: [{ code: "HGB", stabilityHours: null, autoPublish: false }],
        },
      },
    ],
    ...over,
  };
}

describe("fulfillOrderFromStorage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labOrder.findFirst.mockImplementation(async ({ where }: { where: { organizationId: string } }) =>
      where.organizationId === "org-1" ? baseOrder() : null,
    );
    prismaMock.labDeviceResult.findFirst.mockResolvedValue(freshRow);
    prismaMock.labDeviceResult.updateMany.mockResolvedValue({ count: 1 });
    (writeLabResultsForOrder as jest.Mock).mockResolvedValue({
      order: { id: "order-1", status: "RESULT_READY", resultJson: {} },
      savedCodes: ["HGB"],
      enrichedLines: [{ code: "HGB", flag: "NORMAL" }],
      hasCritical: false,
    });
  });

  it("fresh match claims storage and completes path", async () => {
    const ok = await fulfillOrderFromStorage("order-1", { actorUserId: "u1" });
    expect(ok).toBe(true);
    expect(prismaMock.labDeviceResult.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: "org-1",
          patientRefId: "pat-1",
          analyteCode: "HGB",
          recognition: "RECOGNIZED",
          release: "UNRELEASED",
        }),
      }),
    );
    expect(prismaMock.labDeviceResult.updateMany).toHaveBeenCalled();
    expect(writeLabResultsForOrder).toHaveBeenCalled();
    expect(publishLabOrder).not.toHaveBeenCalled();
  });

  it("skips when stability window expired (no fresh row)", async () => {
    prismaMock.labDeviceResult.findFirst.mockResolvedValue(null);
    const ok = await fulfillOrderFromStorage("order-1");
    expect(ok).toBe(false);
    expect(writeLabResultsForOrder).not.toHaveBeenCalled();
    expect(prismaMock.labDeviceResult.updateMany).not.toHaveBeenCalled();
  });

  it("skips when required panel code missing in storage", async () => {
    const order = baseOrder({
      items: [
        {
          id: "item-1",
          sortOrder: 0,
          diagnosticService: {
            stabilityHours: 4,
            autoPublish: true,
            fulfillRequiredCodesJson: JSON.stringify(["HGB", "WBC"]),
            analytes: [
              { code: "HGB", stabilityHours: null, autoPublish: null },
              { code: "WBC", stabilityHours: null, autoPublish: null },
            ],
          },
        },
      ],
    });
    prismaMock.labOrder.findFirst.mockResolvedValue(order);
    prismaMock.labDeviceResult.findFirst
      .mockResolvedValueOnce(freshRow)
      .mockResolvedValueOnce(null);

    const ok = await fulfillOrderFromStorage("order-1");
    expect(ok).toBe(false);
    expect(writeLabResultsForOrder).not.toHaveBeenCalled();
  });

  it("does not fulfill for wrong organization scope", async () => {
    prismaMock.labOrder.findFirst.mockResolvedValue(null);
    const ok = await fulfillOrderFromStorage("order-1");
    expect(ok).toBe(false);
    expect(prismaMock.labDeviceResult.findFirst).not.toHaveBeenCalled();
  });
});