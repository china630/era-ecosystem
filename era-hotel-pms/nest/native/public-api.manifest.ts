/**
 * Coarse auth kind for the global access guard.
 * Per-handler checks stay. `public` is the only kind that may arrive with no cookie and no secret header.
 * Middleware public prefixes (staff gate skipped) are not all `public` here: S2S paths keep their own header.
 */

export type HotelAuthKind =
  | "staff"
  | "service-token"
  | "pos-bridge"
  | "bridge-secret"
  | "webhook-secret"
  | "cron-secret"
  | "ibe-key"
  | "agency"
  | "guest-app"
  | "public";

type Rule = { prefix: string; kind: HotelAuthKind };

/** Longest prefix wins. More specific paths are listed before the catch-all. */
const RULES: Rule[] = [
  { prefix: "/api/auth", kind: "public" },
  { prefix: "/api/locale", kind: "public" },
  { prefix: "/api/health", kind: "public" },
  { prefix: "/api/public/platform-links", kind: "public" },
  { prefix: "/api/public/booking/rates", kind: "public" },
  { prefix: "/api/admin/contract-pricing", kind: "public" },
  { prefix: "/api/integration/mock-receiver", kind: "public" },
  { prefix: "/api/integration/mock-licensing", kind: "public" },
  { prefix: "/api/service/guest-request", kind: "public" },
  { prefix: "/api/integrations/elektraweb-bridge/health", kind: "public" },
  { prefix: "/api/agency", kind: "agency" },
  { prefix: "/api/guest-app", kind: "guest-app" },
  { prefix: "/api/public/v1", kind: "ibe-key" },
  { prefix: "/api/cron", kind: "cron-secret" },
  { prefix: "/api/admin/reports/email-cron", kind: "cron-secret" },
  { prefix: "/api/service/recurring", kind: "cron-secret" },
  { prefix: "/api/integrations/channex", kind: "webhook-secret" },
  { prefix: "/api/integrations/ota", kind: "webhook-secret" },
  { prefix: "/api/integrations/minibar-sensor", kind: "webhook-secret" },
  { prefix: "/api/integration/erp/inbound", kind: "webhook-secret" },
  { prefix: "/api/integration/staff-provision", kind: "bridge-secret" },
  { prefix: "/api/integrations/elektraweb-bridge", kind: "bridge-secret" },
  { prefix: "/api/internal/v1/workforce/roles", kind: "bridge-secret" },
  { prefix: "/api/internal/v1", kind: "service-token" },
  { prefix: "/api/integration/gl-status", kind: "service-token" },
  { prefix: "/api/pms", kind: "pos-bridge" },
  { prefix: "/api/pos", kind: "pos-bridge" },
  { prefix: "/api/settlement/pending", kind: "pos-bridge" },
];

export function hotelAuthKind(path: string): HotelAuthKind {
  const bare = path.split("?")[0] || "/";
  let match: Rule | undefined;
  for (const rule of RULES) {
    if (bare === rule.prefix || bare.startsWith(`${rule.prefix}/`)) {
      if (!match || rule.prefix.length > match.prefix.length) match = rule;
    }
  }
  return match?.kind ?? "staff";
}

export const PLACEMENT_FREEZE_ALLOW_PREFIXES = [
  "/api/auth/",
  "/api/health",
  "/api/internal/v1/placement/",
  "/api/internal/v1/runtime-config",
];
