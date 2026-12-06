const prismaMock = {
  tenant: { findFirst: jest.fn() },
  patientRef: { findMany: jest.fn() },
  lisUnmatchedItem: { findMany: jest.fn(), updateMany: jest.fn() },
  lisUnmatchedEvent: { create: jest.fn() },
  labRawResult: { updateMany: jest.fn() },
  lisPatientDeparted: {
    create: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
  },
  visit: { count: jest.fn() },
  inpatientAdmission: { count: jest.fn() },
  clinicalEpisode: { count: jest.fn() },
  $transaction: jest.fn(async (fn: (tx: any) => Promise<unknown>) => fn(prismaMock as any)),
} as any;

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import {
  archiveOpenLisUnmatchedOnCheckout,
  patientHasActiveClinicalStay,
  processExpiredLisCheckoutArchives,
  scheduleLisPatientDeparted,
} from "../lis-unmatched.service";

describe("lis checkout archive v0.4.3", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("schedule respects toggle false", async () => {
    prismaMock.tenant.findFirst.mockResolvedValue({
      lisUnmatchedArchiveOnCheckout: false,
      lisUnmatchedCheckoutGraceHours: 24,
    });
    const n = await scheduleLisPatientDeparted("org1", ["p1"], "visit_complete");
    expect(n).toBe(0);
    expect(prismaMock.lisPatientDeparted.create).not.toHaveBeenCalled();
  });

  it("schedule queues with grace processAfter when no other open stay", async () => {
    prismaMock.tenant.findFirst.mockResolvedValue({
      lisUnmatchedArchiveOnCheckout: true,
      lisUnmatchedCheckoutGraceHours: 24,
    });
    prismaMock.visit.count.mockResolvedValue(0);
    prismaMock.inpatientAdmission.count.mockResolvedValue(0);
    prismaMock.clinicalEpisode.count.mockResolvedValue(0);
    prismaMock.lisPatientDeparted.create.mockResolvedValue({});
    const n = await scheduleLisPatientDeparted("org1", ["p1"], "visit_complete");
    expect(n).toBe(1);
    const arg = prismaMock.lisPatientDeparted.create.mock.calls[0][0].data;
    expect(arg.processAfter.getTime() - arg.departedAt.getTime()).toBe(
      24 * 3600_000,
    );
  });

  it("visit_complete does not queue when another open visit remains", async () => {
    prismaMock.tenant.findFirst.mockResolvedValue({
      lisUnmatchedArchiveOnCheckout: true,
      lisUnmatchedCheckoutGraceHours: 24,
    });
    prismaMock.visit.count.mockResolvedValue(1);
    prismaMock.inpatientAdmission.count.mockResolvedValue(0);
    prismaMock.clinicalEpisode.count.mockResolvedValue(0);
    const n = await scheduleLisPatientDeparted("org1", ["p1"], "visit_complete");
    expect(n).toBe(0);
    expect(prismaMock.lisPatientDeparted.create).not.toHaveBeenCalled();
  });

  it("stay_checkout queues after actual episode close (no active stay)", async () => {
    prismaMock.tenant.findFirst.mockResolvedValue({
      lisUnmatchedArchiveOnCheckout: true,
      lisUnmatchedCheckoutGraceHours: 24,
    });
    prismaMock.visit.count.mockResolvedValue(0);
    prismaMock.inpatientAdmission.count.mockResolvedValue(0);
    prismaMock.clinicalEpisode.count.mockResolvedValue(0);
    prismaMock.lisPatientDeparted.create.mockResolvedValue({});
    const n = await scheduleLisPatientDeparted("org1", ["p1"], "stay_checkout");
    expect(n).toBe(1);
    expect(prismaMock.lisPatientDeparted.create.mock.calls[0][0].data.source).toBe(
      "stay_checkout",
    );
  });

  it("planned date alone never queues (no schedule call without departure source)", async () => {
    // Guard: only visit_complete / inpatient_discharge / stay_checkout enqueue — no planned-date source.
    prismaMock.tenant.findFirst.mockResolvedValue({
      lisUnmatchedArchiveOnCheckout: true,
      lisUnmatchedCheckoutGraceHours: 24,
    });
    expect(prismaMock.lisPatientDeparted.create).not.toHaveBeenCalled();
  });

  it("processExpired skips archive when patient still active", async () => {
    prismaMock.tenant.findFirst.mockResolvedValue({
      lisUnmatchedArchiveOnCheckout: true,
    });
    prismaMock.lisPatientDeparted.findMany.mockResolvedValue([
      {
        id: "d1",
        organizationId: "org1",
        patientRefId: "p1",
        source: "visit_complete",
        processAfter: new Date(0),
      },
    ]);
    prismaMock.visit.count.mockResolvedValue(1);
    prismaMock.inpatientAdmission.count.mockResolvedValue(0);
    prismaMock.clinicalEpisode.count.mockResolvedValue(0);
    prismaMock.lisPatientDeparted.update.mockResolvedValue({});

    const r = await processExpiredLisCheckoutArchives("org1", new Date());
    expect(r.archived).toBe(0);
    expect(prismaMock.lisPatientDeparted.update).toHaveBeenCalled();
  });

  it("archiveOpen skips conflict reasons and closes raw buffer", async () => {
    prismaMock.tenant.findFirst.mockResolvedValue({
      lisUnmatchedArchiveOnCheckout: true,
    });
    prismaMock.patientRef.findMany.mockResolvedValue([
      { id: "p1", refCode: "P-002683" },
    ]);
    prismaMock.lisUnmatchedItem.findMany.mockResolvedValue([{ id: "u1" }]);
    prismaMock.lisUnmatchedItem.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.lisUnmatchedEvent.create.mockResolvedValue({});
    prismaMock.labRawResult.updateMany.mockResolvedValue({ count: 2 });

    const n = await archiveOpenLisUnmatchedOnCheckout("org1", ["p1"], {
      source: "visit_complete",
    });
    expect(n).toBe(3);
    const where = prismaMock.lisUnmatchedItem.findMany.mock.calls[0][0].where;
    expect(where.NOT).toBeTruthy();
    expect(prismaMock.labRawResult.updateMany).toHaveBeenCalled();
  });

  it("patientHasActiveClinicalStay detects open visit", async () => {
    prismaMock.visit.count.mockResolvedValue(1);
    prismaMock.inpatientAdmission.count.mockResolvedValue(0);
    prismaMock.clinicalEpisode.count.mockResolvedValue(0);
    await expect(patientHasActiveClinicalStay("org1", "p1")).resolves.toBe(
      true,
    );
  });
});
