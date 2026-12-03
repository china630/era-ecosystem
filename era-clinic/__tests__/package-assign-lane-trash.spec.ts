import {
  canTrashAssignLane,
  clearExtraDraftForLane,
  cutAllPendingForLane,
  extraCutKey,
  laneMinusDisabled,
  lanePlusDisabled,
  needsFirstPaidExtraConfirm,
} from "@/domain/sanatorium/package-assign-lane-trash";

describe("package-assign-lane-trash", () => {
  it("shows trash for pure unpaid", () => {
    expect(canTrashAssignLane({ hasUnlockedPackage: false, unpaidQty: 12 })).toBe(true);
  });

  it("shows trash for unlocked package", () => {
    expect(canTrashAssignLane({ hasUnlockedPackage: true, unpaidQty: 0 })).toBe(true);
  });

  it("hides trash for paid-only / locked-only (no unpaid)", () => {
    expect(canTrashAssignLane({ hasUnlockedPackage: false, unpaidQty: 0 })).toBe(false);
  });

  it("shows trash for locked package when unpaid remains", () => {
    expect(canTrashAssignLane({ hasUnlockedPackage: false, unpaidQty: 3 })).toBe(true);
  });

  it("extraCutKey is code|regime", () => {
    expect(extraCutKey("HG4", "r1")).toBe("HG4|r1");
  });

  it("clearExtraDraftForLane drops matching code+regime only", () => {
    const draft = [
      { key: "a", procedureCode: "HG4", regimeKey: "r1", qty: 12 },
      { key: "b", procedureCode: "HG4", regimeKey: "r2", qty: 2 },
      { key: "c", procedureCode: "OTHER", regimeKey: "r1", qty: 1 },
    ];
    const next = clearExtraDraftForLane(draft, "HG4", "r1", (row) => row.regimeKey ?? "");
    expect(next.map((r) => r.key)).toEqual(["b", "c"]);
  });

  it("cutAllPendingForLane sets cut to pending count", () => {
    const next = cutAllPendingForLane({ "HG4|r1": 1 }, "HG4", "r1", 12);
    expect(next["HG4|r1"]).toBe(12);
  });

  it("cutAllPendingForLane clears key when pendingCount is 0", () => {
    const next = cutAllPendingForLane({ "HG4|r1": 3, keep: 1 }, "HG4", "r1", 0);
    expect(next["HG4|r1"]).toBeUndefined();
    expect(next.keep).toBe(1);
  });
});

describe("lanePlusDisabled / laneMinusDisabled / first paid confirm", () => {
  it("plus stays enabled on locked when stay free > 0", () => {
    expect(lanePlusDisabled({ freeStayAdds: 3 })).toBe(false);
  });

  it("plus disables only when stay free is 0 (pkgLocked irrelevant)", () => {
    expect(lanePlusDisabled({ freeStayAdds: 0 })).toBe(true);
  });

  it("minus freezes at kept floor (locked consumed, no draft above)", () => {
    expect(
      laneMinusDisabled({
        unpaidQty: 0,
        totalGoal: 3,
        minusFloor: 3,
      }),
    ).toBe(true);
  });

  it("minus peels unpaid even when package fact is at floor", () => {
    expect(
      laneMinusDisabled({
        unpaidQty: 2,
        totalGoal: 5,
        minusFloor: 3,
      }),
    ).toBe(false);
  });

  it("minus peels package rem/draft above kept even on locked card", () => {
    expect(
      laneMinusDisabled({
        unpaidQty: 0,
        totalGoal: 4,
        minusFloor: 3,
      }),
    ).toBe(false);
  });

  it("minus respects floor when no unpaid", () => {
    expect(
      laneMinusDisabled({
        unpaidQty: 0,
        totalGoal: 2,
        minusFloor: 2,
      }),
    ).toBe(true);
    expect(
      laneMinusDisabled({
        unpaidQty: 0,
        totalGoal: 3,
        minusFloor: 2,
      }),
    ).toBe(false);
  });

  it("first paid confirm once until acked or unpaid path exists", () => {
    expect(
      needsFirstPaidExtraConfirm({
        acked: false,
        hasUnpaidDraft: false,
        hasPendingUnpaid: false,
        restoringCut: false,
      }),
    ).toBe(true);
    expect(
      needsFirstPaidExtraConfirm({
        acked: true,
        hasUnpaidDraft: false,
        hasPendingUnpaid: false,
        restoringCut: false,
      }),
    ).toBe(false);
    expect(
      needsFirstPaidExtraConfirm({
        acked: false,
        hasUnpaidDraft: true,
        hasPendingUnpaid: false,
        restoringCut: false,
      }),
    ).toBe(false);
    expect(
      needsFirstPaidExtraConfirm({
        acked: false,
        hasUnpaidDraft: false,
        hasPendingUnpaid: true,
        restoringCut: false,
      }),
    ).toBe(false);
    expect(
      needsFirstPaidExtraConfirm({
        acked: false,
        hasUnpaidDraft: false,
        hasPendingUnpaid: false,
        restoringCut: true,
      }),
    ).toBe(false);
  });
});
