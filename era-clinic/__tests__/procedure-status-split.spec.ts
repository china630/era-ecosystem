import {
  HOME_LAB_STATUS_ROWS,
  HOME_PROCEDURE_STATUS_ROWS,
  HOME_PROCEDURE_TYPE_TOP,
  foldLabStatusSplit,
  foldProcedureStatusSplit,
  takeProcedureTypeTop,
} from "@/domain/ops/procedure-status-split";

describe("foldProcedureStatusSplit", () => {
  it("splits package vs extra and sums total", () => {
    const split = foldProcedureStatusSplit([
      { status: "SCHEDULED", inPackage: true, count: 10 },
      { status: "SCHEDULED", inPackage: false, count: 3 },
      { status: "PENDING_PAY", inPackage: false, count: 5 },
      { status: "COMPLETED", inPackage: true, count: 7 },
      { status: "CANCELLED", inPackage: true, count: 2 },
    ]);
    expect(split.package.SCHEDULED).toBe(10);
    expect(split.extra.SCHEDULED).toBe(3);
    expect(split.total.SCHEDULED).toBe(13);
    expect(split.package.PENDING_PAY).toBe(0);
    expect(split.extra.PENDING_PAY).toBe(5);
    expect(split.total.PENDING_PAY).toBe(5);
    expect(split.package.COMPLETED).toBe(7);
    expect(split.total.CANCELLED).toBe(2);
  });

  it("seeds all home status rows at zero", () => {
    const split = foldProcedureStatusSplit([]);
    for (const status of HOME_PROCEDURE_STATUS_ROWS) {
      expect(split.total[status]).toBe(0);
      expect(split.package[status]).toBe(0);
      expect(split.extra[status]).toBe(0);
    }
  });
});

describe("foldLabStatusSplit", () => {
  it("splits package vs extra for lab statuses", () => {
    const split = foldLabStatusSplit([
      { status: "ORDERED", inPackage: true, count: 4 },
      { status: "ORDERED", inPackage: false, count: 2 },
      { status: "COMPLETED", inPackage: false, count: 1 },
    ]);
    expect(split.package.ORDERED).toBe(4);
    expect(split.extra.ORDERED).toBe(2);
    expect(split.total.ORDERED).toBe(6);
    expect(split.extra.COMPLETED).toBe(1);
  });

  it("seeds all lab status rows at zero", () => {
    const split = foldLabStatusSplit([]);
    for (const status of HOME_LAB_STATUS_ROWS) {
      expect(split.total[status]).toBe(0);
    }
  });
});

describe("takeProcedureTypeTop", () => {
  it(`keeps top ${HOME_PROCEDURE_TYPE_TOP} by count desc`, () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({
      code: `C${i}`,
      count: i + 1,
    }));
    const top = takeProcedureTypeTop(rows, HOME_PROCEDURE_TYPE_TOP);
    expect(top.rows).toHaveLength(HOME_PROCEDURE_TYPE_TOP);
    expect(top.rows[0]!.count).toBe(25);
    expect(top.rows[HOME_PROCEDURE_TYPE_TOP - 1]!.count).toBe(6);
    expect(top.truncated).toBe(true);
    expect(top.totalKinds).toBe(25);
  });

  it("does not mark truncated when under limit", () => {
    const top = takeProcedureTypeTop(
      [
        { code: "A", count: 2 },
        { code: "B", count: 5 },
      ],
      HOME_PROCEDURE_TYPE_TOP,
    );
    expect(top.rows.map((r) => r.code)).toEqual(["B", "A"]);
    expect(top.truncated).toBe(false);
  });
});
