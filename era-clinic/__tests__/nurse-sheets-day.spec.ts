import { parsePractitionerIdsParam } from "@/domain/reception/nurse-sheets-day.service";

describe("parsePractitionerIdsParam", () => {
  it("returns empty for nullish", () => {
    expect(parsePractitionerIdsParam(null)).toEqual([]);
    expect(parsePractitionerIdsParam(undefined)).toEqual([]);
    expect(parsePractitionerIdsParam("")).toEqual([]);
  });

  it("splits comma list and trims", () => {
    expect(parsePractitionerIdsParam(" a, b ,c ")).toEqual(["a", "b", "c"]);
  });

  it("dedupes while preserving first order", () => {
    expect(parsePractitionerIdsParam(["b,a", "a,c"])).toEqual(["b", "a", "c"]);
  });
});
