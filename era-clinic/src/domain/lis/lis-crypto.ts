import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const LIS_CONNECTOR_TOKEN_PREFIX = "lisc_";

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a.toLowerCase(), "hex");
  const right = Buffer.from(b.toLowerCase(), "hex");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function mintLisConnectorToken(): string {
  return `${LIS_CONNECTOR_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function verifyHmacSignature(
  token: string,
  rawBody: string,
  signatureHeader: string | undefined,
): boolean {
  const sig = (signatureHeader ?? "").trim();
  const expectedHex = createHmac("sha256", token).update(rawBody, "utf8").digest("hex");
  const provided = sig.toLowerCase().startsWith("sha256=")
    ? sig.slice("sha256=".length).trim().toLowerCase()
    : sig.toLowerCase();
  if (!provided) return false;
  return safeEqualHex(provided, expectedHex);
}

export function parseBearerToken(authorization: string | undefined): string | null {
  const raw = authorization?.trim() ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(raw);
  if (!m) return null;
  const token = m[1]!.trim();
  if (!token.startsWith(LIS_CONNECTOR_TOKEN_PREFIX)) return null;
  return token;
}

const TIMESTAMP_WINDOW_MS = 5 * 60 * 1000;

export function assertTimestampWindow(header: string | undefined): void {
  if (!header?.trim()) throw new Error("Missing X-Era-Timestamp");
  const ts = Number(header);
  if (!Number.isFinite(ts)) throw new Error("Invalid X-Era-Timestamp");
  const skew = Math.abs(Date.now() - ts);
  if (skew > TIMESTAMP_WINDOW_MS) throw new Error("Timestamp outside allowed window");
}