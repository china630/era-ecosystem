/** Jest stub — kit barrel pulls jose ESM under CJS Jest. */
const als: { organizationId?: string } = {};

export function satelliteOrganizationId(): string {
  return process.env.ERA_SATELLITE_ORGANIZATION_ID || "test-org";
}

export function enterSatelliteTenant(ctx: { organizationId?: string }): void {
  als.organizationId = ctx.organizationId?.trim() || undefined;
}

export function resolveSatelliteTenantOrgId(): string | null {
  if (als.organizationId) return als.organizationId;
  const bind = process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim();
  return bind || null;
}

export function getSatelliteTenantContext(): { organizationId?: string } | undefined {
  return als.organizationId ? { organizationId: als.organizationId } : undefined;
}

export function runWithSatelliteTenant<T>(
  ctx: { organizationId?: string },
  fn: () => T,
): T {
  const prev = als.organizationId;
  als.organizationId = ctx.organizationId?.trim() || undefined;
  try {
    return fn();
  } finally {
    als.organizationId = prev;
  }
}

/** Test helper: clear enterWith store between cases. */
export function resetSatelliteTenantAlsForTests(): void {
  als.organizationId = undefined;
}

export function getRuntimeConfigMemory(): { vendorBridgesEnabled?: boolean } {
  return {};
}

export async function hashPassword(password: string): Promise<string> {
  return `salt:${password}`;
}

export class StaffPinRequiredError extends Error {
  readonly statusCode = 400;
  readonly code = "PIN_REQUIRED";
  constructor(message = "Staff PIN or pinHash is required") {
    super(message);
    this.name = "StaffPinRequiredError";
  }
}

export async function resolveStaffSecret(input: {
  pin?: string | null;
  pinHash?: string | null;
}): Promise<{ passwordHash: string }> {
  const pinHash = input.pinHash?.trim();
  if (pinHash && /^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(pinHash)) {
    return { passwordHash: pinHash };
  }
  const pin = input.pin?.trim();
  if (pin) return { passwordHash: await hashPassword(pin) };
  throw new StaffPinRequiredError();
}

export class IndustryModuleInactiveError extends Error {
  constructor(message = "Industry module inactive") {
    super(message);
    this.name = "IndustryModuleInactiveError";
  }
}

/** Placement slice — load real kit implementation (CJS dist). */
export {
  exportOrgSlice,
  exportOrgSliceLabSummary,
  importOrgSlice,
  ORG_SLICE_FORMAT_VERSION,
  ORG_SLICE_NOTE_HOTEL_V1,
} from "../../../packages/satellite-kit/dist/placement/slice-export.js";

/** Full-org OrgFullSliceV2 (product path). */
export {
  ORG_FULL_SLICE_FORMAT_VERSION,
  ORG_FULL_SLICE_NOTE,
  buildDelegatesFromPrismaClient,
  checksumFullSlicePayload,
  exportFullOrgSlice,
  exportFullOrgSliceLabSummary,
  fullOrgSliceSummary,
  importFullOrgSlice,
  listTenantModelNames,
  orderTenantModelsByFk,
  prismaClientKeyForModel,
} from "../../../packages/satellite-kit/dist/placement/full-org-slice.js";

/** Barrel mock cannot load the kit phone module (Jest compiles that CJS to an empty export). */
export function normalizePersonPhone(input: { raw: string; nationalityIso?: string | null }) {
  const raw = String(input.raw ?? "").trim();
  if (!raw) {
    return { status: "empty" as const, display: "", e164: null, reasonKey: "empty" };
  }
  if (raw.startsWith("+")) {
    return { status: "unchanged" as const, display: raw, e164: raw, reasonKey: "unchanged" };
  }
  return { status: "unchanged" as const, display: raw, e164: null, reasonKey: "unchanged" };
}

/** Safety-net double: missing or wrong service token is a 401, never an open gate. */
export function assertEnvServiceToken(): { ok: false; status: 401; error: string } {
  return { ok: false, status: 401, error: "Service token rejected" };
}

export function agencyAuthCookieName(): string {
  return "era_agency_session";
}

export function getBearerOrCookieToken(): string | undefined {
  return undefined;
}

export function satelliteRuntimeConfig(): { deploymentTopology: string } {
  return { deploymentTopology: "DEDICATED" };
}

