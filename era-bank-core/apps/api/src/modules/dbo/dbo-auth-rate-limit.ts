import { Injectable, Logger } from "@nestjs/common";
import { connect as connectNet, type Socket } from "net";
import { createHash } from "crypto";
import { DBO_OTP_REQUESTS_PER_HOUR, DBO_OTP_RESEND_COOLDOWN_SEC } from "./dbo-otp-policy";

export type DboAuthLimitAction = "otp-req" | "otp-ver" | "asan-start" | "asan-done";

type LimitRule = { limit: number; windowSec: number };

/**
 * IP + identifier-hash budgets for dbo/auth.
 * `01-design.md` §2.2 is not in this repo; these are the numbers from the
 * SEC-AUTH-01/02 brief (5 requests/hour and 60s resend per identifier) plus
 * coarser IP budgets so one host cannot spray many identifiers.
 * Keys are `authrl:v2:dbo:api|bff:*` so the BFF and the API do not double-count.
 */
export const DBO_AUTH_LIMITS: Record<
  DboAuthLimitAction,
  { ip: LimitRule; id: LimitRule; cool?: LimitRule }
> = {
  "otp-req": {
    ip: { limit: 30, windowSec: 3600 },
    id: { limit: DBO_OTP_REQUESTS_PER_HOUR, windowSec: 3600 },
    cool: { limit: 1, windowSec: DBO_OTP_RESEND_COOLDOWN_SEC },
  },
  "otp-ver": {
    ip: { limit: 60, windowSec: 3600 },
    id: { limit: 20, windowSec: 3600 },
  },
  "asan-start": {
    ip: { limit: 20, windowSec: 3600 },
    id: { limit: 10, windowSec: 3600 },
  },
  "asan-done": {
    ip: { limit: 30, windowSec: 3600 },
    id: { limit: 10, windowSec: 3600 },
  },
};

export type LimitDecision = { ok: true } | { ok: false; retryAfterSec: number };

type MemoryBucket = { count: number; expiresAt: number };

/**
 * Client address for rate-limit keys.
 * Default (trusted hops = 0) is the socket peer. X-Forwarded-For is ignored,
 * including its leftmost value, which the caller can spoof.
 * When BANK_TRUSTED_PROXY_HOPS=N, the Nth address from the right is used.
 */
export function clientIpFromForwarded(input: {
  socketAddress?: string | null;
  forwardedFor?: string | null;
  trustedHops?: number;
}): string {
  const socketIp = normalizeIp(input.socketAddress || "") || "unknown";
  const hops = input.trustedHops ?? 0;
  if (!Number.isInteger(hops) || hops <= 0) return socketIp;
  const parts = (input.forwardedFor ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const index = parts.length - hops;
  if (index >= 0 && parts[index]) return normalizeIp(parts[index]) || socketIp;
  return socketIp;
}

export function trustedProxyHops(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.BANK_TRUSTED_PROXY_HOPS ?? "0");
  if (!Number.isInteger(raw) || raw < 0) return 0;
  return raw;
}

export function dboClientIp(req: {
  socket?: { remoteAddress?: string | null };
  headers?: Record<string, string | string[] | undefined>;
}): string {
  const header = req.headers?.["x-forwarded-for"];
  const forwarded = Array.isArray(header) ? header.join(",") : header;
  return clientIpFromForwarded({
    socketAddress: req.socket?.remoteAddress,
    forwardedFor: forwarded,
    trustedHops: trustedProxyHops(),
  });
}

function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("::ffff:")) return trimmed.slice("::ffff:".length);
  return trimmed;
}

export function identifierLimitHash(identifier: string): string {
  return createHash("sha256").update(identifier.trim().toUpperCase()).digest("hex").slice(0, 32);
}

type IncrResult = { count: number; ttlSec: number };

@Injectable()
export class DboAuthRateLimiter {
  private readonly log = new Logger(DboAuthRateLimiter.name);
  private readonly memory = new Map<string, MemoryBucket>();
  private redisUrl: string | null;
  private redisBroken = false;
  private warned = false;

  constructor() {
    const url = process.env.REDIS_URL?.trim() || "";
    const test = (process.env.NODE_ENV ?? "").toLowerCase() === "test";
    const allowRedisInTest = process.env.DBO_AUTH_RATE_LIMIT_REDIS === "1";
    this.redisUrl = !url || (test && !allowRedisInTest) ? null : url;
  }

  usingRedis(): boolean {
    return Boolean(this.redisUrl) && !this.redisBroken;
  }

  resetMemoryForTests(): void {
    this.memory.clear();
  }

