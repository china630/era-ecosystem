import {
  creditBonusAmount,
  creditBonusPair,
  emptyTurnoverByCategory,
  newBonusBucket,
  roundTurnoverByCategory,
  sumTurnoverByCategory,
} from "@/domain/reports/bonus-compute";

describe("bonus turnover buckets", () => {
  it("starts empty and sums to zero", () => {
    const empty = emptyTurnoverByCategory();
    expect(sumTurnoverByCategory(empty)).toBe(0);
    expect(empty.consult).toBe(0);
    expect(empty.massage).toBe(0);
  });

  it("credits referrer full price and performer when different", () => {
    const buckets = new Map();
    const allowed = new Set(["ref", "perf"]);
    creditBonusPair(buckets, allowed, 100, "ref", 10, "perf", 5, "physio");
    expect(buckets.get("ref")?.byCategory.physio).toBe(100);
    expect(buckets.get("ref")?.turnover).toBe(100);
    expect(buckets.get("ref")?.bonus).toBe(10);
    expect(buckets.get("perf")?.byCategory.physio).toBe(100);
    expect(buckets.get("perf")?.turnover).toBe(100);
    expect(buckets.get("perf")?.bonus).toBe(5);
  });

  it("does not double turnover when referrer equals performer", () => {
    const buckets = new Map();
    const allowed = new Set(["same"]);
    creditBonusPair(buckets, allowed, 80, "same", 8, "same", 4, "consult");
    expect(buckets.get("same")?.turnover).toBe(80);
    expect(buckets.get("same")?.byCategory.consult).toBe(80);
    expect(buckets.get("same")?.bonus).toBe(12);
  });

  it("accumulates multiple categories into turnover total", () => {
    const buckets = new Map();
    const allowed = new Set(["doc"]);
    creditBonusAmount(buckets, allowed, "doc", 50, 3, "consult");
    creditBonusAmount(buckets, allowed, "doc", 30, 2, "massage");
    const row = buckets.get("doc") ?? newBonusBucket();
    const rounded = roundTurnoverByCategory(row.byCategory);
    expect(rounded.consult).toBe(50);
    expect(rounded.massage).toBe(30);
    expect(sumTurnoverByCategory(rounded)).toBe(80);
    expect(row.turnover).toBe(80);
    expect(row.bonus).toBe(5);
  });

  it("skips ids outside the roster", () => {
    const buckets = new Map();
    const allowed = new Set(["in"]);
    creditBonusAmount(buckets, allowed, "out", 40, 1, "lab");
    expect(buckets.size).toBe(0);
  });
});
