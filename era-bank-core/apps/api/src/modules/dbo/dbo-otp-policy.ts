import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { HttpException, ServiceUnavailableException } from "@nestjs/common";
import {
  assertLiveConfigured,
  otpMode,
  type AdapterMode,
} from "../../integration/live-mode";

export const DBO_OTP_TTL_MS = 5 * 60 * 1000;
export const DBO_OTP_MAX_ATTEMPTS = 5;
export const DBO_OTP_REQUESTS_PER_HOUR = 5;
export const DBO_OTP_RESEND_COOLDOWN_SEC = 60;

export const INVALID_OTP_MESSAGE = "Invalid OTP";
export const OTP_UNAVAILABLE_MESSAGE = "OTP delivery unavailable";
export const OTP_RATE_LIMIT_MESSAGE = "Too many attempts. Try again later.";
export const ASAN_DENIED_MESSAGE = "Authentication failed";

/** Progressive lock after 5 total failures: 1, 2, 4, 8, 16, then 30 minutes. */
export function lockoutMinutes(failedAttempts: number): number {
  if (!Number.isFinite(failedAttempts) || failedAttempts < DBO_OTP_MAX_ATTEMPTS) return 0;
  const exponent = Math.min(failedAttempts - DBO_OTP_MAX_ATTEMPTS, 5);
  return Math.min(30, 2 ** exponent);
}

export function generateOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export class OtpDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OtpDeliveryError";
  }
}

/**
 * stub/sandbox record a code only outside production.
 * live requires provider env. Production without a live provider never issues a code.
 */
export function assertOtpCanIssue(env: NodeJS.ProcessEnv = process.env): "stub" | "live" {
  const mode: AdapterMode = otpMode(env);
  const production = (env.NODE_ENV ?? "").trim().toLowerCase() === "production";
  if (mode === "live") {
    assertLiveConfigured(
      mode,
      {
        BANK_OTP_PROVIDER: env.BANK_OTP_PROVIDER,
        BANK_OTP_API_URL: env.BANK_OTP_API_URL,
        BANK_OTP_API_KEY: env.BANK_OTP_API_KEY,
      },
      "BANK_OTP_MODE=live",
    );
    return "live";
  }
  if (production) {
    throw new OtpDeliveryError("OTP provider is not configured");
  }
  return "stub";
}

export function otpUnavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException(OTP_UNAVAILABLE_MESSAGE);
}

export function tooManyAttempts(): HttpException {
  return new HttpException(
    {
      statusCode: 429,
      message: OTP_RATE_LIMIT_MESSAGE,
      error: "Too Many Requests",
    },
    429,
  );
}

/** Live ASAN binds a person FIN; stub/sandbox bind the identifier stored at start. */
export function asanPresentedSubject(
  mode: AdapterMode,
  result: { identifier: string; fin: string },
): string {
  return mode === "live" ? result.fin : result.identifier;
}

export function dummyOtpWork(identifierHash: string, pepper: string): void {
  const code = generateOtpCode();
  const left = createHmac("sha256", pepper).update(`dummy:${identifierHash}:${code}`).digest();
  const right = createHmac("sha256", pepper).update(`dummy:${identifierHash}:otp-miss`).digest();
  timingSafeEqual(left, right);
}
