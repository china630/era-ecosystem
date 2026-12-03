import { compareSemver } from "../src/domain/lis/lis-semver";

describe("compareSemver", () => {
  it("orders dotted versions", () => {
    expect(compareSemver("0.3.0", "0.4.0")).toBeLessThan(0);
    expect(compareSemver("0.4.0", "0.4.0")).toBe(0);
    expect(compareSemver("0.4.1", "0.4.0")).toBeGreaterThan(0);
  });
});
