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

/**
 * Test double for the public login host probe. Production parsing stays in the kit;
 * this only proves the Nest handler passes a header reader and returns the object.
 */
export function describeLoginHostBinding(source: {
  get?: (name: string) => string | null;
}): { hostBound: boolean; orgNo?: string } {
  const host = source?.get?.("x-forwarded-host") || source?.get?.("host") || "";
  return host ? { hostBound: true, orgNo: "from-header" } : { hostBound: false };
}