  async consume(input: {
    layer: "api" | "bff";
    action: DboAuthLimitAction;
    ip: string;
    identifierHash: string;
  }): Promise<LimitDecision> {
    const rules = DBO_AUTH_LIMITS[input.action];
    const keys: Array<{ key: string; rule: LimitRule }> = [
      { key: this.key(input.layer, input.action, "ip", input.ip || "unknown"), rule: rules.ip },
      { key: this.key(input.layer, input.action, "id", input.identifierHash), rule: rules.id },
    ];
    if (rules.cool) {
      keys.push({
        key: this.key(input.layer, input.action, "cool", input.identifierHash),
        rule: rules.cool,
      });
    }
    let blocked = false;
    let retryAfterSec = 0;
    for (const item of keys) {
      const { count, ttlSec } = await this.incr(item.key, item.rule.windowSec);
      if (count > item.rule.limit) {
        blocked = true;
        retryAfterSec = Math.max(retryAfterSec, ttlSec);
      }
    }
    return blocked ? { ok: false, retryAfterSec: Math.max(1, retryAfterSec) } : { ok: true };
  }

  private key(layer: string, action: string, scope: string, id: string): string {
    return `authrl:v2:dbo:${layer}:${action}:${scope}:${id}`;
  }

  private async incr(key: string, windowSec: number): Promise<IncrResult> {
    if (this.redisUrl && !this.redisBroken) {
      const fromRedis = await redisIncrWithTtl(this.redisUrl, key, windowSec);
      if (fromRedis) {
        return fromRedis;
      }
      this.redisBroken = true;
      if (!this.warned) {
        this.warned = true;
        this.log.warn("DBO auth rate limit using in-memory fallback");
      }
    }
    return this.memoryIncr(key, windowSec);
  }

  private memoryIncr(key: string, windowSec: number): IncrResult {
    const now = Date.now();
    const existing = this.memory.get(key);
    if (!existing || existing.expiresAt <= now) {
      this.memory.set(key, { count: 1, expiresAt: now + windowSec * 1000 });
      return { count: 1, ttlSec: windowSec };
    }
    existing.count += 1;
    return {
      count: existing.count,
      ttlSec: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
    };
  }
}

function encodeResp(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    out += `$${Buffer.byteLength(arg)}\r\n${arg}\r\n`;
  }
  return out;
}

/**
 * INCR key, then EXPIRE on the first hit. Any failure returns null so the
 * caller can fall back to memory. The URL is never logged.
 */
export async function redisIncrWithTtl(
  redisUrl: string,
  key: string,
  windowSec: number,
): Promise<IncrResult | null> {
  let parsed: URL;
  try {
    parsed = new URL(redisUrl);
  } catch {
    return null;
  }
  const incr = await redisCommand(parsed, ["INCR", key]);
  if (incr == null || !incr.startsWith(":")) return null;
  const count = Number(incr.slice(1).trim());
  if (!Number.isFinite(count)) return null;
  if (count === 1) {
    const expire = await redisCommand(parsed, ["EXPIRE", key, String(windowSec)]);
    if (expire == null) return null;
  }
  const ttl = await redisCommand(parsed, ["TTL", key]);
  const ttlSec = ttl?.startsWith(":") ? Number(ttl.slice(1).trim()) : windowSec;
  return { count, ttlSec: Number.isFinite(ttlSec) && ttlSec > 0 ? ttlSec : windowSec };
}

function redisCommand(parsed: URL, args: string[]): Promise<string | null> {
  const port = Number(parsed.port || 6379);
  const host = parsed.hostname;
  const setup: string[] = [];
  if (parsed.password) {
    const password = decodeURIComponent(parsed.password);
    const user = parsed.username ? decodeURIComponent(parsed.username) : "";
    setup.push(user ? encodeResp(["AUTH", user, password]) : encodeResp(["AUTH", password]));
  }
  const db = parsed.pathname.replace(/^\//, "");
  if (db && db !== "0") setup.push(encodeResp(["SELECT", db]));
  setup.push(encodeResp(args));
  const payload = setup.join("");
  const expectedReplies = setup.length;

  return new Promise((resolve) => {
    let socket: Socket | undefined;
    let buf = "";
    let settled = false;
    let timer: ReturnType<typeof setTimeout>;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket?.destroy();
      resolve(value);
    };
    timer = setTimeout(() => finish(null), 200);
    try {
      socket = connectNet({ host, port });
    } catch {
      finish(null);
      return;
    }
    socket.on("error", () => finish(null));
    socket.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      if (!buf.endsWith("\r\n")) return;
      const replies = buf
        .split("\r\n")
        .filter((line) => line.startsWith("+") || line.startsWith(":") || line.startsWith("-"));
      if (replies.length < expectedReplies) return;
      if (replies.some((line) => line.startsWith("-"))) {
        finish(null);
        return;
      }
      finish(replies[replies.length - 1] ?? null);
    });
    socket.on("connect", () => {
      socket?.write(payload);
    });
  });
}
