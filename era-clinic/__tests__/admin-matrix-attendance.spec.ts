import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockedOrders = {
  findUnique: jest.fn(),
  update: jest.fn(),
};

jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureOrder: mockedOrders,
    procedureType: { findUnique: jest.fn(async () => ({ resourceGapMinutes: 5, durationMin: 20 })) },
    programProcedureBalance: { findUnique: jest.fn(), updateMany: jest.fn() },
    resourceBooking: { delete: jest.fn() },
    procedureAllocation: { deleteMany: jest.fn() },
    $transaction: jest.fn(async (fn: (tx: unknown) => unknown) =>
      fn({
        resourceBooking: { delete: jest.fn() },
        procedureAllocation: { deleteMany: jest.fn() },
        procedureOrder: { update: mockedOrders.update },
      }),
    ),
  },
}));

jest.mock("@/lib/satellite-audit", () => ({
  recordClinicAudit: jest.fn(async () => undefined),
}));

jest.mock("@/domain/settings/settings.service", () => ({
  getClinicSettings: jest.fn(async () => ({ noShowKeepsCharge: false })),
}));

jest.mock("@/domain/settings/scheduling-settings", () => ({
  getSchedulingSettings: jest.fn(async () => ({
    procedureOverQuotaPolicy: "CHARGE_FOLIO",
  })),
}));

jest.mock("@/domain/procedure/procedure-charge.service", () => ({
  AWAITING_PACKAGE_REASON: "awaiting_package",
  resolveProcedureCharge: jest.fn(async () => ({
    amountNet: 0,
    overQuota: false,
    shouldChargeFolio: false,
    reason: "in_quota",
  })),
  postProcedureFolioCharge: jest.fn(),
  logProcedureCharge: jest.fn(async () => undefined),
}));

jest.mock("@/domain/procedure/extra-ticket", () => ({
  extraNeedsPaperTicket: () => false,
  isClinicElektrawebDualRun: jest.fn(async () => false),
}));

jest.mock("@/domain/procedure/procedure-allocation.service", () => ({
  replaceProcedureAllocations: jest.fn(async () => undefined),
}));

jest.mock("@/domain/sanatorium/entitlement-usage.service", () => ({
  resolveEntitlementInstance: jest.fn(async () => null),
  syncEntitlementUsage: jest.fn(async () => 0),
}));

jest.mock("@/domain/procedure/open-attendance", () => ({
  resolveCheckInWindowSettings: jest.fn(async () => ({
    sameDayActive: false,
    dayStartHour: 8,
    dayEndHour: 18,
  })),
  isOpenSchedulingMode: (m: string | null | undefined) => m === "OPEN",
  isWithinClinicDayHours: () => false,
  orderIsTodayBaku: () => false,
}));

jest.mock("@/domain/procedure/procedure-completion.service", () => ({
  completeProcedureOrder: jest.fn(async (_id: string, _actor: unknown, _body: unknown) => ({
    id: "ord-open",
    status: "COMPLETED",
  })),
}));

import {
  ProcedureAttendanceError,
  adminNoShowProcedureOrder,
  adminPastAttendProcedureOrder,
  adminRestoreProcedureOrder,
} from "@/domain/procedure/procedure-attendance.service";

const sa = {
  userId: "sa-1",
  canOverrideCheckIn: true,
  isPlatformSuperAdmin: true,
};

describe("admin matrix attendance", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adminNoShow refuses OPEN scheduling mode", async () => {
    mockedOrders.findUnique.mockResolvedValue({
      id: "ord-1",
      status: "SCHEDULED",
      schedulingMode: "OPEN",
      resourceId: "res-1",
    });
    await expect(adminNoShowProcedureOrder("ord-1", sa)).rejects.toMatchObject({
      code: "INVALID_TRANSITION",
    } satisfies Partial<ProcedureAttendanceError>);
  });

  it("adminNoShow refuses without cabin", async () => {
    mockedOrders.findUnique.mockResolvedValue({
      id: "ord-1",
      status: "SCHEDULED",
      schedulingMode: "FIXED",
      resourceId: null,
    });
    await expect(adminNoShowProcedureOrder("ord-1", sa)).rejects.toMatchObject({
      code: "CABIN_REQUIRED",
    });
  });

  it("adminRestore refuses COMPLETED", async () => {
    mockedOrders.findUnique.mockResolvedValue({
      id: "ord-2",
      status: "COMPLETED",
      scheduledAt: new Date("2026-12-01T10:00:00.000Z"),
      endsAt: new Date("2026-12-01T10:30:00.000Z"),
      procedureType: { durationMin: 30, resourceKind: "ROOM", requirements: [] },
      allocations: [],
    });
    await expect(adminRestoreProcedureOrder("ord-2", sa)).rejects.toMatchObject({
      code: "INVALID_TRANSITION",
    });
  });

  it("adminRestore refuses non-SA", async () => {
    await expect(
      adminRestoreProcedureOrder("ord-2", {
        userId: "u",
        canOverrideCheckIn: true,
        isPlatformSuperAdmin: false,
      }),
    ).rejects.toMatchObject({ code: "OVERRIDE_FORBIDDEN" });
  });

  it("adminPastAttend WAS_NOT cancels OPEN without NO_SHOW", async () => {
    mockedOrders.findUnique.mockResolvedValue({
      id: "ord-open",
      status: "SCHEDULED",
      schedulingMode: "OPEN",
      resourceId: null,
      scheduledAt: new Date("2026-12-03T05:00:00.000Z"),
      endsAt: null,
      procedureTypeId: "pt-1",
      inPackage: true,
      extraTicketIssuedAt: null,
      reservationId: null,
      extraTicketId: null,
      procedureType: { durationMin: 20, resourceKind: "EQUIPMENT", requirements: [] },
      allocations: [],
      resourceBooking: null,
    });
    mockedOrders.update.mockResolvedValue({
      id: "ord-open",
      status: "CANCELLED",
      patientRef: { id: "p1" },
    });

    const updated = await adminPastAttendProcedureOrder("ord-open", sa, { outcome: "WAS_NOT" });
    expect(updated.status).toBe("CANCELLED");
  });

  it("adminPastAttend WAS completes OPEN without cabin", async () => {
    mockedOrders.findUnique.mockResolvedValue({
      id: "ord-open",
      status: "SCHEDULED",
      schedulingMode: "OPEN",
      resourceId: null,
      scheduledAt: new Date("2026-12-03T05:00:00.000Z"),
      endsAt: null,
      procedureTypeId: "pt-1",
      inPackage: true,
      extraTicketIssuedAt: null,
      reservationId: null,
      extraTicketId: null,
      amountNet: 0,
      procedureType: { durationMin: 20, resourceKind: "EQUIPMENT", requirements: [] },
      allocations: [],
    });
    mockedOrders.update.mockResolvedValue({
      id: "ord-open",
      status: "CHECKED_IN",
      patientRef: { id: "p1" },
    });

    const updated = await adminPastAttendProcedureOrder("ord-open", sa, { outcome: "WAS" });
    expect(updated.status).toBe("COMPLETED");
  });

  it("adminPastAttend refuses non-SA", async () => {
    await expect(
      adminPastAttendProcedureOrder(
        "ord-open",
        { userId: "u", canOverrideCheckIn: true, isPlatformSuperAdmin: false },
        { outcome: "WAS" },
      ),
    ).rejects.toMatchObject({ code: "OVERRIDE_FORBIDDEN" });
  });
});
