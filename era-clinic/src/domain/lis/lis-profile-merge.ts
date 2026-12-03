/** Deep-merge profile objects; arrays replaced by child; null deletes key. */

export type JsonObject = Record<string, unknown>;

export function isPlainObject(v: unknown): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function deepMergeProfile(base: JsonObject, override: JsonObject): JsonObject {
  const out: JsonObject = { ...base };
  for (const [k, v] of Object.entries(override)) {
    if (v === null) {
      delete out[k];
      continue;
    }
    if (isPlainObject(v) && isPlainObject(out[k])) {
      out[k] = deepMergeProfile(out[k] as JsonObject, v);
      continue;
    }
    out[k] = v;
  }
  return out;
}

export function parseProfileBody(raw: string): JsonObject {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const parsed = JSON.parse(trimmed) as unknown;
  if (!isPlainObject(parsed)) throw new Error("Profile body must be a JSON object");
  return parsed;
}

export function effectiveSendMode(input: {
  sendMode: string;
  profileStatus: string;
}): "AUTO_SEND" | "TECH_REVIEW" | "CAPTURE_ONLY" | "AUTO_PUBLISH" {
  const status = input.profileStatus.toUpperCase();
  const mode = input.sendMode as "AUTO_SEND" | "TECH_REVIEW" | "CAPTURE_ONLY" | "AUTO_PUBLISH";
  if (status !== "VERIFIED" && (mode === "AUTO_SEND" || mode === "AUTO_PUBLISH")) {
    return "TECH_REVIEW";
  }
  return mode;
}

export function assertSendModeAllowed(input: {
  sendMode: string;
  profileStatus: string;
}): void {
  const status = input.profileStatus.toUpperCase();
  if (status !== "VERIFIED" && (input.sendMode === "AUTO_SEND" || input.sendMode === "AUTO_PUBLISH")) {
    throw new Error("AUTO_SEND/AUTO_PUBLISH requires verified profile");
  }
}
