import { createHash, createHmac, timingSafeEqual } from "crypto";

export function hashLoginIdentifier(identifier: string): string {
  return createHash("sha256").update(identifier.trim().toUpperCase()).digest("hex");
}

/**
 * OTP verifier. The pepper is the HMAC key; the challenge id is mixed into the
 * message so two challenges never share a hash and a stolen hash cannot be
 * replayed against another row. Plain SHA-256 of the code is not a verifier.
 */
export function hashOtpCode(challengeId: string, code: string, pepper: string): string {
  return createHmac("sha256", pepper)
    .update(`${challengeId}:${code.trim()}`)
    .digest("hex");
}

/** Constant-time compare for equal-length hex digests (OTP and login hashes). */
export function digestEqual(left: string, right: string): boolean {
  try {
    const a = Buffer.from(left, "utf8");
    const b = Buffer.from(right, "utf8");
    if (a.length === 0 || a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex");
}

export type CustomerJwtPayload = {
  sub: string;
  channel: "RETAIL" | "CORPORATE";
  accountIds: string[];
  globalPersonId?: string;
  signatoryRole?: string;
  exp: number;
  iat: number;
};

export function signCustomerJwt(
  payload: Omit<CustomerJwtPayload, "exp" | "iat">,
  secret: string,
  ttlMinutes = 15,
): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const full: CustomerJwtPayload = {
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlMinutes * 60,
  };
  const body = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function verifyCustomerJwt(token: string, secret: string): CustomerJwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  try {
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as CustomerJwtPayload;
  if (!payload.sub || !payload.channel || !Array.isArray(payload.accountIds)) return null;
  if (payload.exp * 1000 < Date.now()) return null;
  return payload;
}
