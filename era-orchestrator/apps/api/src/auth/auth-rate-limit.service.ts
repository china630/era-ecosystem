import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash } from "node:crypto";
import Redis from "ioredis";
import {
  clientIpFromRequest as readTrustedClientIp,
  presentedForwardedClientIp,
  trustedProxyHopsFromEnv,
} from "@era/satellite-kit/auth/client-ip";
import {
  KNOWN_IP_TTL_SEC,
  MemoryAuthLimiter,
  createMemoryAuthLimiter,
  createRedisAuthLimiter,
  effectiveAuthLimit,
  type AuthLimiter,
  type AuthLimiterRedis,
  type KnownIpStore,
} from "@era/satellite-kit/auth/limiter";
import { extractServiceToken } from "../common/utils/internal-service-token.util";
import { PrismaService } from "../prisma/prisma.service";
import {
  AUTH_RATE_LIMIT,
  AUTH_RATE_LIMIT_WINDOW_SEC,
  type AuthRateLimitKind,
} from "./auth-rate-limit.constants";

export type AuthRateLimitIdentity = {
  kind: AuthRateLimitKind;
  email?: string | null;
  /** Refresh token or set-password token when email is absent. */
  tokenOrEmail?: string | null;
  ip: string;
};

type LimitBucket = {
  scope: string;
  subject: string;
  limit: number;
  kind: "ip" | "pair" | "identity";
};

/**
 * Failed-attempt counters for public login / refresh / set-password.
 * Redis when available; in-memory fallback divides thresholds and stays closed.
 */
