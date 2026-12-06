import { randomBytes } from "node:crypto";
import { HttpException, HttpStatus, UnauthorizedException } from "@nestjs/common";
import { of, throwError, lastValueFrom } from "rxjs";
import { effectiveAuthLimit } from "@era/satellite-kit/auth/limiter";
import {
  AUTH_RATE_LIMIT,
  AUTH_RATE_LIMIT_KIND_KEY,
} from "./auth-rate-limit.constants";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthRateLimitInterceptor } from "./auth-rate-limit.interceptor";
import { AuthRateLimitService } from "./auth-rate-limit.service";
import { AuthService } from "./auth.service";

function mockPrisma() {
  return {
    auditLog: {
      create: jest.fn().mockResolvedValue({ id: "audit-1" }),
    },
  };
}

function mockConfig() {
  return {
    get: (key: string, fallback?: string) =>
      key === "REDIS_URL" ? "redis://127.0.0.1:6379" : fallback,
  };
}

async function makeService(prisma = mockPrisma()) {
  const svc = new AuthRateLimitService(mockConfig() as never, prisma as never);
  // Avoid real Redis in unit tests — memory fallback path.
  svc.forceMemoryFallbackForTests();
  await svc.resetForTests();
  return { svc, prisma };
}

describe("AuthRateLimitService", () => {
  it("blocks login after email+IP failures reach limit and sets Retry-After", async () => {
    const { svc } = await makeService();
    const headers: Record<string, string | number> = {};
    const res = {
      setHeader: (k: string, v: string | number) => {
        headers[k] = v;
      },
    };
    const identity = {
      kind: "login" as const,
      email: "user@example.com",
      ip: "203.0.113.10",
    };

    for (let i = 0; i < AUTH_RATE_LIMIT.login.emailIp; i++) {
      await svc.recordFailure(identity);
    }

    await expect(
      svc.assertAllowedWithHeaders(identity, res),
    ).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
    expect(headers["Retry-After"]).toBeDefined();
    expect(Number(headers["Retry-After"])).toBeGreaterThan(0);
  });

  it("clears email+IP pair on success but keeps bare IP counter", async () => {
    const { svc } = await makeService();
    const identity = {
      kind: "login" as const,
      email: "reset@example.com",
      ip: "198.51.100.20",
    };

    const pairLimit = effectiveAuthLimit(AUTH_RATE_LIMIT.login.emailIp, true);
    for (let i = 0; i < pairLimit; i++) {
      await svc.recordFailure(identity);
    }
    await svc.clearPairOnSuccess(identity);

    // Pair cleared → allowed again for this email+IP.
    // Memory fallback divides thresholds; stay under the email bucket.
    await expect(
      svc.assertAllowedWithHeaders(identity),
    ).resolves.toBeUndefined();

    // IP counter still has the pair failures; burn the remaining IP budget.
    const remainingIp =
      effectiveAuthLimit(AUTH_RATE_LIMIT.login.ip, true) - pairLimit;
    for (let i = 0; i < remainingIp; i++) {
      await svc.recordFailure({
        kind: "login",
        email: `other${i}@example.com`,
        ip: identity.ip,
      });
    }
    await expect(
      svc.assertAllowedWithHeaders({
        kind: "login",
        email: "fresh@example.com",
        ip: identity.ip,
      }),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it("applies set-password limits (10/IP, 5/email)", async () => {
    const { svc } = await makeService();
    const identity = {
      kind: "set-password" as const,
      email: "portal@example.com",
      ip: "192.0.2.50",
    };
    for (let i = 0; i < AUTH_RATE_LIMIT.setPassword.tokenOrEmail; i++) {
      await svc.recordFailure(identity);
    }
    await expect(
      svc.assertAllowedWithHeaders(identity),
    ).rejects.toBeInstanceOf(HttpException);
  });

  it("uses in-memory fallback when Redis is unavailable", async () => {
    const { svc } = await makeService();
    expect(svc.usingRedis()).toBe(false);
    const identity = {
      kind: "login" as const,
      email: "fallback@example.com",
      ip: "127.0.0.1",
    };
    await svc.recordFailure(identity);
    await svc.recordFailure(identity);
    // Still under limit
    await expect(
      svc.assertAllowedWithHeaders(identity),
    ).resolves.toBeUndefined();
  });

  it("writes AUTH_LOGIN_THROTTLED with sha256(email).slice(0,16) and no password", async () => {
    const { svc, prisma } = await makeService();
    const email = "throttle-audit@example.com";
    const identity = {
      kind: "login" as const,
      email,
      ip: "203.0.113.99",
    };
    const secretPassword = "should-never-appear-in-audit";

    for (let i = 0; i < AUTH_RATE_LIMIT.login.emailIp; i++) {
      await svc.recordFailure(identity);
    }
    await expect(
      svc.assertAllowedWithHeaders(identity),
    ).rejects.toBeInstanceOf(HttpException);

    expect(prisma.auditLog.create).toHaveBeenCalled();
    const data = prisma.auditLog.create.mock.calls[0][0].data;
    expect(data.action).toBe("AUTH_LOGIN_THROTTLED");
    expect(data.entityId).toBe(AuthRateLimitService.emailEntityId(email));
    expect(data.entityId).toHaveLength(16);
    const serialized = JSON.stringify(data);
    expect(serialized).not.toContain(email);
    expect(serialized).not.toContain(secretPassword);
    expect(serialized.toLowerCase()).not.toContain("password");
  });

  it("clientIpFromRequest uses the trusted hop, not the leftmost X-Forwarded-For", () => {
    const prev = process.env.TRUST_PROXY_HOPS;
    process.env.TRUST_PROXY_HOPS = "1";
    try {
      expect(
        AuthRateLimitService.clientIpFromRequest({
          ip: "10.0.0.5",
          headers: { "x-forwarded-for": "203.0.113.1, 10.0.0.5" },
        }),
      ).toBe("10.0.0.5");

      expect(
        AuthRateLimitService.clientIpFromRequest({
          headers: { "x-forwarded-for": "203.0.113.8, 10.1.1.1" },
        }),
      ).toBe("10.1.1.1");
    } finally {
      if (prev === undefined) delete process.env.TRUST_PROXY_HOPS;
      else process.env.TRUST_PROXY_HOPS = prev;
    }
  });

  it("ignores x-era-client-ip unless the internal service token matches", () => {
    const token = randomBytes(16).toString("hex");
    const prevInternal = process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN;
    const prevHops = process.env.TRUST_PROXY_HOPS;
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = token;
    process.env.TRUST_PROXY_HOPS = "1";
    try {
      expect(
        AuthRateLimitService.clientIpFromRequest({
          headers: {
            "x-era-client-ip": "203.0.113.50",
            "x-forwarded-for": "198.51.100.9",
          },
          socket: { remoteAddress: "10.0.0.8" },
        }),
      ).toBe("198.51.100.9");

      expect(
        AuthRateLimitService.clientIpFromRequest({
          headers: {
            "x-era-client-ip": "203.0.113.50",
            "x-service-token": "not-the-configured-token",
            "x-forwarded-for": "198.51.100.9",
          },
        }),
      ).toBe("198.51.100.9");

      expect(
        AuthRateLimitService.clientIpFromRequest({
          headers: {
            "x-era-client-ip": "203.0.113.50",
            "x-service-token": token,
            "x-forwarded-for": "198.51.100.9",
          },
        }),
      ).toBe("203.0.113.50");
    } finally {
      if (prevInternal === undefined) delete process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN;
      else process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = prevInternal;
      if (prevHops === undefined) delete process.env.TRUST_PROXY_HOPS;
      else process.env.TRUST_PROXY_HOPS = prevHops;
    }
  });

  it("does not apply the global email counter to an address used successfully", async () => {
    const { svc } = await makeService();
    const email = "owner@example.com";
    const knownIp = "203.0.113.10";
    await svc.clearPairOnSuccess({ kind: "login", email, ip: knownIp });
    const identityLimit = effectiveAuthLimit(AUTH_RATE_LIMIT.login.email, true);
    for (let i = 0; i < identityLimit; i++) {
      await svc.recordFailure({
        kind: "login",
        email,
        ip: `198.51.100.${i + 1}`,
      });
    }
    await expect(
      svc.assertAllowedWithHeaders({
        kind: "login",
        email,
        ip: "198.51.100.200",
      }),
    ).rejects.toBeInstanceOf(HttpException);
    await expect(
      svc.assertAllowedWithHeaders({ kind: "login", email, ip: knownIp }),
    ).resolves.toBeUndefined();
  });
});

describe("AuthRateLimitGuard", () => {
  it("returns 429 with Retry-After when already over limit", async () => {
    const { svc } = await makeService();
    const reflector = {
      getAllAndOverride: () => "login",
    };
    const guard = new AuthRateLimitGuard(svc, reflector as never);
    const identity = {
      kind: "login" as const,
      email: "guard@example.com",
      ip: "203.0.113.40",
    };
    for (let i = 0; i < AUTH_RATE_LIMIT.login.emailIp; i++) {
      await svc.recordFailure(identity);
    }

    const headers: Record<string, string | number> = {};
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          ip: identity.ip,
          body: { email: identity.email, password: "not-logged" },
          headers: {},
        }),
        getResponse: () => ({
          setHeader: (k: string, v: string | number) => {
            headers[k] = v;
          },
        }),
      }),
    };

    await expect(guard.canActivate(ctx as never)).rejects.toBeInstanceOf(
      HttpException,
    );
    expect(headers["Retry-After"]).toBeDefined();
  });
});

