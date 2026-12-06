/**
 * Sanatorium / hotel actual checkout → LIS schedule is wired through
 * closeEpisodes / closeOpenEpisodesForReservation (lifecycle + stay-procedures).
 * Planned checkOutDate alone must never enqueue.
 */
jest.mock("@/lib/prisma", () => {
  const prisma = {
    clinicalEpisode: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    procedureOrder: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    labOrder: { updateMany: jest.fn() },
    visit: { updateMany: jest.fn() },
  };
  return { prisma };
});

const scheduleLisPatientDeparted = jest.fn(async () => 1);
jest.mock("@/domain/lis/lis-unmatched.service", () => ({
  scheduleLisPatientDeparted: (...args: unknown[]) =>
    scheduleLisPatientDeparted(...args),
}));

jest.mock("@/domain/procedure/procedure-attendance.service", () => ({
  markProcedureNoShow: jest.fn(),
  SYSTEM_ATTENDANCE_ACTOR: { kind: "system" },
}));
jest.mock("@/domain/procedure/procedure-allocation.service", () => ({
  releaseProcedureOccupancy: jest.fn(),
}));
jest.mock("@/domain/sanatorium/extras-assign.service", () => ({
  closeUnpaidExtras: jest.fn(async () => undefined),
  hardDeleteAbandonedExtraProposals: jest.fn(async () => undefined),
}));
jest.mock("@/lib/baku-day", () => ({
  todayBakuYmd: () => "2026-12-05",
  bakuDayBounds: () => ({
    start: new Date("2026-12-04T20:00:00.000Z"),
    end: new Date("2026-12-05T20:00:00.000Z"),
  }),
}));

import { prisma } from "@/lib/prisma";
import { closeOpenEpisodesForReservation } from "@/lib/lifecycle-consumer";

describe("sanatorium actual checkout LIS hook", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.clinicalEpisode.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (prisma.procedureOrder.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.procedureOrder.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    (prisma.labOrder.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    (prisma.visit.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
  });

  it("closeOpenEpisodesForReservation schedules stay_checkout for patients", async () => {
    (prisma.clinicalEpisode.findMany as jest.Mock)
      .mockResolvedValueOnce([{ id: "ep1" }])
      .mockResolvedValueOnce([
        { organizationId: "org1", patientRefId: "p1" },
      ]);

    await closeOpenEpisodesForReservation("res-1");

    expect(scheduleLisPatientDeparted).toHaveBeenCalledWith(
      "org1",
      ["p1"],
      "stay_checkout",
    );
  });

  it("does nothing when reservation has no OPEN episodes (planned date alone)", async () => {
    (prisma.clinicalEpisode.findMany as jest.Mock).mockResolvedValueOnce([]);
    await closeOpenEpisodesForReservation("res-planned-only");
    expect(scheduleLisPatientDeparted).not.toHaveBeenCalled();
  });
});
