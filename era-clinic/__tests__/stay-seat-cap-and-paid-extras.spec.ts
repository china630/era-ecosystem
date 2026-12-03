import {
  countRemainingOpenSeatDays,
  remainingUnifiedStayQty,
} from "@/domain/sanatorium/stay-seat-cap";
import { listPaidExtras } from "@/domain/sanatorium/extras-assign.service";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    programInstance: { findFirst: jest.fn() },
    clinicalEpisode: { findUnique: jest.fn() },
    procedureOrder: { findMany: jest.fn(), count: jest.fn() },
  },
}));

jest.mock("@/domain/planning/clinic-day", () => ({
  listClinicDays: jest.fn(),
}));

jest.mock("@/lib/baku-day", () => {
  const actual = jest.requireActual<typeof import("@/lib/baku-day")>("@/lib/baku-day");
  return {
    ...actual,
    todayBakuYmd: () => "2026-12-02",
  };
});

import { prisma } from "@/lib/prisma";
import { listClinicDays } from "@/domain/planning/clinic-day";
import { addBakuDays } from "@/lib/baku-day";

const mocked = prisma as unknown as {
  programInstance: { findFirst: jest.Mock };
  clinicalEpisode: { findUnique: jest.Mock };
  procedureOrder: { findMany: jest.Mock; count: jest.Mock };
};
const mockDays = listClinicDays as jest.Mock;

/** Aziza-shaped stay: checkout 09.12 → default horizon end 08.12. */
function mockAzizaEpisode() {
  mocked.clinicalEpisode.findUnique.mockResolvedValue({
    plannedEndsOn: new Date("2026-12-09T08:00:00.000Z"),
    programInstance: { endsOn: new Date("2026-12-09T08:00:00.000Z") },
  });
}