export async function runCronForEachTenant(): Promise<{ ok: false; status: 401; reason: string }> {
  return { ok: false, status: 401, reason: "unauthorized" };
}

export function resolveSatelliteOrganizationId(): { organizationId: string; source: "fallback" } {
  return { organizationId: "", source: "fallback" };
}

export function resolveSatelliteEventServiceToken(): string {
  return "";
}

export function isFolkloreS2sToken(): boolean {
  return false;
}

export async function readSatelliteStaffSession(): Promise<null> {
  return null;
}

export async function authenticateIndustryStaffLogin(): Promise<{
  ok: false;
  status: 401;
  error: string;
}> {
  return { ok: false, status: 401, error: "Invalid credentials" };
}

export class SatelliteOrganizationUnboundError extends Error {
  constructor(message = "Satellite organizationId is not bound") {
    super(message);
    this.name = "SatelliteOrganizationUnboundError";
  }
}

export class CronOrganizationListError extends Error {
  readonly reason: string;
  constructor(reason: string, message = reason) {
    super(message);
    this.reason = reason;
    this.name = "CronOrganizationListError";
  }
}

/** Pool registry is unavailable in the DB-free safety net, same as an unbound process. */
export async function listCronOrganizationIds(): Promise<string[]> {
  throw new SatelliteOrganizationUnboundError();
}

export async function verifyAgencySession(token: string): Promise<{
  agencyId: string;
  organizationId: string;
  email: string;
  agencyCode: string;
}> {
  if (token !== "agency-token") throw new Error("Invalid agency session");
  return {
    agencyId: "agency-1",
    organizationId: "11111111-1111-4111-8111-111111111111",
    email: "agency@example.test",
    agencyCode: "AG",
  };
}

export async function requireSatelliteModule(): Promise<void> {
  return undefined;
}

export async function assertHotelModuleActive(): Promise<void> {
  return undefined;
}

export function isPlatformSuperAdminUser(): boolean {
  return false;
}

export function isOrganizationPlacementFrozen(organizationId?: string | null): boolean {
  const org = organizationId?.trim() || "";
  if (!org) return false;
  const frozen = (process.env.ERA_PLACEMENT_FROZEN_ORG_IDS ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return frozen.includes(org);
}

export function placementFrozenJsonBody(): { error: string } {
  return { error: "Organization frozen for placement hop" };
}

export function expressKitHeaders(req: { get?: (name: string) => string | undefined }) {
  return { get: (name: string) => req.get?.(name) ?? null };
}

export function createRuntimeConfigHandlers() {
  return {
    readFrom: async () => ({ status: 401, body: { error: "Unauthorized" } }),
    writeFrom: async () => ({ status: 401, body: { error: "Unauthorized" } }),
  };
}

export function createOrganizationBindHandlers() {
  return {
    readFrom: async () => ({ status: 401, body: { error: "Unauthorized" } }),
    writeFrom: async () => ({ status: 401, body: { error: "Unauthorized" } }),
  };
}

export function readPlatformLinks() {
  return { status: 200, body: { links: [] } };
}

export function describeLoginHostBinding(source: {
  get?: (name: string) => string | null;
}): { hostBound: boolean; orgNo?: string } {
  const host = source?.get?.("x-forwarded-host") || source?.get?.("host") || "";
  return host ? { hostBound: true, orgNo: "from-header" } : { hostBound: false };
}

export async function fetchVoenPreviewFromRequest(req: { url: string }): Promise<{ voen: string }> {
  return { voen: new URL(req.url).searchParams.get("voen") ?? "" };
}

export function personPhoneDedupDigits(raw: string) {
  return String(raw ?? "").replace(/\D/g, "");
}

export const PERSON_PHONE_POLISH_REGIONS = ["AZ", "KZ", "RU", "TR"] as const;

export {
  normalizeListPagination,
  parsePaginatedList,
  DEFAULT_LIST_PAGE_SIZE,
  LIST_PAGE_SIZE_OPTIONS,
} from "../../../packages/satellite-kit/dist/ui/paginated-list.js";

export {
  HTTP_MUTATION_ENTITY_TYPE,
  isMutationAuditExemptPath,
  isHttpMutationMethod,
  withMutationAudit,
} from "../../../packages/satellite-kit/dist/audit/mutation-audit-belt.js";

