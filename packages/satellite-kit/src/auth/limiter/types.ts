export type LimiterCount = { count: number; ttlSec: number };

/**
 * Shared auth counter. `scope` is a class name (`login:ip`, `sat:<key>:org+login`).
 * `subject` is the raw ip or identity and is hashed before it is stored.
 */
export interface AuthLimiter {
  readonly degraded: boolean;
  hit(scope: string, subject: string, windowSec: number): Promise<LimiterCount>;
  get(scope: string, subject: string): Promise<LimiterCount>;
  del(scope: string, subject: string): Promise<void>;
  block(scope: string, subject: string, ttlSec: number): Promise<void>;
  isBlocked(scope: string, subject: string): Promise<boolean>;
}

/** Successful-login addresses for an identity. Members and the set key are hashed. */
export interface KnownIpStore {
  rememberKnownIp(identity: string, ip: string, ttlSec: number): Promise<void>;
  hasKnownIp(identity: string, ip: string): Promise<boolean>;
}

export type AuthLimiterRedis = {
  eval(
    script: string,
    numKeys: number,
    ...args: Array<string | number>
  ): Promise<unknown>;
  get(key: string): Promise<string | null>;
  del(...keys: string[]): Promise<number>;
  ttl(key: string): Promise<number>;
  set(key: string, value: string, mode: "EX", seconds: number): Promise<unknown>;
  sadd(key: string, member: string): Promise<number>;
  sismember(key: string, member: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
};
