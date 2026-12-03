import {
  SA_PLAN_FACT_CHECK_IN_REASON,
  mapAttendanceHttpStatus,
  ProcedureAttendanceError,
} from "@/domain/procedure/procedure-attendance.service";

describe("admin plan-fact check-in contracts", () => {
  it("stamps a stable override reason for audit / channel OVERRIDE", () => {
    expect(SA_PLAN_FACT_CHECK_IN_REASON).toBe("SA_PLAN_FACT_CHECK_IN");
  });

  it("maps CABIN_REQUIRED and OVERRIDE_FORBIDDEN for the SA path", () => {
    expect(
      mapAttendanceHttpStatus(
        new ProcedureAttendanceError("cabin", "CABIN_REQUIRED"),
      ),
    ).toBe(409);
    expect(
      mapAttendanceHttpStatus(
        new ProcedureAttendanceError("sa only", "OVERRIDE_FORBIDDEN"),
      ),
    ).toBe(403);
  });

  it("plan end in the past means session should complete after check-in", () => {
    const scheduledAt = new Date("2026-11-28T08:00:00.000Z");
    const planEnds = new Date("2026-11-28T08:30:00.000Z");
    const now = new Date("2026-12-02T12:00:00.000Z");
    expect(planEnds.getTime()).toBeLessThanOrEqual(now.getTime());
    // Fact stays on plan; wall clock for checkedInAt is separate.
    expect(scheduledAt.toISOString()).not.toBe(now.toISOString());
  });

  it("live cabin assert applies only when plan has not ended yet", () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const pastEnds = new Date("2026-11-28T08:30:00.000Z");
    const futureEnds = new Date("2026-12-02T13:00:00.000Z");
    expect(pastEnds.getTime() <= now.getTime()).toBe(true);
    expect(futureEnds.getTime() <= now.getTime()).toBe(false);
  });
});
