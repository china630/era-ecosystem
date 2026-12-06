import { execFileSync } from "node:child_process";
import path from "node:path";

describe("hotel Nest auth classification", () => {
  it("classifies every route, and NONE is only the retired and dev-only allow-list", () => {
    const root = path.join(__dirname, "../..");
    const raw = execFileSync(process.execPath, ["scripts/nest-route-scan.mjs", "--json"], {
      cwd: root,
      encoding: "utf8",
    });
    const report = JSON.parse(raw) as { count: number; none: string[]; allow: string[]; blank: number };
    expect(report.count).toBeGreaterThan(580);
    expect(report.blank).toBe(0);
    expect(report.none).toEqual(report.allow);
  });
});
