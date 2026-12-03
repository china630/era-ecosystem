import { splitStayCloseProcedureOrders } from "@/lib/lifecycle-consumer";

describe("splitStayCloseProcedureOrders", () => {
  const todayEnd = new Date("2026-12-03T20:00:00.000Z"); // exclusive end of Baku day

  it("marks past and today FIXED SCHEDULED as no-show; OPEN and drafts cancel", () => {
    const { noShowIds, cancelIds } = splitStayCloseProcedureOrders(
      [
        { id: "past", status: "SCHEDULED", scheduledAt: new Date("2026-12-02T10:00:00.000Z"), schedulingMode: "FIXED" },
        { id: "today", status: "SCHEDULED", scheduledAt: new Date("2026-12-03T08:00:00.000Z"), schedulingMode: "FIXED" },
        { id: "open-today", status: "SCHEDULED", scheduledAt: new Date("2026-12-03T08:00:00.000Z"), schedulingMode: "OPEN" },
        { id: "future", status: "SCHEDULED", scheduledAt: new Date("2026-12-04T08:00:00.000Z"), schedulingMode: "FIXED" },
        { id: "proposed", status: "PROPOSED", scheduledAt: new Date("2026-12-02T10:00:00.000Z") },
        { id: "pending", status: "PENDING_PAY", scheduledAt: new Date("2026-12-03T09:00:00.000Z") },
        { id: "null-at", status: "SCHEDULED", scheduledAt: null, schedulingMode: "FIXED" },
      ],
      todayEnd,
    );

    expect(noShowIds).toEqual(["past", "today"]);
    expect(cancelIds).toEqual(["open-today", "future", "proposed", "pending", "null-at"]);
  });
});
