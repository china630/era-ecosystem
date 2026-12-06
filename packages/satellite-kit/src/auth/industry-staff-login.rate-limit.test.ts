import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { authenticateIndustryStaffLogin } from "./industry-staff-login";
import {
  effectiveAuthLimit,
  SATELLITE_AUTH_LIMITS,
} from "./limiter/policy";
import { resetProcessAuthLimiterForTests } from "./limiter/process";
import type { SatelliteAuditWriter } from "../audit/satellite-audit";
import { clearLoginOrgNoCacheForTests, upsertLoginOrgNo } from "./resolve-login-org";

const ORG = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LOGIN = "reception";

function post(xff: string, password = "wrong-password"): Request {
  return new Request("http://hotel.example/api/auth/login", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "hotel.example",
      "x-forwarded-for": xff,
    },
    body: JSON.stringify({ login: LOGIN, password, orgNo: "178260" }),
  });
}

function prismaUnknown() {
  return { user: { findFirst: async () => null } };
}

describe("industry staff login rate limit", () => {
  beforeEach(() => {
    clearLoginOrgNoCacheForTests();
    upsertLoginOrgNo("178260", ORG);
    resetProcessAuthLimiterForTests();
    delete process.env.CAPTCHA_ENFORCE;
    process.env.TRUST_PROXY_HOPS = "1";
  });

  it("returns CAPTCHA_REQUIRED after the soft threshold when CAPTCHA_ENFORCE=adaptive", async () => {
    process.env.CAPTCHA_ENFORCE = "adaptive";
    const prisma = prismaUnknown();
    for (let attempt = 1; attempt <= SATELLITE_AUTH_LIMITS.captchaFailures; attempt += 1) {
      const result = await authenticateIndustryStaffLogin({
        request: post(`203.0.113.${attempt}`),
        prisma,
        isShared: false,
        satelliteKey: "industry_hotel_pms",
      });
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.status, 401);
        assert.equal(result.code, undefined);
      }
    }
    const gated = await authenticateIndustryStaffLogin({
      request: post("203.0.113.250"),
      prisma,
      isShared: false,
      satelliteKey: "industry_hotel_pms",
    });
    assert.equal(gated.ok, false);
    if (!gated.ok) {
      assert.equal(gated.status, 401);
      assert.equal(gated.code, "CAPTCHA_REQUIRED");
    }
  });

  it("returns 429 after N wrong passwords when X-Forwarded-For rotates", async () => {
    const identityLimit = effectiveAuthLimit(SATELLITE_AUTH_LIMITS.orgLogin, true);
    const prisma = prismaUnknown();
    for (let attempt = 1; attempt <= 30; attempt += 1) {
      const result = await authenticateIndustryStaffLogin({
        request: post(`203.0.113.${attempt}`),
        prisma,
        isShared: false,
        satelliteKey: "industry_hotel_pms",
      });
      assert.equal(result.ok, false);
      if (result.ok) return;
      if (attempt <= identityLimit) {
        assert.equal(result.status, 401);
        assert.equal(result.error, "Invalid credentials");
        assert.equal(result.code, undefined);
      } else {
        assert.equal(result.status, 429);
        assert.deepEqual(
          { error: result.error, code: result.code },
          { error: "Too many login attempts", code: "AUTH_RATE_LIMITED" },
        );
        assert.ok(result.retryAfterSec && result.retryAfterSec > 0);
      }
    }
  });

  it("does not let a rotating leftmost X-Forwarded-For bypass the same trusted IP", async () => {
    const pairLimit = effectiveAuthLimit(SATELLITE_AUTH_LIMITS.ipOrgLogin, true);
    const prisma = prismaUnknown();
    for (let attempt = 1; attempt <= pairLimit + 1; attempt += 1) {
      const result = await authenticateIndustryStaffLogin({
        request: post(`198.51.100.${attempt}, 203.0.113.10`),
        prisma,
        isShared: false,
        satelliteKey: "industry_hotel_pms",
      });
      assert.equal(result.ok, false);
      if (result.ok) return;
      if (attempt <= pairLimit) {
        assert.equal(result.status, 401);
      } else {
        assert.equal(result.status, 429);
        assert.equal(result.code, "AUTH_RATE_LIMITED");
      }
    }
  });

  it("uses the same body for an unknown identity and a wrong password", async () => {
    const unknown = await authenticateIndustryStaffLogin({
      request: post("203.0.113.20"),
      prisma: prismaUnknown(),
      isShared: false,
      satelliteKey: "industry_hotel_pms",
    });
    const wrong = await authenticateIndustryStaffLogin({
      request: post("203.0.113.21"),
      prisma: {
        user: {
          findFirst: async () => ({
            id: "user-1",
            login: LOGIN,
            email: null,
            phone: null,
            fullName: "Reception",
            passwordHash: "not-a-valid-hash",
            status: "ACTIVE",
            organizationId: ORG,
            role: { code: "Receptionist" },
          }),
        },
      },
      isShared: false,
      satelliteKey: "industry_hotel_pms",
    });
    assert.deepEqual(unknown, { ok: false, status: 401, error: "Invalid credentials" });
    assert.deepEqual(wrong, unknown);
  });

  it("does not apply the global identity counter to an address that signed in successfully", async () => {
    const { hashPassword } = await import("./password");
    const passwordHash = await hashPassword("secret");
    const knownIp = "203.0.113.40";
    const prisma = {
      user: {
        findFirst: async () => ({
          id: "user-1",
          login: LOGIN,
          email: null,
          phone: null,
          fullName: "Reception",
          passwordHash,
          status: "ACTIVE",
          organizationId: ORG,
          role: { code: "Receptionist" },
        }),
      },
    };
    const success = await authenticateIndustryStaffLogin({
      request: post(knownIp, "secret"),
      prisma,
      isShared: false,
      satelliteKey: "industry_hotel_pms",
    });
    assert.equal(success.ok, true);

    const identityLimit = effectiveAuthLimit(SATELLITE_AUTH_LIMITS.orgLogin, true);
    for (let attempt = 1; attempt <= identityLimit; attempt += 1) {
      const flooded = await authenticateIndustryStaffLogin({
        request: post(`198.51.100.${attempt}`),
        prisma: prismaUnknown(),
        isShared: false,
        satelliteKey: "industry_hotel_pms",
      });
      assert.equal(flooded.ok, false);
      if (!flooded.ok) assert.equal(flooded.status, 401);
    }
    const fresh = await authenticateIndustryStaffLogin({
      request: post("198.51.100.200"),
      prisma: prismaUnknown(),
      isShared: false,
      satelliteKey: "industry_hotel_pms",
    });
    assert.equal(fresh.ok, false);
    if (!fresh.ok) {
      assert.equal(fresh.status, 429);
      assert.equal(fresh.code, "AUTH_RATE_LIMITED");
    }
    const fromKnown = await authenticateIndustryStaffLogin({
      request: post(knownIp),
      prisma: prismaUnknown(),
      isShared: false,
      satelliteKey: "industry_hotel_pms",
    });
    assert.equal(fromKnown.ok, false);
    if (!fromKnown.ok) {
      assert.equal(fromKnown.status, 401);
      assert.equal(fromKnown.error, "Invalid credentials");
    }
  });

  it("audits hashed identity and address with a reason class", async () => {
    const rows: Array<{ action: string; changesJson: string; ipAddress: string | null }> = [];
    const audit: SatelliteAuditWriter = async (row) => {
      rows.push({
        action: row.action,
        changesJson: row.changesJson,
        ipAddress: row.ipAddress,
      });
    };
    await authenticateIndustryStaffLogin({
      request: post("203.0.113.8"),
      prisma: prismaUnknown(),
      isShared: false,
      satelliteKey: "industry_hotel_pms",
      audit,
    });
    assert.equal(rows.length, 1);
    const row = rows[0];
    assert.equal(row?.action, "AUTH_LOGIN_FAILED");
    assert.equal(row?.ipAddress, null);
    const changes = JSON.parse(row?.changesJson ?? "{}") as {
      reason?: string;
      newIp?: boolean;
      identityHash?: string;
      ipHash?: string;
    };
    assert.equal(changes.reason, "invalid_credentials");
    assert.equal(changes.newIp, true);
    assert.match(changes.identityHash ?? "", /^[a-f0-9]{32}$/);
    assert.match(changes.ipHash ?? "", /^[a-f0-9]{32}$/);
    const serialized = JSON.stringify(row);
    assert.equal(serialized.includes(LOGIN), false);
    assert.equal(serialized.includes("203.0.113.8"), false);
    assert.equal(serialized.includes("wrong-password"), false);
  });
});
