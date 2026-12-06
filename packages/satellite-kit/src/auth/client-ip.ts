import type { KitHeaderSource } from "../http/kit-call";

/**
 * Header a trusted internal caller (service token) may use to forward the
 * end-user address. Callers must not honour it unless the service token checks out.
 */
export const ERA_FORWARDED_CLIENT_IP_HEADER = "x-era-client-ip";

export type ClientIpSource =
  | Request
  | KitHeaderSource
  | {
      ip?: string;
      headers?:
        | Headers
        | KitHeaderSource
        | Record<string, string | string[] | undefined>;
      socket?: { remoteAddress?: string | null };
      get?(name: string): string | null | undefined;
    };

/** `TRUST_PROXY_HOPS`, default 1. Non-numeric or negative values fall back to 1. */
export function trustedProxyHopsFromEnv(raw?: string | null): number {
  const source = raw ?? process.env.TRUST_PROXY_HOPS;
  if (source == null || String(source).trim() === "") return 1;
  const n = Number(source);
  if (!Number.isFinite(n) || n < 0) return 1;
  return Math.floor(n);
}

/** Strip a port, brackets, and an IPv6 zone; map IPv4-mapped IPv6 to IPv4. */
export function normalizeClientIp(raw: string): string {
  let value = raw.trim();
  if (!value) return "";
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    if (end > 1) value = value.slice(1, end);
  } else if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(value)) {
    value = value.replace(/:\d+$/, "");
  }
  const zone = value.indexOf("%");
  if (zone >= 0) value = value.slice(0, zone);
  value = value.trim().toLowerCase();
  if (value.startsWith("::ffff:")) {
    const mapped = value.slice("::ffff:".length);
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(mapped)) return mapped;
  }
  return value;
}

function readHeader(source: ClientIpSource, name: string): string | null {
  const lower = name.toLowerCase();
  if (typeof Request !== "undefined" && source instanceof Request) {
    return source.headers.get(lower);
  }
  if (!source || typeof source !== "object") return null;
  const rec = source as {
    headers?: Headers | KitHeaderSource | Record<string, unknown>;
    get?(headerName: string): string | null | undefined;
  };
  const headers = rec.headers;
  if (headers && typeof headers === "object") {
    if (typeof (headers as Headers).get === "function") {
      const viaGet = (headers as Headers).get(lower);
      if (viaGet && viaGet.trim()) return viaGet;
    }
    const bag = headers as Record<string, unknown>;
    const raw = bag[lower] ?? bag[name];
    if (Array.isArray(raw)) {
      const joined = raw
        .filter((part) => part != null && String(part).trim())
        .map((part) => String(part).trim())
        .join(", ");
      if (joined) return joined;
    } else if (typeof raw === "string" && raw.trim()) {
      return raw;
    }
  }
  if (typeof rec.get === "function") {
    const direct = rec.get(lower) ?? rec.get(name);
    if (direct && String(direct).trim()) return String(direct);
  }
  return null;
}

function socketAddress(source: ClientIpSource): string {
  if (!source || typeof source !== "object" || source instanceof Request) return "";
  const remote = (source as { socket?: { remoteAddress?: string | null } }).socket
    ?.remoteAddress;
  if (!remote?.trim()) return "";
  return normalizeClientIp(remote);
}

function expressClientIp(source: ClientIpSource): string {
  if (!source || typeof source !== "object" || source instanceof Request) return "";
  const ip = (source as { ip?: string }).ip;
  if (typeof ip !== "string" || !ip.trim()) return "";
  return normalizeClientIp(ip);
}

function forwardedList(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => normalizeClientIp(part))
    .filter((part) => part.length > 0);
}

/**
 * Client address from a trusted proxy chain.
 * `trustedHops` is the count of reverse proxies that append `X-Forwarded-For`
 * (the same number Express `trust proxy` uses). The address is the n-th entry
 * from the right — never the client-controlled leftmost entry when a trusted
 * hop sits to its right. Hop count 0 ignores forwarding headers.
 * `X-Real-IP` is used only when hops ≥ 1 and `X-Forwarded-For` is absent.
 */
export function clientIpFromRequest(
  source: ClientIpSource,
  options?: { trustedHops?: number },
): string {
  const hops =
    options?.trustedHops ?? trustedProxyHopsFromEnv();
  const socketIp = socketAddress(source);
  if (hops <= 0) {
    return socketIp || expressClientIp(source) || "unknown";
  }

  const chain = forwardedList(readHeader(source, "x-forwarded-for"));
  if (chain.length > 0) {
    const index = chain.length - hops;
    if (index >= 0 && index < chain.length) {
      return chain[index] || "unknown";
    }
    return socketIp || "unknown";
  }

  const realIp = normalizeClientIp(readHeader(source, "x-real-ip") ?? "");
  if (realIp) return realIp;
  return socketIp || expressClientIp(source) || "unknown";
}

/**
 * Value of `x-era-client-ip` as presented. This does not decide trust —
 * the orchestrator honours it only after the internal service token matches.
 * A list (comma) is rejected so the header cannot smuggle an XFF chain.
 */
export function presentedForwardedClientIp(source: ClientIpSource): string | null {
  const raw = readHeader(source, ERA_FORWARDED_CLIENT_IP_HEADER);
  if (!raw || raw.includes(",")) return null;
  const normalized = normalizeClientIp(raw);
  return normalized || null;
}
