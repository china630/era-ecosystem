import { createHash } from "node:crypto";

/** sha256 prefix used in limiter keys. Never place the raw subject in a key. */
export function authSubjectHash(subject: string): string {
  return createHash("sha256").update(subject).digest("hex").slice(0, 32);
}

export function authLimiterStorageKey(scope: string, subject: string): string {
  return `authrl:v2:${scope}:${authSubjectHash(subject)}`;
}

export function knownIpSetKey(identity: string): string {
  return `authrl:v2:known-ip:${authSubjectHash(identity)}`;
}
