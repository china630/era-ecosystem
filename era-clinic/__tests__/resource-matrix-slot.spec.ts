import { resourceMatrixSlotGone } from "@/domain/procedure/resource-matrix-slot";

describe("resourceMatrixSlotGone", () => {
  it("keeps NO_SHOW / COMPLETED / CHECKED_IN bars when episode is CLOSED", () => {
    for (const status of ["NO_SHOW", "COMPLETED", "CHECKED_IN", "SCHEDULED"] as const) {
      expect(
        resourceMatrixSlotGone({ orderStatus: status, episodeStatus: "CLOSED" }),
      ).toBe(false);
    }
  });

  it("clears CANCELLED / UNPAID_MISSED / PROPOSED and missing order", () => {
    expect(
      resourceMatrixSlotGone({ orderStatus: "CANCELLED", episodeStatus: "CLOSED" }),
    ).toBe(true);
    expect(
      resourceMatrixSlotGone({ orderStatus: "UNPAID_MISSED", episodeStatus: "OPEN" }),
    ).toBe(true);
    expect(
      resourceMatrixSlotGone({ orderStatus: "PROPOSED", episodeStatus: "OPEN" }),
    ).toBe(true);
    expect(resourceMatrixSlotGone({ orderStatus: null, episodeStatus: "CLOSED" })).toBe(
      true,
    );
  });

  it("does not wipe OPEN-episode live seats", () => {
    expect(
      resourceMatrixSlotGone({ orderStatus: "SCHEDULED", episodeStatus: "OPEN" }),
    ).toBe(false);
  });
});