describe("stay seat cap", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("includes checkout−1 (8th) via half-open listClinicDays end+1", async () => {
    mockAzizaEpisode();
    mockDays.mockResolvedValue([
      { ymd: "2026-12-02", working: true },
      { ymd: "2026-12-03", working: true },
      { ymd: "2026-12-04", working: true },
      { ymd: "2026-12-05", working: true },
      { ymd: "2026-12-06", working: false },
      { ymd: "2026-12-07", working: true },
      { ymd: "2026-12-08", working: true },
    ]);
    mocked.procedureOrder.findMany.mockResolvedValue([]);
    const cap = await countRemainingOpenSeatDays("ep-1", null);
    expect(cap.checkoutYmd).toBe("2026-12-09");
    expect(cap.horizonEndYmd).toBe("2026-12-08");
    expect(cap.remainingSeatDays).toBe(6);
    expect(mockDays).toHaveBeenCalledWith("2026-12-02", addBakuDays("2026-12-08", 1));
  });

  it("counts free working days in the tail minus occupied days (FIXED or OPEN)", async () => {
    mockAzizaEpisode();
    mockDays.mockResolvedValue([
      { ymd: "2026-12-02", working: true },
      { ymd: "2026-12-03", working: true },
      { ymd: "2026-12-04", working: true },
      { ymd: "2026-12-05", working: true },
      { ymd: "2026-12-06", working: false },
      { ymd: "2026-12-07", working: true },
      { ymd: "2026-12-08", working: true },
    ]);
    // Past Nov 30 / Dec 1 must not burn the tail; Dec 2/4/5 occupy three buckets.
    mocked.procedureOrder.findMany.mockResolvedValue([
      { scheduledAt: new Date("2026-11-30T08:00:00.000Z") },
      { scheduledAt: new Date("2026-12-01T08:00:00.000Z") },
      { scheduledAt: new Date("2026-12-02T08:00:00.000Z") },
      { scheduledAt: new Date("2026-12-04T08:00:00.000Z") },
      { scheduledAt: new Date("2026-12-05T08:00:00.000Z") },
    ]);
    const cap = await countRemainingOpenSeatDays("ep-1", "SVC-NAFTALAN-VANNASI-QADIN");
    // 6 working days − 3 occupied in tail → 3 free (03, 07, 08)
    expect(cap.remainingSeatDays).toBe(3);
    expect(mocked.procedureOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          clinicalEpisodeId: "ep-1",
          procedureCode: "SVC-NAFTALAN-VANNASI-QADIN",
          status: {
            in: ["SCHEDULED", "CHECKED_IN", "COMPLETED", "NO_SHOW", "PENDING_PAY"],
          },
        }),
      }),
    );
    const where = mocked.procedureOrder.findMany.mock.calls[0][0].where;
    expect(where.schedulingMode).toBeUndefined();
  });

  it("PROPOSED (unseated) does not occupy a tail day-bucket", async () => {
    mockAzizaEpisode();
    mockDays.mockResolvedValue([
      { ymd: "2026-12-02", working: true },
      { ymd: "2026-12-03", working: true },
    ]);
    // Server still returns rows; filter is in the query — mock empty as PROPOSED excluded.
    mocked.procedureOrder.findMany.mockResolvedValue([]);
    const rem = await remainingUnifiedStayQty("ep-1", "SVC-X", false);
    expect(rem).toBe(2);
    expect(mocked.procedureOrder.findMany.mock.calls[0][0].where.status.in).not.toContain(
      "PROPOSED",
    );
  });

  it("FIXED remainingUnifiedStayQty uses free tail days (not softMax − all live)", async () => {
    mockAzizaEpisode();
    mockDays.mockResolvedValue([
      { ymd: "2026-12-02", working: true },
      { ymd: "2026-12-03", working: true },
      { ymd: "2026-12-04", working: true },
      { ymd: "2026-12-05", working: true },
      { ymd: "2026-12-06", working: false },
      { ymd: "2026-12-07", working: true },
      { ymd: "2026-12-08", working: true },
    ]);
    mocked.procedureOrder.findMany.mockResolvedValue([
      { scheduledAt: new Date("2026-11-30T08:00:00.000Z") },
      { scheduledAt: new Date("2026-12-01T08:00:00.000Z") },
      { scheduledAt: new Date("2026-12-02T08:00:00.000Z") },
      { scheduledAt: new Date("2026-12-04T08:00:00.000Z") },
      { scheduledAt: new Date("2026-12-05T08:00:00.000Z") },
    ]);
    const rem = await remainingUnifiedStayQty("ep-1", "SVC-NAFTALAN-VANNASI-QADIN", false);
    expect(rem).toBe(3);
    expect(mocked.procedureOrder.count).not.toHaveBeenCalled();
  });

  it("includeCheckoutMorning adds the checkout civil day to the horizon", async () => {
    mockAzizaEpisode();
    mockDays.mockResolvedValue([
      { ymd: "2026-12-02", working: true },
      { ymd: "2026-12-03", working: true },
      { ymd: "2026-12-04", working: true },
      { ymd: "2026-12-05", working: true },
      { ymd: "2026-12-06", working: false },
      { ymd: "2026-12-07", working: true },
      { ymd: "2026-12-08", working: true },
      { ymd: "2026-12-09", working: true },
    ]);
    mocked.procedureOrder.findMany.mockResolvedValue([]);
    const cap = await countRemainingOpenSeatDays("ep-1", "SVC-X", {
      includeCheckoutMorning: true,
    });
    expect(cap.horizonEndYmd).toBe("2026-12-09");
    expect(cap.remainingSeatDays).toBe(7);
    expect(mockDays).toHaveBeenCalledWith("2026-12-02", addBakuDays("2026-12-09", 1));
  });
});

describe("listPaidExtras money truth", () => {
  it("requires paidAt", async () => {
    mocked.procedureOrder.findMany.mockResolvedValue([]);
    await listPaidExtras("ep-1");
    expect(mocked.procedureOrder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          paidAt: { not: null },
          inPackage: false,
        }),
      }),
    );
  });
});
