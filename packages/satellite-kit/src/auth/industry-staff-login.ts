import { z } from "zod";
import { identityMatchesPlatformSuperAdminAllowList } from "./platform-super-admin";
import { enterSatelliteTenant } from "../tenancy/satellite-tenant-context";
import {
  findUserByCredential,
  verifySatelliteUserPassword,
  type SatelliteUserRecord,
} from "./login-user";
import { ORG_NO_RE } from "./resolve-login-org";
import { readStaffLoginBody, readStaffLoginJson, resolveStaffLoginTenant } from "./staff-login-org";
import type { KitHeaderSource } from "../http/kit-call";

const bodySchema = z.object({
  login: z.string().min(1),
  password: z.string().min(1),
  /** Required unless the host already names the organization. */
  orgNo: z.string().regex(ORG_NO_RE).optional(),
});

export type OpenedStaffLogin =
  | { ok: true; login: string; password: string; organizationId: string }
  | { ok: false; status: 400 | 401 | 429; error: string };

export type IndustryStaffLoginResult =
  | { ok: true; user: SatelliteUserRecord; organizationId: string }
  | { ok: false; status: 400 | 401 | 429; error: string };

/**
 * Shared staff-login prefix: JSON, then orgNo → UUID.
 * Does not enter the tenant. `enterWith` does not survive the return to the
 * caller, so the function that queries Prisma must call `enterSatelliteTenant`
 * itself immediately before that query.
 */
export async function openStaffLogin(input: {
  request?: Request;
  headers?: KitHeaderSource;
  body?: unknown;
  isShared: boolean;
  satelliteKey?: string;
}): Promise<OpenedStaffLogin> {
  if (!input.request && !input.headers) {
    return { ok: false, status: 400, error: "Invalid JSON" };
  }
  const rawBody = input.request
    ? await readStaffLoginJson(input.request)
    : readStaffLoginBody(input.body);
  if (!rawBody.ok) {
    return { ok: false, status: rawBody.status, error: rawBody.error };
  }
  const body = bodySchema.parse(rawBody.raw);
  const source: Request | KitHeaderSource = input.headers ?? (input.request as Request);
  const tenant = await resolveStaffLoginTenant({
    orgNo: body.orgNo,
    isShared: input.isShared,
    request: source,
    satelliteKey: input.satelliteKey,
  });
  if (!tenant.ok) {
    return { ok: false, status: tenant.status, error: tenant.error };
  }
  const organizationId = tenant.organizationId?.trim() || "";
  if (!organizationId) {
    return { ok: false, status: 400, error: "orgNo is required" };
  }
  return { ok: true, login: body.login, password: body.password, organizationId };
}

/**
 * Industry `User` login. Enters the tenant in this function, then finds the
 * credential inside that org and checks the password. The satellite route
 * keeps session, roles, and cookies.
 */
export async function authenticateIndustryStaffLogin(input: {
  request?: Request;
  headers?: KitHeaderSource;
  body?: unknown;
  prisma: unknown;
  isShared: boolean;
  satelliteKey?: string;
}): Promise<IndustryStaffLoginResult> {
  const opened = await openStaffLogin(input);
  if (!opened.ok) return opened;
  enterSatelliteTenant({ organizationId: opened.organizationId });
  const user = await findUserByCredential(input.prisma, opened.login, opened.organizationId);
  if (!(await verifySatelliteUserPassword(opened.password, user)) || !user) {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }
  warnIfLocalLoginMatchesReservedIdentity(user);
  return { ok: true, user, organizationId: user.organizationId };
}

/**
 * Existing local rows that collide with the allow-list stay as ordinary users.
 * The warning carries ids only so an operator can review the row.
 */
export function warnIfLocalLoginMatchesReservedIdentity(user: {
  id: string;
  organizationId: string;
  login: string;
  email?: string | null;
}): void {
  if (
    !identityMatchesPlatformSuperAdminAllowList(user.login) &&
    !identityMatchesPlatformSuperAdminAllowList(user.email)
  ) {
    return;
  }
  console.warn(
    `[auth] RESERVED_IDENTITY_LOCAL_LOGIN userId=${user.id} organizationId=${user.organizationId}`,
  );
}
