import {
  allocationCabinPhase,
  allocationOccupiesCandidate,
  effectivePatientRestMinutes,
} from "@/domain/procedure/resource-occupancy";
import { buildSegments } from "@/components/sanatorium/resource-matrix-segments";

function at(h: number, m = 0) {
  return new Date(2026, 7, 21, h, m, 0, 0);
}

describe("allocationOccupiesCandidate (resource gap tail)", () => {
  it("gel gap 0: back-to-back 5-min slots do not collide", () => {
    expect(
      allocationOccupiesCandidate(at(9, 0), at(9, 5), 0, at(9, 5), at(9, 10)),
    ).toBe(false);
  });

  it("gel gap 0: same start is a collision", () => {
    expect(
      allocationOccupiesCandidate(at(9, 0), at(9, 5), 0, at(9, 0), at(9, 5)),
    ).toBe(true);
  });

  it("electro gap 5: start at previous endsAt is blocked", () => {
    expect(
      allocationOccupiesCandidate(at(9, 0), at(9, 10), 5, at(9, 10), at(9, 20)),
    ).toBe(true);
  });

  it("electro gap 5: start at endsAt+5 is free", () => {
    expect(
      allocationOccupiesCandidate(at(9, 0), at(9, 10), 5, at(9, 15), at(9, 25)),
    ).toBe(false);
  });

  it("mixed: oil gap 5 then gel cannot start at oil endsAt", () => {
    expect(
      allocationOccupiesCandidate(at(9, 0), at(9, 10), 5, at(9, 10), at(9, 15)),
    ).toBe(true);
  });

  it("mixed: gel gap 0 after oil endsAt+5 is free", () => {
    expect(
      allocationOccupiesCandidate(at(9, 0), at(9, 10), 5, at(9, 15), at(9, 20)),
    ).toBe(false);
  });
});

describe("allocationCabinPhase", () => {
  it("marks only the gap tail as cabin_rest (5 min on 5-min grid = one slot)", () => {
    expect(allocationCabinPhase(at(9, 0), at(9, 20), 5, at(9, 15), at(9, 20))).toBe("procedure");
    expect(allocationCabinPhase(at(9, 0), at(9, 20), 5, at(9, 20), at(9, 25))).toBe("cabin_rest");
    expect(allocationCabinPhase(at(9, 0), at(9, 20), 5, at(9, 25), at(9, 30))).toBe(null);
  });

  it("gap 0 has no cabin_rest phase", () => {
    expect(allocationCabinPhase(at(9, 0), at(9, 20), 0, at(9, 20), at(9, 25))).toBe(null);
  });
});

describe("buildSegments cabin_rest", () => {
  it("keeps procedure bar and one cabin_rest cell separate (no fake 2-cell white gap)", () => {
    const slots = [
      { time: "2026-08-21T05:00:00.000Z", occupied: true, procedureOrderId: "a", durationMinutes: 20 },
      { time: "2026-08-21T05:05:00.000Z", occupied: true, procedureOrderId: "a", durationMinutes: 20 },
      { time: "2026-08-21T05:10:00.000Z", occupied: true, procedureOrderId: "a", durationMinutes: 20 },
      { time: "2026-08-21T05:15:00.000Z", occupied: true, procedureOrderId: "a", durationMinutes: 20 },
      {
        time: "2026-08-21T05:20:00.000Z",
        occupied: true,
        cabinRest: true,
        procedureOrderId: "a",
        resourceGapMinutes: 5,
      },
      { time: "2026-08-21T05:25:00.000Z", occupied: true, procedureOrderId: "b", durationMinutes: 20 },
    ];
    const segs = buildSegments(slots);
    expect(segs.map((s) => s.kind)).toEqual(["bar", "cabin_rest", "bar"]);
    expect(segs[0]).toMatchObject({ kind: "bar", span: 4 });
    expect(segs[1]).toMatchObject({ kind: "cabin_rest", span: 1 });
    expect(segs[2]).toMatchObject({ kind: "bar", span: 1 });
  });
});

describe("effectivePatientRestMinutes", () => {
  it("uses type patient rest when template unset", () => {
    expect(effectivePatientRestMinutes(null, 15)).toBe(15);
    expect(effectivePatientRestMinutes(undefined, 5)).toBe(5);
  });

  it("template can only raise rest, not lower", () => {
    expect(effectivePatientRestMinutes(30, 15)).toBe(30);
    expect(effectivePatientRestMinutes(5, 15)).toBe(15);
  });
});
