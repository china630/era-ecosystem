import {
  effectiveStabilityHours,
  isWithinStabilityWindow,
} from "@/domain/lab/lab-release-policy";

describe("lab stability hours (pure)", () => {
  it("uses minimum of analyte and service hours", () => {
    expect(
      effectiveStabilityHours({
        analyteHours: 4,
        serviceHours: 8,
        tenantDefaultHours: 2,
      }),
    ).toBe(4);
    expect(
      effectiveStabilityHours({
        analyteHours: 6,
        serviceHours: 3,
        tenantDefaultHours: 2,
      }),
    ).toBe(3);
  });

  it("falls back to tenant default when analyte and service unset", () => {
    expect(
      effectiveStabilityHours({
        analyteHours: null,
        serviceHours: undefined,
        tenantDefaultHours: 2,
      }),
    ).toBe(2);
  });

  it("zero or negative hours disable reuse", () => {
    expect(
      effectiveStabilityHours({
        analyteHours: 0,
        serviceHours: 8,
        tenantDefaultHours: 2,
      }),
    ).toBeNull();
    expect(
      effectiveStabilityHours({
        analyteHours: -1,
        serviceHours: 4,
        tenantDefaultHours: 2,
      }),
    ).toBeNull();
  });

  it("stability window inclusive at boundary", () => {
    const anchor = new Date("2026-12-03T08:00:00.000Z");
    const atBoundary = new Date(anchor.getTime() + 2 * 60 * 60 * 1000);
    const pastBoundary = new Date(atBoundary.getTime() + 1);
    expect(
      isWithinStabilityWindow({ anchor, now: atBoundary, stabilityHours: 2 }),
    ).toBe(true);
    expect(
      isWithinStabilityWindow({ anchor, now: pastBoundary, stabilityHours: 2 }),
    ).toBe(false);
    expect(isWithinStabilityWindow({ anchor, now: atBoundary, stabilityHours: null })).toBe(
      false,
    );
  });
});