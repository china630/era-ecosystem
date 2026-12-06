import { createRequire } from "node:module";
import { warnAuthLimiterDegraded } from "./degraded";
import { createMemoryAuthLimiter, type MemoryAuthLimiter } from "./memory-limiter";
import { createRedisAuthLimiter } from "./redis-limiter";
import type { AuthLimiter, AuthLimiterRedis, KnownIpStore } from "./types";

const nodeRequire = createRequire(__filename);

let override: (AuthLimiter & KnownIpStore) | null = null;
let singleton: (AuthLimiter & KnownIpStore) | null = null;

function loadIoRedis():
  | (new (url: string, opts: Record<string, unknown>) => AuthLimiterRedis)
  | null {
  try {
    const loaded = nodeRequire("ioredis") as
      | (new (url: string, opts: Record<string, unknown>) => AuthLimiterRedis)
      | { default?: new (url: string, opts: Record<string, unknown>) => AuthLimiterRedis };
    if (typeof loaded === "function") return loaded;
    return loaded.default ?? null;
  } catch {
    return null;
  }
}

function tryRedisLimiter(): (AuthLimiter & KnownIpStore) | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  const RedisCtor = loadIoRedis();
  if (!RedisCtor) return null;
  try {
    const client = new RedisCtor(url, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    const withError = client as AuthLimiterRedis & {
      on?(event: string, listener: () => void): void;
    };
    withError.on?.("error", () => {
      warnAuthLimiterDegraded();
    });
    return createRedisAuthLimiter(client);
  } catch {
    return null;
  }
}

/**
 * If Redis commands fail, keep enforcing on the memory fallback.
 * `degraded` flips so callers apply the divided thresholds on the next check.
 */
export function createResilientAuthLimiter(
  primary: AuthLimiter & KnownIpStore,
): AuthLimiter & KnownIpStore {
  const memory = createMemoryAuthLimiter();
  let failed = false;
  const active = (): AuthLimiter & KnownIpStore => (failed ? memory : primary);
  async function run<T>(op: (limiter: AuthLimiter & KnownIpStore) => Promise<T>): Promise<T> {
    try {
      return await op(active());
    } catch {
      if (!failed) {
        failed = true;
        warnAuthLimiterDegraded();
      }
      return op(memory);
    }
  }
  return {
    get degraded() {
      return failed || active().degraded;
    },
    hit: (scope, subject, windowSec) => run((limiter) => limiter.hit(scope, subject, windowSec)),
    get: (scope, subject) => run((limiter) => limiter.get(scope, subject)),
    del: (scope, subject) => run((limiter) => limiter.del(scope, subject)),
    block: (scope, subject, ttlSec) => run((limiter) => limiter.block(scope, subject, ttlSec)),
    isBlocked: (scope, subject) => run((limiter) => limiter.isBlocked(scope, subject)),
    rememberKnownIp: (identity, ip, ttlSec) =>
      run((limiter) => limiter.rememberKnownIp(identity, ip, ttlSec)),
    hasKnownIp: (identity, ip) => run((limiter) => limiter.hasKnownIp(identity, ip)),
  };
}

export function getProcessAuthLimiter(): AuthLimiter & KnownIpStore {
  if (override) return override;
  if (!singleton) {
    const redis = tryRedisLimiter();
    singleton = redis ? createResilientAuthLimiter(redis) : createMemoryAuthLimiter();
  }
  return singleton;
}

export function setProcessAuthLimiterForTests(
  limiter: (AuthLimiter & KnownIpStore) | null,
): void {
  override = limiter;
}

export function resetProcessAuthLimiterForTests(): MemoryAuthLimiter {
  const memory = createMemoryAuthLimiter();
  override = memory;
  return memory;
}
