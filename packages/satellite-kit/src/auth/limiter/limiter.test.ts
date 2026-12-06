import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { resetAuthLimiterDegradedWarningForTests } from "./degraded";
import { createMemoryAuthLimiter } from "./memory-limiter";
import {
  effectiveAuthLimit,
  needsCaptcha,
  SATELLITE_AUTH_LIMITS,
} from "./policy";
import { INCR_EXPIRE_LUA, createRedisAuthLimiter, recordPinFailureAtomic } from "./redis-limiter";
import type { AuthLimiterRedis } from "./types";

type Entry = { value: string; expiresAt: number };
type SetEntry = { members: Set<string>; expiresAt: number };

class FakeRedis implements AuthLimiterRedis {
  readonly keys: string[] = [];
  private readonly kv = new Map<string, Entry>();
  private readonly sets = new Map<string, SetEntry>();
  private now = Date.now();

  async eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown> {
    assert.match(script, /INCR/);
    assert.match(script, /EXPIRE/);
    assert.equal(script, INCR_EXPIRE_LUA);
    const key = String(args[0]);
    const windowSec = Number(args[numKeys]);
    this.keys.push(key);
    const current = this.kv.get(key);
    if (!current || current.expiresAt <= this.now) {
      this.kv.set(key, { value: "1", expiresAt: this.now + windowSec * 1000 });
      return [1, windowSec];
    }
    const count = Number(current.value) + 1;
    current.value = String(count);
    const ttl = Math.max(1, Math.ceil((current.expiresAt - this.now) / 1000));
    return [count, ttl];
  }

  async get(key: string): Promise<string | null> {
    const entry = this.kv.get(key);
    if (!entry || entry.expiresAt <= this.now) return null;
    return entry.value;
  }

  async del(...keys: string[]): Promise<number> {
    let n = 0;
    for (const key of keys) {
      if (this.kv.delete(key)) n += 1;
    }
    return n;
  }

  async ttl(key: string): Promise<number> {
    const entry = this.kv.get(key);
    if (!entry || entry.expiresAt <= this.now) return -2;
    return Math.max(1, Math.ceil((entry.expiresAt - this.now) / 1000));
  }

  async set(key: string, value: string, mode: "EX", seconds: number): Promise<unknown> {
    assert.equal(mode, "EX");
    this.keys.push(key);
    this.kv.set(key, { value, expiresAt: this.now + seconds * 1000 });
    return "OK";
  }

  async sadd(key: string, member: string): Promise<number> {
    this.keys.push(key);
    const existing = this.sets.get(key) ?? { members: new Set<string>(), expiresAt: 0 };
    const added = existing.members.has(member) ? 0 : 1;
    existing.members.add(member);
    this.sets.set(key, existing);
    return added;
  }

  async sismember(key: string, member: string): Promise<number> {
    const existing = this.sets.get(key);
    if (!existing || existing.expiresAt <= this.now) return 0;
    return existing.members.has(member) ? 1 : 0;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const existing = this.sets.get(key);
    if (!existing) return 0;
    existing.expiresAt = this.now + seconds * 1000;
    return 1;
  }
}

describe("auth limiter v2", () => {
  beforeEach(() => {
    resetAuthLimiterDegradedWarningForTests();
    delete process.env.CAPTCHA_ENFORCE;
  });

  it("memory fallback divides limits by 3 and warns once a minute", async () => {
    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (msg?: unknown) => {
      warnings.push(String(msg));
    };
    try {
      const limiter = createMemoryAuthLimiter();
      assert.equal(limiter.degraded, true);
      assert.equal(effectiveAuthLimit(SATELLITE_AUTH_LIMITS.ipOrgLogin, true), 3);
      assert.equal(effectiveAuthLimit(SATELLITE_AUTH_LIMITS.orgLogin, true), 7);
      const first = await limiter.hit("sat:demo:ip", "203.0.113.10", 60);
      const second = await limiter.hit("sat:demo:ip", "203.0.113.10", 60);
      assert.equal(first.count, 1);
      assert.equal(second.count, 2);
      assert.deepEqual(warnings, ["AUTH_LIMITER_DEGRADED"]);
      assert.equal(warnings.some((line) => /open/i.test(line)), false);
      const joined = limiter.storageKeysForTests().join(" ");
      assert.equal(joined.includes("203.0.113.10"), false);
      assert.match(joined, /^authrl:v2:sat:demo:ip:[a-f0-9]{32}$/);
    } finally {
      console.warn = original;
    }
  });

  it("redis limiter increments atomically and never stores the raw subject", async () => {
    const redis = new FakeRedis();
    const limiter = createRedisAuthLimiter(redis);
    assert.equal(limiter.degraded, false);
    const email = "user@example.test";
    const first = await limiter.hit("login:identity", email, 900);
    const second = await limiter.hit("login:identity", email, 900);
    assert.equal(first.count, 1);
    assert.equal(second.count, 2);
    assert.equal(second.ttlSec, first.ttlSec);
    const seen = await limiter.get("login:identity", email);
    assert.equal(seen.count, 2);
    await limiter.del("login:identity", email);
    assert.equal((await limiter.get("login:identity", email)).count, 0);
    await limiter.block("login:identity", email, 30);
    assert.equal(await limiter.isBlocked("login:identity", email), true);
    await limiter.rememberKnownIp(email, "203.0.113.10", 60);
    assert.equal(await limiter.hasKnownIp(email, "203.0.113.10"), true);
    assert.equal(await limiter.hasKnownIp(email, "198.51.100.8"), false);
    const dumped = redis.keys.join(" ");
    assert.equal(dumped.includes(email), false);
    assert.equal(dumped.includes("203.0.113.10"), false);
    assert.match(dumped, /authrl:v2:login:identity:[a-f0-9]{32}/);
    assert.match(dumped, /authrl:v2:known-ip:[a-f0-9]{32}/);
  });

  it("recordPinFailureAtomic uses the same hashed counter", async () => {
    const redis = new FakeRedis();
    const pin = "1234";
    const first = await recordPinFailureAtomic(redis, pin, 300);
    const second = await recordPinFailureAtomic(redis, pin, 300);
    assert.equal(first.count, 1);
    assert.equal(second.count, 2);
    assert.equal(redis.keys.join(" ").includes(pin), false);
  });

  it("needsCaptcha stays off unless CAPTCHA_ENFORCE is adaptive or always", async () => {
    const limiter = createMemoryAuthLimiter();
    assert.equal(await needsCaptcha("org|user", { limiter, scope: "sat:demo:org+login" }), false);
    for (let i = 0; i < SATELLITE_AUTH_LIMITS.captchaFailures; i += 1) {
      await limiter.hit("sat:demo:org+login", "org|user", 900);
    }
    assert.equal(await needsCaptcha("org|user", { limiter, scope: "sat:demo:org+login" }), false);
    process.env.CAPTCHA_ENFORCE = "adaptive";
    assert.equal(await needsCaptcha("org|user", { limiter, scope: "sat:demo:org+login" }), true);
    process.env.CAPTCHA_ENFORCE = "always";
    assert.equal(await needsCaptcha("other", { limiter, scope: "sat:demo:org+login" }), true);
    process.env.CAPTCHA_ENFORCE = "off";
    assert.equal(await needsCaptcha("org|user", { limiter, scope: "sat:demo:org+login" }), false);
  });
});