@Injectable()
export class AuthRateLimitService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthRateLimitService.name);
  private readonly redis: Redis;
  private readonly redisLimiter: AuthLimiter & KnownIpStore;
  private readonly memoryLimiter: MemoryAuthLimiter;
  private redisReady = false;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const url = config.get<string>("REDIS_URL", "redis://127.0.0.1:6379");
    this.redis = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    this.redisLimiter = createRedisAuthLimiter(this.redis as unknown as AuthLimiterRedis);
    this.memoryLimiter = createMemoryAuthLimiter();
    this.redis.on("error", () => {
      this.redisReady = false;
      this.logger.warn("AUTH_LIMITER_DEGRADED");
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.redis.connect();
      this.redisReady = true;
      this.logger.log("Redis connected for auth rate limits");
    } catch {
      this.redisReady = false;
      this.logger.warn("AUTH_LIMITER_DEGRADED");
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }

  /** Entity id for AUTH_LOGIN_THROTTLED — never the raw email. */
  static emailEntityId(email: string): string {
    return createHash("sha256")
      .update(email.trim().toLowerCase())
      .digest("hex")
      .slice(0, 16);
  }

  static normalizeEmail(raw: unknown): string {
    return String(raw ?? "")
      .trim()
      .toLowerCase();
  }

  /**
   * Trusted client address. `x-era-client-ip` is used only when it is a single
   * address and the caller presents the configured internal service token.
   * Otherwise the header is ignored and the hop count matches Express `trust proxy`.
   */
  static clientIpFromRequest(req: {
    ip?: string;
    headers?: Record<string, string | string[] | undefined>;
    socket?: { remoteAddress?: string };
  }): string {
    const presented = presentedForwardedClientIp(req);
    const expected = AuthRateLimitService.configuredServiceToken();
    if (presented && expected) {
      const headers = req.headers ?? {};
      const authorization = headerValue(headers, "authorization");
      const serviceToken = headerValue(headers, "x-service-token");
      const presentedToken = extractServiceToken(authorization, serviceToken);
      if (presentedToken && presentedToken === expected) return presented;
    }
    return readTrustedClientIp(req, { trustedHops: trustedProxyHopsFromEnv() });
  }

  /** Increment failed-attempt counters after 401 from the handler. */
  async recordFailure(identity: AuthRateLimitIdentity): Promise<void> {
    const known = await this.isKnownLoginIp(identity);
    let blocked: LimitBucket | null = null;
    for (const bucket of this.buckets(identity)) {
      const { count } = await this.hit(bucket);
      const limit = this.threshold(bucket.limit);
      if (bucket.kind === "identity" && known) continue;
      if (count > limit) blocked = bucket;
    }
    if (blocked) await this.writeThrottledAudit(identity, blocked);
  }

  /**
   * Successful login/set-password clears the pair counter (set-password clears
   * its identity counter). A successful email login also records the address
   * so a later global identity lock does not deny that address.
   */
  async clearPairOnSuccess(identity: AuthRateLimitIdentity): Promise<void> {
    const bucket =
      identity.kind === "set-password"
        ? this.buckets(identity).find((item) => item.kind === "identity")
        : this.buckets(identity).find((item) => item.kind === "pair");
    if (bucket) await this.forget(bucket);
    if (identity.kind === "set-password") return;
    const email = AuthRateLimitService.normalizeEmail(identity.email);
    const emailHash = this.emailHash(identity);
    if (!email || !emailHash) return;
    await this.remember(emailHash, identity.ip || "unknown");
  }

  /** Test helper: wipe in-memory store (and best-effort Redis keys for a prefix). */
  async resetForTests(): Promise<void> {
    this.memoryLimiter.clear();
  }

  /** Expose backend mode for tests. */
  usingRedis(): boolean {
    return this.redisReady;
  }

  /** Force memory path (tests). */
  forceMemoryFallbackForTests(): void {
    this.redisReady = false;
  }

  private tooManyRequests(_retryAfterSec: number): HttpException {
    return new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: "Too many attempts. Try again later.",
        error: "Too Many Requests",
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** Attach Retry-After on the response object when available. */
  attachRetryAfter(
    res: { setHeader?(name: string, value: string | number): void } | undefined,
    retryAfterSec: number,
  ): void {
    res?.setHeader?.("Retry-After", String(Math.max(1, Math.ceil(retryAfterSec))));
  }

  async assertAllowedWithHeaders(
    identity: AuthRateLimitIdentity,
    res?: { setHeader?(name: string, value: string | number): void },
  ): Promise<void> {
    const known = await this.isKnownLoginIp(identity);
    let worstRetryAfter = 0;
    let blocked: LimitBucket | null = null;
    for (const bucket of this.buckets(identity)) {
      if (bucket.kind === "identity" && known) continue;
      const { count, ttlSec } = await this.peek(bucket);
      if (count >= this.threshold(bucket.limit)) {
        blocked = bucket;
        worstRetryAfter = Math.max(worstRetryAfter, Math.max(1, ttlSec));
      }
    }
    if (blocked) {
      this.attachRetryAfter(res, worstRetryAfter);
      await this.writeThrottledAudit(identity, blocked);
      throw this.tooManyRequests(worstRetryAfter);
    }
  }

  private buckets(identity: AuthRateLimitIdentity): LimitBucket[] {
    const ip = identity.ip || "unknown";
    if (identity.kind === "set-password") {
      const id = this.identityHash(identity);
      const out: LimitBucket[] = [
        {
          scope: "set-password:ip",
          subject: ip,
          limit: AUTH_RATE_LIMIT.setPassword.ip,
          kind: "ip",
        },
      ];
      if (id) {
        out.push({
          scope: "set-password:identity",
          subject: id,
          limit: AUTH_RATE_LIMIT.setPassword.tokenOrEmail,
          kind: "identity",
        });
      }
      return out;
    }
    const emailHash = this.emailHash(identity);
    const out: LimitBucket[] = [
      {
        scope: "login:ip",
        subject: ip,
        limit: AUTH_RATE_LIMIT.login.ip,
        kind: "ip",
      },
    ];
    if (emailHash) {
      out.push({
        scope: "login:identity",
        subject: emailHash,
        limit: AUTH_RATE_LIMIT.login.email,
        kind: "identity",
      });
      out.push({
        scope: "login:ip+identity",
        subject: `${emailHash}|${ip}`,
        limit: AUTH_RATE_LIMIT.login.emailIp,
        kind: "pair",
      });
    }
    return out;
  }

  private threshold(limit: number): number {
    return effectiveAuthLimit(limit, !this.redisReady);
  }

  private async isKnownLoginIp(identity: AuthRateLimitIdentity): Promise<boolean> {
    if (identity.kind !== "login" && identity.kind !== "refresh") return false;
    const email = AuthRateLimitService.normalizeEmail(identity.email);
    const emailHash = this.emailHash(identity);
    if (!email || !emailHash) return false;
    return this.withLimiter((limiter) =>
      limiter.hasKnownIp(emailHash, identity.ip || "unknown"),
    );
  }

  private async remember(emailHash: string, ip: string): Promise<void> {
    await this.withLimiter((limiter) =>
      limiter.rememberKnownIp(emailHash, ip, KNOWN_IP_TTL_SEC),
    );
  }

  private emailHash(identity: AuthRateLimitIdentity): string | null {
    const email = AuthRateLimitService.normalizeEmail(identity.email);
    if (email) return AuthRateLimitService.emailEntityId(email);
    const token = String(identity.tokenOrEmail ?? "").trim();
    if (!token) return null;
    return createHash("sha256").update(token).digest("hex").slice(0, 16);
  }

  private identityHash(identity: AuthRateLimitIdentity): string | null {
    const email = AuthRateLimitService.normalizeEmail(identity.email);
    if (email) return AuthRateLimitService.emailEntityId(email);
    const token = String(identity.tokenOrEmail ?? "").trim();
    if (!token) return null;
    return createHash("sha256").update(token).digest("hex").slice(0, 16);
  }

  private async writeThrottledAudit(
    identity: AuthRateLimitIdentity,
    blocked: LimitBucket,
  ): Promise<void> {
    const gate = await this.hit({
      scope: `audit:${blocked.scope}`,
      subject: blocked.subject,
      limit: 1,
      kind: "ip",
    });
    if (gate.count > 1) return;

    const email = AuthRateLimitService.normalizeEmail(identity.email);
    const entityId = email
      ? AuthRateLimitService.emailEntityId(email)
      : createHash("sha256")
          .update(String(identity.tokenOrEmail ?? identity.ip))
          .digest("hex")
          .slice(0, 16);

    try {
      await this.prisma.auditLog.create({
        data: {
          organizationId: null,
          userId: null,
          entityType: "Auth",
          entityId,
          action: "AUTH_LOGIN_THROTTLED",
          clientIp: identity.ip || null,
          newValues: {
            kind: identity.kind,
          },
        },
      });
    } catch {
      this.logger.warn("AUTH_LOGIN_THROTTLED audit failed");
    }
  }

  private async peek(bucket: LimitBucket): Promise<{ count: number; ttlSec: number }> {
    const hit = await this.withLimiter((limiter) => limiter.get(bucket.scope, bucket.subject));
    return {
      count: hit.count,
      ttlSec: hit.ttlSec > 0 ? hit.ttlSec : AUTH_RATE_LIMIT_WINDOW_SEC,
    };
  }

  private hit(bucket: LimitBucket): Promise<{ count: number; ttlSec: number }> {
    return this.withLimiter((limiter) =>
      limiter.hit(bucket.scope, bucket.subject, AUTH_RATE_LIMIT_WINDOW_SEC),
    );
  }

  private forget(bucket: LimitBucket): Promise<void> {
    return this.withLimiter((limiter) => limiter.del(bucket.scope, bucket.subject));
  }

  private async withLimiter<T>(
    op: (limiter: AuthLimiter & KnownIpStore) => Promise<T>,
  ): Promise<T> {
    if (this.redisReady) {
      try {
        return await op(this.redisLimiter);
      } catch {
        this.redisReady = false;
        this.logger.warn("AUTH_LIMITER_DEGRADED");
      }
    }
    return op(this.memoryLimiter);
  }

  /** Same resolution as assertInternalServiceToken, without its non-prod fail-open. */
  private static configuredServiceToken(): string | undefined {
    const named = process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN?.trim();
    if (named) return named;
    const controlPlane = process.env.CONTROL_PLANE_SERVICE_TOKEN?.trim();
    if (controlPlane) return controlPlane;
    if (process.env.NODE_ENV !== "production") {
      const satellite = process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim();
      if (satellite) return satellite;
    }
    return undefined;
  }
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0];
  return raw == null ? undefined : String(raw);
}
