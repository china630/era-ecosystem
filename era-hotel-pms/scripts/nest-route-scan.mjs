/**
 * Static scan of Nest controller decorators. Used by the safety-net tests.
 * Auth class is taken from the method body, not from the lifted import line.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const controllerDir = path.join(root, "nest", "native", "controllers");

const VERB = "Get|Post|Put|Patch|Delete|Options|Head";
const decoratorRe = new RegExp(`@(${VERB})\\(\\s*['"]([^'"]+)['"]\\s*\\)`, "g");

export const NONE_ALLOW_LIST = [
  {
    method: "GET",
    path: "/api/admin/contract-pricing",
    reason: "410 retired contract pricing",
  },
  {
    method: "POST",
    path: "/api/admin/contract-pricing",
    reason: "410 retired contract pricing",
  },
  {
    method: "PATCH",
    path: "/api/admin/contract-pricing/:id",
    reason: "410 retired contract pricing",
  },
  {
    method: "DELETE",
    path: "/api/admin/contract-pricing/:id",
    reason: "410 retired contract pricing",
  },
  {
    method: "GET",
    path: "/api/public/booking/rates",
    reason: "410 retired public booking rates",
  },
  {
    method: "POST",
    path: "/api/integration/mock-receiver",
    reason: "dev-only; 404 when NODE_ENV=production",
  },
];

function normalizePath(raw) {
  const pathName = raw.startsWith("/") ? raw : `/${raw}`;
  return pathName.length > 1 && pathName.endsWith("/") ? pathName.slice(0, -1) : pathName;
}

function localFunctionText(source, chunk) {
  let extra = "";
  const fnRe = /(?:async\s+)?function\s+(\w+)\s*\([^)]*\)\s*\{/g;
  for (const match of source.matchAll(fnRe)) {
    const name = match[1];
    if (!new RegExp(`\\b${name}\\s*\\(`).test(chunk)) continue;
    extra += `\n${source.slice(match.index ?? 0, (match.index ?? 0) + 1200)}`;
  }
  return `${chunk}\n${extra}`;
}

function classify(chunk, routePath) {
  const text = chunk;
  if (/requireAgencyPortalSession\(|rejectMissingAgency\(/.test(text)) return "agency";
  if (/resolveIbeTenant\(|ibePreflightHeaders\(/.test(text)) return "ibe-key";
  if (/assertPosBridgeOrPermission\(/.test(text)) return "pos-bridge";
  if (/runCronForEachTenant\(|HOTEL_CRON_SECRET|checkCronSecret\(/.test(text)) return "cron-secret";
  if (/x-channex-webhook-secret|x-era-ota-secret|x-erp-webhook-secret|verifyErpToken\(|minibar/i.test(text)) {
    return "webhook-secret";
  }
  if (
    /authenticateBridgeRequest\(|authenticateElektrawebBridgeStaff\(|x-satellite-bridge-secret|verifyPosBridge\(/.test(
      text,
    )
  ) {
    return "bridge-secret";
  }
  if (/assertEnvServiceToken\(|assertServiceToken\(|SATELLITE_EVENT_SERVICE_TOKEN/.test(text)) {
    return "service-token";
  }
  if (/enterHotelStaff\(/.test(text)) return "staff";
  if (/getSatelliteSession\(|assertHotelImportAccess\(|superAdminSession\(/.test(text)) return "session-als";
  if (/SERVICE_GUEST_TOKEN/.test(text)) return "guest-token";
  if (/readPlatformLinks\(/.test(text)) return "public";
  if (/expressKitHeaders\(|runtimeConfig\.|organizationBind\./.test(text)) return "kit";
  if (routePath.startsWith("/api/guest-app")) return "guest-app";
  if (routePath.startsWith("/api/auth") || routePath === "/api/locale" || routePath === "/api/health") {
    return "auth-edge";
  }
  if (/,\s*410\)/.test(text)) return "none";
  return "none";
}

function methodChunks(source) {
  const stripped = source.replace(/^import[\s\S]*?;\s*$/gm, "");
  const marks = [];
  for (const match of stripped.matchAll(decoratorRe)) {
    marks.push({ method: match[1].toUpperCase(), path: normalizePath(match[2]), index: match.index ?? 0 });
  }
  return marks.map((mark, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : stripped.length;
    return { ...mark, chunk: stripped.slice(mark.index, end) };
  });
}

export function scanControllerFile(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  const rel = path.relative(root, filePath).replaceAll("\\", "/");
  return methodChunks(source).map((row) => ({
    method: row.method,
    path: row.path,
    file: rel,
    auth: source.includes("@UseGuards(HotelStaffGuard)")
      ? "staff"
      : classify(localFunctionText(source, row.chunk), row.path),
  }));
}

export function scanHotelRoutes() {
  const files = [
    ...fs.readdirSync(controllerDir).filter((name) => name.endsWith(".ts")).map((name) => path.join(controllerDir, name)),
    path.join(root, "nest", "kit-api.controller.ts"),
  ];
  const routes = files.flatMap((file) => scanControllerFile(file));
  routes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
  return routes;
}

export function routeKey(route) {
  return `${route.method} ${route.path}`;
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  const routes = scanHotelRoutes();
  const none = routes.filter((route) => route.auth === "none");
  if (process.argv.includes("--json")) {
    console.log(
      JSON.stringify({
        count: routes.length,
        none: none.map(routeKey).sort(),
        allow: NONE_ALLOW_LIST.map(routeKey).sort(),
        blank: routes.filter((route) => !route.auth).length,
      }),
    );
  } else {
    console.log(JSON.stringify({ count: routes.length, none }, null, 2));
  }
}
