import fs from "fs";
import path from "path";
import {
  API_ROUTE_RULES,
  HANDLER_GATE_EXCEPTIONS,
  PUBLIC_API_ROUTES,
  apiRoutePermissions,
} from "@/lib/auth/api-route-permissions";
import {
  AUTH_ONLY_PAGES,
  PAGE_ROUTE_RULES,
  isPublicStaffPage,
  routePermissions,
} from "@/lib/auth/page-route-permissions";
import { matchRoutePattern, matchesAnyRoute } from "@/lib/auth/route-match";

const ROOT = path.join(__dirname, "..");
const APP = path.join(ROOT, "app");
const NEST = path.join(ROOT, "nest");

function walk(dir: string, fileName: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, fileName, out);
    else if (entry.name === fileName) out.push(full);
  }
  return out;
}

function walkTs(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTs(full, out);
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

/** `app/a/[id]/b/page.tsx` → `/a/x1/b`; route groups drop out. */
function samplePath(file: string, base: string): string {
  const rel = path.relative(base, path.dirname(file)).split(path.sep).filter(Boolean);
  const segs = rel
    .filter((s) => !(s.startsWith("(") && s.endsWith(")")))
    .map((s) => (s.startsWith("[") ? "x1" : s));
  return `/${segs.join("/")}`;
}

/** Express `/api/leads/:id/assign` → `/api/leads/x1/assign` for catalog matching. */
function expressToSample(route: string): string {
  return route
    .split("?")[0]!
    .split("/")
    .map((seg) => (seg.startsWith(":") ? "x1" : seg))
    .join("/");
}

function collectNestApiPaths(): string[] {
  const files = [
    ...walkTs(path.join(NEST, "generated")),
    path.join(NEST, "integrations-routes.ts"),
    path.join(NEST, "kit-routes.ts"),
  ].filter((f) => fs.existsSync(f) && !f.endsWith(`${path.sep}register.ts`));

  const paths = new Set<string>();
  const verbRe = /\bhttp\.(?:get|post|put|patch|delete)\(\s*["']([^"']+)["']/g;
  const mountRe = /\bmount\(\s*\w+\s*,\s*["'](?:get|post|put|patch|delete)["']\s*,\s*["']([^"']+)["']/g;
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(verbRe)) paths.add(expressToSample(m[1]!));
    for (const m of src.matchAll(mountRe)) paths.add(expressToSample(m[1]!));
  }
  return [...paths].sort();
}

const pageFiles = walk(APP, "page.tsx").filter(
  (f) => !path.relative(APP, f).split(path.sep).includes("api"),
);
const pagePaths = pageFiles.map((f) => samplePath(f, APP));
const apiPaths = collectNestApiPaths();

describe("page inventory", () => {
  it.each(pagePaths)("%s is public, session-only, or mapped to a grant", (p) => {
    expect(isPublicStaffPage(p) || routePermissions(p) !== null).toBe(true);
  });

  it("every page rule and session-only page matches a real page", () => {
    for (const [pattern] of PAGE_ROUTE_RULES) {
      expect({ pattern, hit: pagePaths.some((p) => matchRoutePattern(pattern, p)) }).toEqual({
        pattern,
        hit: true,
      });
    }
    for (const pattern of AUTH_ONLY_PAGES) {
      expect({ pattern, hit: pagePaths.some((p) => matchRoutePattern(pattern, p)) }).toEqual({
        pattern,
        hit: true,
      });
    }
  });
});

describe("API inventory (Nest)", () => {
  it("collected Nest staff API paths", () => {
    expect(apiPaths.length).toBeGreaterThan(20);
  });

  it.each(apiPaths)("%s is public, a declared handler exception, session-only, or mapped to a grant", (p) => {
    expect(
      matchesAnyRoute(PUBLIC_API_ROUTES, p) ||
        matchesAnyRoute(HANDLER_GATE_EXCEPTIONS, p) ||
        apiRoutePermissions(p) !== null,
    ).toBe(true);
  });

  it("every API rule and handler exception matches a real Nest route", () => {
    for (const pattern of [...API_ROUTE_RULES.map(([p]) => p), ...HANDLER_GATE_EXCEPTIONS]) {
      expect({ pattern, hit: apiPaths.some((p) => matchRoutePattern(pattern, p)) }).toEqual({
        pattern,
        hit: true,
      });
    }
  });

  it("generated Nest staff handlers enter via enterCrmStaff or getSatelliteSession unless public/exception", () => {
    const generated = walkTs(path.join(NEST, "generated")).filter(
      (f) => !f.endsWith(`${path.sep}register.ts`) && !f.endsWith(`${path.sep}health.ts`),
    );
    const missing = generated
      .map((file) => {
        const src = fs.readFileSync(file, "utf8");
        const routes = [...src.matchAll(/\bhttp\.(?:get|post|put|patch|delete)\(\s*["']([^"']+)["']/g)].map(
          (m) => m[1]!,
        );
        const staff = routes.filter(
          (r) =>
            !matchesAnyRoute(PUBLIC_API_ROUTES, expressToSample(r)) &&
            !matchesAnyRoute(HANDLER_GATE_EXCEPTIONS, expressToSample(r)),
        );
        if (staff.length === 0) return null;
        if (/enterCrmStaff\(|getSatelliteSession\(/.test(src)) return null;
        return path.relative(ROOT, file).replace(/\\/g, "/");
      })
      .filter(Boolean);
    expect(missing).toEqual([]);
  });

  it("middleware public API prefixes are declared in PUBLIC_API_ROUTES", () => {
    const src = fs.readFileSync(path.join(ROOT, "middleware.ts"), "utf8");
    const block = /publicApiPrefixes:\s*\[([\s\S]*?)\]/.exec(src)?.[1] ?? "";
    const prefixes = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
    for (const prefix of prefixes) {
      expect(matchesAnyRoute(PUBLIC_API_ROUTES, prefix)).toBe(true);
    }
  });
});