describe("AuthRateLimitInterceptor", () => {
  it("records failure on UnauthorizedException and clears pair on success", async () => {
    const { svc } = await makeService();
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === AUTH_RATE_LIMIT_KIND_KEY ? "login" : undefined,
    };
    const interceptor = new AuthRateLimitInterceptor(svc, reflector as never);
    const email = "interceptor@example.com";
    const ip = "203.0.113.77";

    const failCtx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          ip,
          body: { email, password: "bad-secret-value" },
          headers: {},
        }),
      }),
    };

    await expect(
      lastValueFrom(
        interceptor.intercept(failCtx as never, {
          handle: () => throwError(() => new UnauthorizedException("Invalid credentials")),
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    // One failure recorded — not yet blocked
    await expect(
      svc.assertAllowedWithHeaders({ kind: "login", email, ip }),
    ).resolves.toBeUndefined();

    for (let i = 0; i < AUTH_RATE_LIMIT.login.emailIp - 1; i++) {
      await svc.recordFailure({ kind: "login", email, ip });
    }
    await expect(
      svc.assertAllowedWithHeaders({ kind: "login", email, ip }),
    ).rejects.toBeInstanceOf(HttpException);

    // Success path clears pair. Stay under the divided email bucket.
    await svc.resetForTests();
    const pairLimit = effectiveAuthLimit(AUTH_RATE_LIMIT.login.emailIp, true);
    for (let i = 0; i < pairLimit; i++) {
      await svc.recordFailure({ kind: "login", email, ip });
    }
    await lastValueFrom(
      interceptor.intercept(failCtx as never, {
        handle: () => of({ accessToken: "ok" }),
      }),
    );
    await expect(
      svc.assertAllowedWithHeaders({ kind: "login", email, ip }),
    ).resolves.toBeUndefined();
  });
});

describe("login response identity (no enumeration)", () => {
  it("returns the same Unauthorized message for unknown email and bad password", async () => {
    const prisma = {
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({
            id: "u1",
            email: "known@example.com",
            passwordHash:
              "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy",
            isSuperAdmin: false,
          }),
      },
      organizationMembership: { findMany: jest.fn() },
    };
    const svc = new AuthService(
      prisma as never,
      {} as never,
      {} as never,
      { get: () => undefined } as never,
      {} as never,
      {} as never,
    );

    let unknownMsg = "";
    try {
      await svc.login({
        email: "unknown@example.com",
        password: "attempt-one",
      });
    } catch (e) {
      unknownMsg = (e as UnauthorizedException).message;
    }

    let badPwdMsg = "";
    try {
      await svc.login({
        email: "known@example.com",
        password: "wrong-password-value",
      });
    } catch (e) {
      badPwdMsg = (e as UnauthorizedException).message;
    }

    expect(unknownMsg).toBe("Invalid credentials");
    expect(badPwdMsg).toBe("Invalid credentials");
    expect(unknownMsg).toBe(badPwdMsg);
  });
});
