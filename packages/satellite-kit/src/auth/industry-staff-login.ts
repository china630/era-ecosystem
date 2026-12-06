import { z } from "zod";
import type { SatelliteAuditWriter } from "../audit/satellite-audit";
import type { KitHeaderSource } from "../http/kit-call";
import { enterSatelliteTenant } from "../tenancy/satellite-tenant-context";
import { satelliteKeyFromEnv } from "../tenancy/login-hostname-memory";
import { clientIpFromRequest } from "./client-ip";
import {
  assertStaffLoginAllowed,
  recordStaffLoginFailure,
  recordStaffLoginSuccess,
  staffLoginIdentitySubject,
} from "./limiter/staff-login-limit";
import { getProcessAuthLimiter } from "./limiter/process";
import type { AuthLimitCode } from "./limiter/policy";
import {
  findUserByCredential,
  verifySatelliteUserPassword,
  type SatelliteUserRecord,
} from "./login-user";
import { ORG_NO_RE } from "./resolve-login-org";
import { recordStaffLoginAudit } from "./staff-login-audit";
import { readStaffLoginBody, readStaffLoginJson, resolveStaffLoginTenant } from "./staff-login-org";

const bodySchema = z.object({
  login: z.string().min(1),
  password: z.string().min(1),
  /** Required unless the host already names the organization. */
  orgNo: z.string().regex(ORG_NO_RE).optional(),
});

export type StaffLoginFailure = {
  ok: false;
  status: 400 | 401 | 429;
  error: string;
  code?: AuthLimitCode;
  retryAfterSec?: number;
};

export type OpenedStaffLogin =
  | { ok: true; login: string; password: string; organizationId: string }
  | StaffLoginFailure;

export type IndustryStaffLoginResult =
  | { ok: true; user: SatelliteUserRecord; organizationId: string }
  | StaffLoginFailure;

/** JSON body for a denied staff login, plus Retry-After seconds when limited. */
export function staffLoginFailureBody(result: StaffLoginFailure): {
  body: { error: string; code?: AuthLimitCode };
  retryAfterSec?: number;
} {
  const body: { error: string; code?: AuthLimitCode } = { error: result.error };
  if (result.code) body.code = result.code;
  return {
    body,
    retryAfterSec:
      result.status === 429 && result.retryAfterSec && result.retryAfterSec > 0
        ? Math.ceil(result.retryAfterSec)
        : undefined,
  };
}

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
  /** Persists AUTH_LOGIN_FAILED / AUTH_LOGIN_SUCCESS. Omitted writers skip the write. */
  audit?: SatelliteAuditWriter;
}): Promise<IndustryStaffLoginResult> {
  const opened = await openStaffLogin(input);
  if (!opened.ok) return opened;
  const source = input.headers ?? input.request;
  const ip = source ? clientIpFromRequest(source) : "unknown";
  const satelliteKey = input.satelliteKey ?? satelliteKeyFromEnv() ?? "satellite";
  const limiter = getProcessAuthLimiter();
  const identity = {
    satelliteKey,
    organizationId: opened.organizationId,
    login: opened.login,
    ip,
  };
  const identitySubject = staffLoginIdentitySubject(opened.organizationId, opened.login);
  const gate = await assertStaffLoginAllowed(limiter, identity);
  if (!gate.ok) {
    const known = await limiter.hasKnownIp(identitySubject, ip);
    await recordStaffLoginAudit(input.audit, {
      action: "AUTH_LOGIN_FAILED",
      identity: identitySubject,
      ip,
      reason: gate.code === "CAPTCHA_REQUIRED" ? "captcha_required" : "rate_limited",
      newIp: !known,
    });
    return gate;
  }
  enterSatelliteTenant({ organizationId: opened.organizationId });
  const user = await findUserByCredential(input.prisma, opened.login, opened.organizationId);
  if (!(await verifySatelliteUserPassword(opened.password, user)) || !user) {
    const known = await limiter.hasKnownIp(identitySubject, ip);
    await recordStaffLoginFailure(limiter, identity);
    await recordStaffLoginAudit(input.audit, {
      action: "AUTH_LOGIN_FAILED",
      identity: identitySubject,
      ip,
      reason: "invalid_credentials",
      newIp: !known,
    });
    return { ok: false, status: 401, error: "Invalid credentials" };
  }
  const success = await recordStaffLoginSuccess(limiter, identity);
  await recordStaffLoginAudit(input.audit, {
    action: "AUTH_LOGIN_SUCCESS",
    identity: identitySubject,
    ip,
    reason: "ok",
    newIp: success.newIp,
  });
  return { ok: true, user, organizationId: user.organizationId };
}
