import {
  AUTH_RATE_LIMITED_CODE,
  AUTH_RATE_LIMITED_ERROR,
  CAPTCHA_REQUIRED_CODE,
  KNOWN_IP_TTL_SEC,
  SATELLITE_AUTH_LIMIT_WINDOW_SEC,
  SATELLITE_AUTH_LIMITS,
  effectiveAuthLimit,
  needsCaptcha,
  type AuthLimitCode,
} from "./policy";
import type { AuthLimiter, KnownIpStore } from "./types";

export type StaffLoginLimitDenial = {
  ok: false;
  status: 401 | 429;
  error: string;
  code: AuthLimitCode;
  retryAfterSec?: number;
};

export type StaffLoginLimitIdentity = {
  satelliteKey: string;
  organizationId: string;
  login: string;
  ip: string;
};

type Bucket = {
  scope: string;
  subject: string;
  limit: number;
  kind: "ip" | "pair" | "identity";
};

function normalizeLogin(login: string): string {
  return login.trim().toLowerCase();
}

export function staffLoginIdentitySubject(organizationId: string, login: string): string {
  return `${organizationId.trim()}|${normalizeLogin(login)}`;
}

function scopes(satelliteKey: string): { ip: string; pair: string; identity: string } {
  const key = satelliteKey.trim() || "satellite";
  return {
    ip: `sat:${key}:ip`,
    pair: `sat:${key}:ip+org+login`,
    identity: `sat:${key}:org+login`,
  };
}

function buckets(input: StaffLoginLimitIdentity): Bucket[] {
  const scope = scopes(input.satelliteKey);
  const identity = staffLoginIdentitySubject(input.organizationId, input.login);
  const ip = input.ip.trim() || "unknown";
  return [
    { scope: scope.ip, subject: ip, limit: SATELLITE_AUTH_LIMITS.ip, kind: "ip" },
    {
      scope: scope.pair,
      subject: `${ip}|${identity}`,
      limit: SATELLITE_AUTH_LIMITS.ipOrgLogin,
      kind: "pair",
    },
    {
      scope: scope.identity,
      subject: identity,
      limit: SATELLITE_AUTH_LIMITS.orgLogin,
      kind: "identity",
    },
  ];
}

function identityScope(input: StaffLoginLimitIdentity): string {
  return scopes(input.satelliteKey).identity;
}

/**
 * Check counters before password verification so a lock cannot be probed
 * by a correct password. The global identity bucket does not block an address
 * that signed in successfully for this identity in the last 30 days; that
 * address is still limited by the ip+org+login bucket.
 */
export async function assertStaffLoginAllowed(
  limiter: AuthLimiter & KnownIpStore,
  input: StaffLoginLimitIdentity,
): Promise<{ ok: true } | StaffLoginLimitDenial> {
  const identity = staffLoginIdentitySubject(input.organizationId, input.login);
  const known = await limiter.hasKnownIp(identity, input.ip);
  let retryAfterSec = 0;
  let blocked = false;
  for (const bucket of buckets(input)) {
    if (bucket.kind === "identity" && known) continue;
    const hit = await limiter.get(bucket.scope, bucket.subject);
    const limit = effectiveAuthLimit(bucket.limit, limiter.degraded);
    if (hit.count >= limit) {
      blocked = true;
      retryAfterSec = Math.max(retryAfterSec, hit.ttlSec || SATELLITE_AUTH_LIMIT_WINDOW_SEC);
    }
  }
  if (blocked) {
    return {
      ok: false,
      status: 429,
      error: AUTH_RATE_LIMITED_ERROR,
      code: AUTH_RATE_LIMITED_CODE,
      retryAfterSec: Math.max(1, retryAfterSec),
    };
  }
  const captcha = await needsCaptcha(identity, {
    limiter,
    scope: identityScope(input),
  });
  if (captcha) {
    return {
      ok: false,
      status: 401,
      error: AUTH_RATE_LIMITED_ERROR,
      code: CAPTCHA_REQUIRED_CODE,
    };
  }
  return { ok: true };
}

export async function recordStaffLoginFailure(
  limiter: AuthLimiter & KnownIpStore,
  input: StaffLoginLimitIdentity,
): Promise<void> {
  for (const bucket of buckets(input)) {
    await limiter.hit(bucket.scope, bucket.subject, SATELLITE_AUTH_LIMIT_WINDOW_SEC);
  }
}

export async function recordStaffLoginSuccess(
  limiter: AuthLimiter & KnownIpStore,
  input: StaffLoginLimitIdentity,
): Promise<{ newIp: boolean }> {
  const identity = staffLoginIdentitySubject(input.organizationId, input.login);
  const newIp = !(await limiter.hasKnownIp(identity, input.ip));
  await limiter.rememberKnownIp(identity, input.ip, KNOWN_IP_TTL_SEC);
  const pair = buckets(input).find((bucket) => bucket.kind === "pair");
  if (pair) await limiter.del(pair.scope, pair.subject);
  return { newIp };
}
