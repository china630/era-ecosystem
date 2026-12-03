import {
  EPISODE_PROCEDURE_AUDIT_ACTIONS,
  lifecycleRowsFromOrder,
  mergeAndLimitJournalRows,
  type EpisodeProcedureJournalRow,
} from "@/domain/sanatorium/episode-procedure-journal.service";

describe("episode procedure journal", () => {
  it("lists episode audit actions that belong on the SA feed", () => {
    expect(EPISODE_PROCEDURE_AUDIT_ACTIONS).toEqual([
      "package_assign",
      "package_assign_failed",
      "package_apply",
    ]);
  });

  it("merges newest-first and respects limit", () => {
    const rows: EpisodeProcedureJournalRow[] = [
      {
        id: "a",
        at: "2026-12-01T10:00:00.000Z",
        kind: "created",
        summary: "older",
        procedureOrderId: "o1",
        procedureName: "A",
        procedureCode: "A",
        ymd: "2026-12-01",
        actor: null,
      },
      {
        id: "b",
        at: "2026-12-02T10:00:00.000Z",
        kind: "completed",
        summary: "newer",
        procedureOrderId: "o2",
        procedureName: "B",
        procedureCode: "B",
        ymd: "2026-12-02",
        actor: null,
      },
      {
        id: "c",
        at: "2026-12-02T10:00:00.000Z",
        kind: "checked_in",
        summary: "same-ts",
        procedureOrderId: "o3",
        procedureName: "C",
        procedureCode: "C",
        ymd: "2026-12-02",
        actor: null,
      },
    ];
    const out = mergeAndLimitJournalRows(rows, 2);
    expect(out).toHaveLength(2);
    expect(out[0].id).toBe("c");
    expect(out[1].id).toBe("b");
  });

  it("skips package-batch created but emits lifecycle stamps", () => {
    const order = {
      id: "ord1",
      procedureCode: "SVC-OZON",
      procedureName: "Ozonoterapiya",
      scheduledAt: new Date("2026-12-01T07:00:00.000Z"),
      inPackage: true,
      assignBatchId: "batch-1",
      createdAt: new Date("2026-11-30T10:00:00.000Z"),
      confirmedAt: new Date("2026-11-30T10:05:00.000Z"),
      confirmedByUserId: "u1",
      checkedInAt: null,
      checkedInByUserId: null,
      completedAt: null,
      completedByUserId: null,
      cancelledAt: null,
      cancelledByUserId: null,
      cancelReason: null,
      noShowAt: null,
      noShowByUserId: null,
      paidAt: null,
      paidByUserId: null,
    };
    const userMap = new Map([
      ["u1", { id: "u1", fullName: "SA User", login: "sa" }],
    ]);
    const rows = lifecycleRowsFromOrder(order, userMap);
    expect(rows.some((r) => r.kind === "order_created")).toBe(false);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("confirmed");
    expect(rows[0].summary).toBe("");
    expect(rows[0].procedureOrderId).toBe("ord1");
    expect(rows[0].actor?.fullName).toBe("SA User");
  });

  it("keeps created for paid extras without batch", () => {
    const order = {
      id: "ord2",
      procedureCode: "SVC-X",
      procedureName: "Extra",
      scheduledAt: new Date("2026-12-01T07:00:00.000Z"),
      inPackage: false,
      assignBatchId: null,
      createdAt: new Date("2026-12-01T08:00:00.000Z"),
      confirmedAt: null,
      confirmedByUserId: null,
      checkedInAt: null,
      checkedInByUserId: null,
      completedAt: null,
      completedByUserId: null,
      cancelledAt: null,
      cancelledByUserId: null,
      cancelReason: null,
      noShowAt: null,
      noShowByUserId: null,
      paidAt: null,
      paidByUserId: null,
    };
    const rows = lifecycleRowsFromOrder(order, new Map());
    expect(rows.map((r) => r.kind)).toEqual(["order_created"]);
  });
});
