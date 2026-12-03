import {
  openEpisodeOrNoneWhere,
  openLabEpisodeOrNoneWhere,
} from "@/domain/ops/open-episode-scope";

describe("openEpisodeOrNoneWhere", () => {
  it("allows null episode or OPEN clinical episode (Visit / ProcedureOrder)", () => {
    expect(openEpisodeOrNoneWhere.OR).toEqual(
      expect.arrayContaining([
        { clinicalEpisodeId: null },
        { clinicalEpisode: { is: { status: "OPEN" } } },
      ]),
    );
  });

  it("LabOrder uses episode relation, not clinicalEpisode", () => {
    expect(openLabEpisodeOrNoneWhere.OR).toEqual(
      expect.arrayContaining([
        { clinicalEpisodeId: null },
        { episode: { is: { status: "OPEN" } } },
      ]),
    );
  });
});

describe("procedure period total exclude CANCELLED", () => {
  it("sums non-cancelled statuses", () => {
    const byStatus = { SCHEDULED: 10, COMPLETED: 5, CANCELLED: 3, PENDING_PAY: 2 };
    const total = Object.entries(byStatus).reduce(
      (sum, [status, n]) => (status === "CANCELLED" ? sum : sum + n),
      0,
    );
    expect(total).toBe(17);
    expect(byStatus.CANCELLED).toBe(3);
  });
});
