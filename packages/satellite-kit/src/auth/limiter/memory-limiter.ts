import { warnAuthLimiterDegraded } from "./degraded";
import { authLimiterStorageKey, authSubjectHash, knownIpSetKey } from "./hash";
import type { AuthLimiter, KnownIpStore, LimiterCount } from "./types";

type Counter = { count: number; expiresAt: number };
type IpSet = { members: Set<string>; expiresAt: number };

/**
 * Single-process fallback. Limits applied by callers are divided by 3.
 * Warns `AUTH_LIMITER_DEGRADED` at most once a minute. Counters stay on.
 */
export class MemoryAuthLimiter implements AuthLimiter, KnownIpStore {
  readonly degraded = true;
  private readonly counters = new Map<string, Counter>();
  private readonly blocks = new Map<string, number>();
  private readonly knownIps = new Map<string, IpSet>();

  hit(scope: string, subject: string, windowSec: number): Promise<LimiterCount> {
    warnAuthLimiterDegraded();
    const key = authLimiterStorageKey(scope, subject);
    const now = Date.now();
    const existing = this.counters.get(key);
    if (!existing || existing.expiresAt <= now) {
      const expiresAt = now + windowSec * 1000;
      this.counters.set(key, { count: 1, expiresAt });
      return Promise.resolve({ count: 1, ttlSec: windowSec });
    }
    existing.count += 1;
    return Promise.resolve({
      count: existing.count,
      ttlSec: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
    });
  }

  get(scope: string, subject: string): Promise<LimiterCount> {
    warnAuthLimiterDegraded();
    const key = authLimiterStorageKey(scope, subject);
    const now = Date.now();
    const existing = this.counters.get(key);
    if (!existing || existing.expiresAt <= now) {
      return Promise.resolve({ count: 0, ttlSec: 0 });
    }
    return Promise.resolve({
      count: existing.count,
      ttlSec: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
    });
  }

  del(scope: string, subject: string): Promise<void> {
    this.counters.delete(authLimiterStorageKey(scope, subject));
    return Promise.resolve();
  }

  block(scope: string, subject: string, ttlSec: number): Promise<void> {
    const key = authLimiterStorageKey(`block:${scope}`, subject);
    this.blocks.set(key, Date.now() + ttlSec * 1000);
    return Promise.resolve();
  }

  isBlocked(scope: string, subject: string): Promise<boolean> {
    const key = authLimiterStorageKey(`block:${scope}`, subject);
    const until = this.blocks.get(key);
    if (until == null) return Promise.resolve(false);
    if (until <= Date.now()) {
      this.blocks.delete(key);
      return Promise.resolve(false);
    }
    return Promise.resolve(true);
  }

  rememberKnownIp(identity: string, ip: string, ttlSec: number): Promise<void> {
    const key = knownIpSetKey(identity);
    const now = Date.now();
    const member = authSubjectHash(ip);
    const existing = this.knownIps.get(key);
    const expiresAt = now + ttlSec * 1000;
    if (!existing || existing.expiresAt <= now) {
      this.knownIps.set(key, { members: new Set([member]), expiresAt });
      return Promise.resolve();
    }
    existing.members.add(member);
    existing.expiresAt = expiresAt;
    return Promise.resolve();
  }

  hasKnownIp(identity: string, ip: string): Promise<boolean> {
    const key = knownIpSetKey(identity);
    const existing = this.knownIps.get(key);
    if (!existing || existing.expiresAt <= Date.now()) return Promise.resolve(false);
    return Promise.resolve(existing.members.has(authSubjectHash(ip)));
  }

  /** Hashed storage keys only — for tests that assert raw subjects never appear. */
  storageKeysForTests(): string[] {
    return [
      ...this.counters.keys(),
      ...this.blocks.keys(),
      ...this.knownIps.keys(),
    ];
  }

  clear(): void {
    this.counters.clear();
    this.blocks.clear();
    this.knownIps.clear();
  }
}

export function createMemoryAuthLimiter(): MemoryAuthLimiter {
  return new MemoryAuthLimiter();
}
