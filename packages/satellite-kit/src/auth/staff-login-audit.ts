import { recordSatelliteAudit, type SatelliteAuditWriter } from "../audit/satellite-audit";
import { authSubjectHash } from "./limiter/hash";

export type StaffLoginAuditReason =
  | "invalid_credentials"
  | "rate_limited"
  | "captcha_required"
  | "ok";

/**
 * One audit point for satellite staff login.
 * Identity and address are sha256 prefixes. The raw login, password, and IP are not stored.
 */
export async function recordStaffLoginAudit(
  writer: SatelliteAuditWriter | undefined,
  input: {
    action: "AUTH_LOGIN_FAILED" | "AUTH_LOGIN_SUCCESS";
    identity: string;
    ip: string;
    reason: StaffLoginAuditReason;
    newIp: boolean;
  },
): Promise<void> {
  if (!writer) return;
  const identityHash = authSubjectHash(input.identity);
  const ipHash = authSubjectHash(input.ip);
  try {
    await recordSatelliteAudit(writer, {
      userId: null,
      entityType: "Auth",
      entityId: identityHash,
      action: input.action,
      ipAddress: null,
      changes: {
        identityHash,
        ipHash,
        reason: input.reason,
        newIp: input.newIp,
      },
    });
  } catch {
    console.error("[satellite-audit] AUTH_LOGIN record failed");
  }
}
