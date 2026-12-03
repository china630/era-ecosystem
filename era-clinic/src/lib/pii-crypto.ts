import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALG = "aes-256-gcm";
const VERSION = "v1";

function resolveKey(primaryName: string, fallbackSecretName = "JWT_SECRET"): Buffer {
  const raw = process.env[primaryName]?.trim();
  if (raw) {
    const asB64 = Buffer.from(raw, "base64");
    if (asB64.length >= 32) return createHash("sha256").update(asB64).digest();
    return createHash("sha256").update(raw).digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${primaryName} is required in production`);
  }
  const fallback = process.env[fallbackSecretName] ?? "clinic-dev-fallback";
  return createHash("sha256").update(`${primaryName}:${fallback}`).digest();
}

export function encryptText(value: string): string {
  const key = resolveKey("PII_ENCRYPTION_KEY");
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALG, key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    iv.toString("base64url"),
    ciphertext.toString("base64url"),
    tag.toString("base64url"),
  ].join(".");
}

export function decryptText(cipherPayload: string): string | null {
  try {
    const [version, ivB64, bodyB64, tagB64] = cipherPayload.split(".");
    if (version !== VERSION || !ivB64 || !bodyB64 || !tagB64) return null;
    const key = resolveKey("PII_ENCRYPTION_KEY");
    const iv = Buffer.from(ivB64, "base64url");
    const body = Buffer.from(bodyB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const decipher = createDecipheriv(ALG, key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}