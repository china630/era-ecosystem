import fs from "fs";
import path from "path";
import { PUBLIC_API_ROUTES } from "@/lib/auth/api-route-permissions";
import { matchesAnyRoute } from "@/lib/auth/route-match";

describe("GET /api/health", () => {
  it("is public and Nest register returns the ok payload", () => {
    expect(matchesAnyRoute(PUBLIC_API_ROUTES, "/api/health")).toBe(true);
    const src = fs.readFileSync(path.join(__dirname, "../nest/generated/health.ts"), "utf8");
    expect(src).toMatch(/ok:\s*true/);
    expect(src).toMatch(/service:\s*"era-crm"/);
  });
});
