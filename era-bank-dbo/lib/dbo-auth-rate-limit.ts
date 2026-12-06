import { connect as connectNet, type Socket } from "net";
import { createHash } from "crypto";

/**
 * BFF half of the dbo OTP throttle. Same budgets and `authrl:v2:dbo:bff:*`
 * key scheme as era-bank-core `dbo-auth-rate-limit.ts` (layer `bff`, so a
 * request is counted once here and once on the API).
 * The leftmost X-Forwarded-For hop is never the key. Default is the socket
 * address. BANK_TRUSTED_PROXY_HOPS=N selects the Nth address from the right.
 */

const OTP_REQUESTS_PER_HOUR = 5;
const RESEND_COOLDOWN_SEC = 60;

type LimitRule = { limit: number; windowSec: number };

const LIMITS: Record<"otp-req" | "otp-ver", { ip: LimitRule; id: LimitRule; cool?: LimitRule }> = {
  "otp-req": {
    ip: { limit: 30, windowSec: 3600 },
    id: { limit: OTP_REQUESTS_PER_HOUR, windowSec: 3600 },
    cool: { limit: 1, windowSec: RESEND_COOLDOWN_SEC },
  },
  "otp-ver": {
    ip: { limit: 60, windowSec: 3600 },
    id: { limit: 20, windowSec: 3600 },
  },
};

type MemoryBucket = { count: number; expiresAt: number };
const memory = new Map<string, MemoryBucket>();
let redisBroken = false;

export function resetDboBffRateLimitForTests(): void {
  memory.clear();
  redisBroken = false;
}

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

function normalizeIp(ip: string): string {
  const trimmed = ip.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("::ffff:")) return trimmed.slice("::ffff:".length);
  return trimmed;
}

function identifierHash(identifier: string): string {
  return createHash("sha256").update(identifier.trim().toUpperCase()).digest("hex").slice(0, 32);
}

export const DBO_BFF_RATE_LIMIT_BODY = {
  statusCode: 429,
  message: "Too many attempts. Try again later.",
  error: "Too Many Requests",
} as const;

export async function dboBffOtpLimit(input: {
  action: "otp-req" | "otp-ver";
  identifier: string;
  ip: string;
}): Promise<{ status: 429; body: typeof DBO_BFF_RATE_LIMIT_BODY } | null> {
  const rules = LIMITS[input.action];
  const id = identifierHash(input.identifier);
  const checks: Array<{ key: string; rule: LimitRule }> = [
    { key: `authrl:v2:dbo:bff:${input.action}:ip:${input.ip || "unknown"}`, rule: rules.ip },
    { key: `authrl:v2:dbo:bff:${input.action}:id:${id}`, rule: rules.id },
  ];
  if (rules.cool) {
    checks.push({ key: `authrl:v2:dbo:bff:${input.action}:cool:${id}`, rule: rules.cool });
  }
  let blocked = false;
  for (const check of checks) {
    const count = await incr(check.key, check.rule.windowSec);
    if (count > check.rule.limit) blocked = true;
  }
  return blocked ? { status: 429, body: DBO_BFF_RATE_LIMIT_BODY } : null;
}

async function incr(key: string, windowSec: number): Promise<number> {
  const url = process.env.REDIS_URL?.trim() || "";
  const test = (process.env.NODE_ENV ?? "").toLowerCase() === "test";
  if (url && !redisBroken && !(test && process.env.DBO_AUTH_RATE_LIMIT_REDIS !== "1")) {
    const count = await redisIncr(url, key, windowSec);
    if (count != null) return count;
    redisBroken = true;
  }
  const now = Date.now();
  const existing = memory.get(key);
  if (!existing || existing.expiresAt <= now) {
    memory.set(key, { count: 1, expiresAt: now + windowSec * 1000 });
    return 1;
  }
  existing.count += 1;
  return existing.count;
}

function encodeResp(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) out += `$${Buffer.byteLength(arg)}\r\n${arg}\r\n`;
  return out;
}

async function redisIncr(redisUrl: string, key: string, windowSec: number): Promise<number | null> {
  let parsed: URL;
  try {
    parsed = new URL(redisUrl);
  } catch {
    return null;
  }
  const reply = await redisCommand(parsed, ["INCR", key]);
  if (!reply?.startsWith(":")) return null;
  const count = Number(reply.slice(1).trim());
  if (!Number.isFinite(count)) return null;
  if (count === 1) {
    const expire = await redisCommand(parsed, ["EXPIRE", key, String(windowSec)]);
    if (expire == null) return null;
  }
  return count;
}

function redisCommand(parsed: URL, args: string[]): Promise<string | null> {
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
      socket = connectNet({ host: parsed.hostname, port: Number(parsed.port || 6379) });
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
