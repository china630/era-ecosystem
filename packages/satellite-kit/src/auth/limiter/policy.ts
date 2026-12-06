import type { AuthLimiter } from "./types";

/** Failed-attempt window shared by satellite staff login and the captcha hook. */
export const SATELLITE_AUTH_LIMIT_WINDOW_SEC = 15 * 60;

/**
 * Satellite staff-login buckets. Scopes are `sat:<key>:ip`,
 * `sat:<key>:ip+org+login`, and `sat:<key>:org+login`.
 * Counts are failures, checked before password verification.
 */
export const SATELLITE_AUTH_LIMITS = {
  ip: 60,
  ipOrgLogin: 8,
  orgLogin: 20,
  /** Soft threshold inside the same 15 minute window. */
  captchaFailures: 5,
} as const;

/** How long a successful login address stays on the known-IP set. */
export const KNOWN_IP_TTL_SEC = 30 * 24 * 60 * 60;

export const AUTH_RATE_LIMITED_ERROR = "Too many login attempts";
export const AUTH_RATE_LIMITED_CODE = "AUTH_RATE_LIMITED" as const;
export const CAPTCHA_REQUIRED_CODE = "CAPTCHA_REQUIRED" as const;

export type AuthLimitCode =
  | typeof AUTH_RATE_LIMITED_CODE
  | typeof CAPTCHA_REQUIRED_CODE;

/**
 * Memory fallback is stricter: thresholds divided by 3 (at least 1).
 * Redis keeps the full threshold. The limiter never disables itself.
 */
export function effectiveAuthLimit(limit: number, degraded: boolean): number {
  if (!degraded) return Math.max(1, limit);
  return Math.max(1, Math.ceil(limit / 3));
}

export function captchaEnforceMode(): "off" | "adaptive" | "always" {
  const raw = process.env.CAPTCHA_ENFORCE?.trim().toLowerCase();
  if (raw === "adaptive" || raw === "always") return raw;
  return "off";
}

/**
 * Captcha hook for a later verifier (PR-4b). `always` is true immediately.
 * `adaptive` is true once the identity has `captchaFailures` in the window.
 * Any other `CAPTCHA_ENFORCE` value (including unset) is off.
 */
export async function needsCaptcha(
  identity: string,
  opts?: { limiter?: AuthLimiter; scope?: string },
): Promise<boolean> {
  const mode = captchaEnforceMode();
  if (mode === "off") return false;
  if (mode === "always") return true;
  const limiter = opts?.limiter;
  if (!limiter) return false;
  const scope = opts?.scope ?? "login:identity";
  const hit = await limiter.get(scope, identity);
  return hit.count >= SATELLITE_AUTH_LIMITS.captchaFailures;
}
