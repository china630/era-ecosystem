import { authLimiterStorageKey, authSubjectHash, knownIpSetKey } from "./hash";
import type { AuthLimiter, AuthLimiterRedis, KnownIpStore, LimiterCount } from "./types";

/** Atomic INCR + EXPIRE. EXPIRE runs only on the first increment of the window. */
export const INCR_EXPIRE_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("TTL", KEYS[1])
if ttl < 0 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

function asCount(raw: unknown, fallbackTtl: number): LimiterCount {
  const pair = Array.isArray(raw) ? raw : [];
  const count = Number(pair[0] ?? 0);
  const ttl = Number(pair[1] ?? fallbackTtl);
  return {
    count: Number.isFinite(count) ? count : 0,
    ttlSec: Number.isFinite(ttl) && ttl > 0 ? ttl : fallbackTtl,
  };
}

export class RedisAuthLimiter implements AuthLimiter, KnownIpStore {
  readonly degraded = false;

  constructor(private readonly redis: AuthLimiterRedis) {}

  async hit(scope: string, subject: string, windowSec: number): Promise<LimiterCount> {
    const key = authLimiterStorageKey(scope, subject);
    const raw = await this.redis.eval(INCR_EXPIRE_LUA, 1, key, String(windowSec));
    return asCount(raw, windowSec);
  }

  async get(scope: string, subject: string): Promise<LimiterCount> {
    const key = authLimiterStorageKey(scope, subject);
    const [countRaw, ttl] = await Promise.all([this.redis.get(key), this.redis.ttl(key)]);
    const count = countRaw ? Number(countRaw) : 0;
    return {
      count: Number.isFinite(count) ? count : 0,
      ttlSec: ttl > 0 ? ttl : 0,
    };
  }

  async del(scope: string, subject: string): Promise<void> {
    await this.redis.del(authLimiterStorageKey(scope, subject));
  }

  async block(scope: string, subject: string, ttlSec: number): Promise<void> {
    const key = authLimiterStorageKey(`block:${scope}`, subject);
    await this.redis.set(key, "1", "EX", ttlSec);
  }

  async isBlocked(scope: string, subject: string): Promise<boolean> {
    const key = authLimiterStorageKey(`block:${scope}`, subject);
    const value = await this.redis.get(key);
    return value != null;
  }

  async rememberKnownIp(identity: string, ip: string, ttlSec: number): Promise<void> {
    const key = knownIpSetKey(identity);
    await this.redis.sadd(key, authSubjectHash(ip));
    await this.redis.expire(key, ttlSec);
  }

  async hasKnownIp(identity: string, ip: string): Promise<boolean> {
    const key = knownIpSetKey(identity);
    const member = await this.redis.sismember(key, authSubjectHash(ip));
    return member === 1;
  }
}

export function createRedisAuthLimiter(redis: AuthLimiterRedis): RedisAuthLimiter {
  return new RedisAuthLimiter(redis);
}

/** Atomic PIN failure counter (F&B wires this in a later change). Subject is hashed. */
export async function recordPinFailureAtomic(
  redis: Pick<AuthLimiterRedis, "eval">,
  subject: string,
  windowSec: number,
): Promise<LimiterCount> {
  const key = authLimiterStorageKey("pin", subject);
  const raw = await redis.eval(INCR_EXPIRE_LUA, 1, key, String(windowSec));
  return asCount(raw, windowSec);
}
