import { createHash } from "crypto";
import { HttpException, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";

jest.mock("../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));
jest.mock("../src/common/bank-org.config", () => ({
  BankOrgConfig: class BankOrgConfig {},
}));

import { DboAuthService } from "../src/modules/dbo/dbo-auth.service";
import { DboAuthRateLimiter } from "../src/modules/dbo/dbo-auth-rate-limit";
import { hashLoginIdentifier, hashOtpCode } from "../src/modules/dbo/dbo-crypto.util";
import {
  INVALID_OTP_MESSAGE,
  OTP_RATE_LIMIT_MESSAGE,
  OTP_UNAVAILABLE_MESSAGE,
} from "../src/modules/dbo/dbo-otp-policy";
import { readLatestStubOtpForTests, resetStubOtpForTests } from "../src/modules/dbo/otp-delivery.port";
import { StubAsanSimaAdapter, clearAsanChallengesForTests } from "../src/integration/asan-sima.adapter";

const PEPPER = "lab-otp-pepper-not-a-secret-32";
const JWT = "lab-dbo-jwt-secret-32chars-xxxx";
const ORG = "org-1";
const KNOWN = "QBC1234";
const UNKNOWN = "ZZZ9999";

type Row = Record<string, unknown>;

function match(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  for (const [key, expected] of Object.entries(where)) {
    if (expected && typeof expected === "object" && !(expected instanceof Date)) {
      const ops = expected as { gt?: Date };
      if (ops.gt instanceof Date) {
        const value = row[key];
        if (!(value instanceof Date) || !(value > ops.gt)) return false;
        continue;
      }
    }
    if (expected === null) {
      if (row[key] != null) return false;
      continue;
    }
    if (row[key] !== expected) return false;
  }
  return true;
}

function project(row: Row, select?: Record<string, boolean>): Row {
  if (!select) return row;
  const out: Row = {};
  for (const key of Object.keys(select)) {
    if (select[key]) out[key] = row[key];
  }
  return out;
}

function createHarness(asan: { startChallenge: Function; completeChallenge: Function }) {
  const customers: Row[] = [];
  const credentials: Row[] = [];
  const challenges: Row[] = [];
  const audits: Row[] = [];
  const values: Record<string, string | undefined> = {
    BANK_DBO_OTP_PEPPER: PEPPER,
    BANK_DBO_JWT_SECRET: JWT,
  };
  const limiter = new DboAuthRateLimiter();
  limiter.resetMemoryForTests();

  function seedKnown() {
    customers.push({
      id: "cust-1",
      bankOrgId: ORG,
      status: "ACTIVE",
      customerType: "NATURAL",
      globalPersonId: "person-1",
      voen: null,
      kycTrustTier: "SELF_DECLARED",
      kycStatus: "PENDING",
    });
    credentials.push({
      id: "cred-1",
      bankOrgId: ORG,
      customerId: "cust-1",
      loginHash: hashLoginIdentifier(KNOWN),
      status: "ACTIVE",
      failedAttempts: 0,
      lockedUntil: null,
    });
  }

  const prisma = {
    dboCustomerCredential: {
      findFirst: async ({ where }: { where: Row }) =>
        credentials.find((row) => match(row, where)) ?? null,
      update: async ({ where, data, select }: { where: Row; data: Row; select?: Record<string, boolean> }) => {
        const row = credentials.find((item) => item.id === where.id);
        if (!row) throw new Error("credential missing");
        const attempts = data.failedAttempts as { increment?: number } | number | undefined;
        if (attempts && typeof attempts === "object" && attempts.increment) {
          row.failedAttempts = Number(row.failedAttempts) + attempts.increment;
        } else if (typeof attempts === "number") {
          row.failedAttempts = attempts;
        }
        if ("lockedUntil" in data) row.lockedUntil = data.lockedUntil;
        return project(row, select);
      },
    },
    bankCustomer: {
      findFirst: async ({ where }: { where: Row }) =>
        customers.find((row) => match(row, where)) ?? null,
      update: async ({ where, data }: { where: Row; data: Row }) => {
        const row = customers.find((item) => item.id === where.id);
        if (!row) throw new Error("customer missing");
        Object.assign(row, data);
        return row;
      },
    },
    dboOtpChallenge: {
      create: async ({ data }: { data: Row }) => {
        const row = {
          attempts: 0,
          maxAttempts: 5,
          consumedAt: null,
          createdAt: new Date(),
          ...data,
        };
        challenges.push(row);
        return row;
      },
      findFirst: async ({ where, orderBy, select }: { where: Row; orderBy?: { createdAt?: string }; select?: Record<string, boolean> }) => {
        const rows = challenges.filter((row) => match(row, where));
        if (orderBy?.createdAt === "desc") {
          rows.sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
        }
        const row = rows[0];
        return row ? project(row, select) : null;
      },
      update: async ({ where, data }: { where: Row; data: Row }) => {
        const row = challenges.find((item) => item.id === where.id);
        if (!row) throw new Error("challenge missing");
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: { where: Row; data: Row }) => {
        let count = 0;
        for (const row of challenges) {
          if (match(row, where)) {
            Object.assign(row, data);
            count += 1;
          }
        }
        return { count };
      },
      count: async ({ where }: { where: Row }) => challenges.filter((row) => match(row, where)).length,
    },
    account: { findMany: async () => [] },
    corporateSignatory: { findFirst: async () => null },
    auditLogEntry: {
      create: async ({ data }: { data: Row }) => {
        audits.push(data);
        return data;
      },
    },
  };

  const service = new DboAuthService(
    prisma as never,
    { bankOrgId: ORG } as never,
    { get: (key: string) => values[key] } as never,
    asan as never,
    { resolvePerson: async () => ({ globalPersonId: "person-1", source: "stub" }) } as never,
    limiter,
  );

  return { service, customers, credentials, challenges, audits, values, limiter, seedKnown };
}

async function capture(run: () => Promise<unknown>) {
  try {
    const value = await run();
    return { ok: true as const, value };
  } catch (err) {
    const http = err as HttpException;
    return {
      ok: false as const,
      status: typeof http.getStatus === "function" ? http.getStatus() : 0,
      body: typeof http.getResponse === "function" ? http.getResponse() : null,
      err,
    };
  }
}

describe("DBO OTP authentication", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...prevEnv, NODE_ENV: "test" };
    delete process.env.BANK_OTP_MODE;
    delete process.env.BANK_OTP_PROVIDER;
    delete process.env.BANK_OTP_API_URL;
    delete process.env.BANK_OTP_API_KEY;
    delete process.env.BANK_ASAN_MODE;
    delete process.env.DEV_OTP_CODE;
    resetStubOtpForTests();
    clearAsanChallengesForTests();
  });

  afterAll(() => {
    process.env = prevEnv;
  });

  function setup() {
    const harness = createHarness(new StubAsanSimaAdapter());
    harness.seedKnown();
    return harness;
  }

  it("does not accept a constant code and stores an HMAC bound to the challenge", async () => {
    const { service, challenges } = setup();
    const body = await service.requestOtp(KNOWN, "RETAIL", { ip: "10.0.0.5" });
    expect(body).toEqual({ sent: true });
    const code = readLatestStubOtpForTests(KNOWN);
    expect(code).toMatch(/^\d{6}$/);
    const plain = createHash("sha256").update(code!).digest("hex");
    expect(challenges[0].codeHash).not.toBe(plain);
    expect(challenges[0].codeHash).toBe(hashOtpCode(String(challenges[0].id), code!, PEPPER));
    const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0");
    await expect(service.verifyOtp({ identifier: KNOWN, channel: "RETAIL", code: wrong, ip: "10.0.0.5" }))
      .rejects.toBeInstanceOf(UnauthorizedException);
    const ok = await service.verifyOtp({ identifier: KNOWN, channel: "RETAIL", code: code!, ip: "10.0.0.5" });
    expect(ok.customerId).toBe("cust-1");
    expect(JSON.stringify(body)).not.toContain(code);
  });

  it("kills the challenge after five wrong codes", async () => {
    const { service, challenges, credentials } = setup();
    await service.requestOtp(KNOWN, "RETAIL", { ip: "10.0.0.6" });
    const code = readLatestStubOtpForTests(KNOWN)!;
    for (let i = 0; i < 5; i += 1) {
      await expect(
        service.verifyOtp({ identifier: KNOWN, channel: "RETAIL", code: "111111", ip: "10.0.0.6" }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    }
    expect(challenges[0].attempts).toBe(5);
    expect(challenges[0].consumedAt).toBeInstanceOf(Date);
    credentials[0].lockedUntil = null;
    credentials[0].failedAttempts = 0;
    await expect(
      service.verifyOtp({ identifier: KNOWN, channel: "RETAIL", code, ip: "10.0.0.6" }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("honours lockout on request and verify", async () => {
    const { service, credentials, limiter } = setup();
    await service.requestOtp(KNOWN, "RETAIL", { ip: "10.0.0.7" });
    for (let i = 0; i < 5; i += 1) {
      await expect(
        service.verifyOtp({ identifier: KNOWN, channel: "RETAIL", code: "222222", ip: "10.0.0.7" }),
      ).rejects.toMatchObject({ message: INVALID_OTP_MESSAGE });
    }
    expect(credentials[0].lockedUntil).toBeInstanceOf(Date);
    expect((credentials[0].lockedUntil as Date).getTime()).toBeGreaterThan(Date.now() + 30_000);
    limiter.resetMemoryForTests();
    const request = await capture(() => service.requestOtp(KNOWN, "RETAIL", { ip: "10.0.0.7" }));
    const verify = await capture(() =>
      service.verifyOtp({ identifier: KNOWN, channel: "RETAIL", code: "222222", ip: "10.0.0.7" }),
    );
    expect(request.ok).toBe(false);
    expect(verify.ok).toBe(false);
    expect(request.status).toBe(401);
    expect(verify.status).toBe(401);
    expect(request.body).toEqual(verify.body);
  });

  it("returns the same body for an unknown identifier and a known one", async () => {
    const { service } = setup();
    const known = await capture(() => service.requestOtp(KNOWN, "RETAIL", { ip: "10.1.0.1" }));
    const unknown = await capture(() => service.requestOtp(UNKNOWN, "RETAIL", { ip: "10.1.0.2" }));
    expect(known).toEqual(unknown);
    expect(known.ok && known.value).toEqual({ sent: true });
    const knownAgain = await capture(() => service.requestOtp(KNOWN, "RETAIL", { ip: "10.1.0.1" }));
    const unknownAgain = await capture(() => service.requestOtp(UNKNOWN, "RETAIL", { ip: "10.1.0.2" }));
    expect(knownAgain.ok).toBe(false);
    expect(unknownAgain.ok).toBe(false);
    expect(knownAgain.status).toBe(429);
    expect(knownAgain.body).toEqual(unknownAgain.body);
    expect(knownAgain.body).toMatchObject({ message: OTP_RATE_LIMIT_MESSAGE });
    const wrongKnown = await capture(() =>
      service.verifyOtp({ identifier: KNOWN, channel: "RETAIL", code: "333333", ip: "10.1.0.3" }),
    );
    const wrongUnknown = await capture(() =>
      service.verifyOtp({ identifier: UNKNOWN, channel: "RETAIL", code: "333333", ip: "10.1.0.4" }),
    );
    expect(wrongKnown.status).toBe(401);
    expect(wrongKnown.body).toEqual(wrongUnknown.body);
  });

  it("fails closed in production when no live OTP provider is configured", async () => {
    const { service, challenges, values } = setup();
    values.NODE_ENV = "production";
    values.BANK_OTP_MODE = "stub";
    await expect(service.requestOtp(KNOWN, "RETAIL", { ip: "10.2.0.1" })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(service.requestOtp(UNKNOWN, "RETAIL", { ip: "10.2.0.1" })).rejects.toMatchObject({
      message: OTP_UNAVAILABLE_MESSAGE,
    });
    expect(challenges).toHaveLength(0);
    values.BANK_OTP_MODE = "live";
    values.BANK_OTP_PROVIDER = "";
    values.BANK_OTP_API_URL = "";
    values.BANK_OTP_API_KEY = "";
    await expect(service.requestOtp(KNOWN, "RETAIL", { ip: "10.2.0.2" })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(challenges).toHaveLength(0);
  });

  it("rejects an ASAN callback whose identifier does not match the challenge", async () => {
    const { service, audits } = setup();
    const started = await service.startAsanChallenge(KNOWN, "RETAIL", { ip: "10.3.0.1" });
    await expect(
      service.completeAsanCallback({
        transactionId: started.transactionId,
        identifier: "YYY8888",
        channel: "RETAIL",
        ip: "10.3.0.1",
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(audits.some((row) => row.action === "DBO_ASAN_MISMATCH")).toBe(true);
    expect(JSON.stringify(audits)).not.toContain(KNOWN);
    expect(JSON.stringify(audits)).not.toContain("YYY8888");
  });

  it("accepts an ASAN callback bound to the same identifier and channel", async () => {
    const { service, customers } = setup();
    const started = await service.startAsanChallenge(KNOWN, "RETAIL", { ip: "10.3.0.2" });
    const session = await service.completeAsanCallback({
      transactionId: started.transactionId,
      identifier: KNOWN,
      channel: "RETAIL",
      ip: "10.3.0.2",
    });
    expect(session.customerId).toBe("cust-1");
    expect(customers[0].kycTrustTier).toBe("GOVERNMENT_VERIFIED");
    await expect(
      service.completeAsanCallback({
        transactionId: started.transactionId,
        identifier: KNOWN,
        channel: "RETAIL",
        ip: "10.3.0.2",
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rejects a live ASAN subject that does not match the customer login hash", async () => {
    const asan = {
      startChallenge: jest.fn(),
      completeChallenge: jest.fn().mockResolvedValue({
        verified: true,
        identifier: KNOWN,
        fin: "OTHER999",
        channel: "RETAIL",
      }),
    };
    const seeded = createHarness(asan);
    seeded.values.BANK_ASAN_MODE = "live";
    seeded.seedKnown();
    await expect(
      seeded.service.completeAsanCallback({
        transactionId: "tx-live",
        identifier: KNOWN,
        channel: "RETAIL",
        ip: "10.3.0.3",
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(
      seeded.audits.some(
        (row) => row.action === "DBO_ASAN_MISMATCH" && (row.afterJson as Row).reason === "subject",
      ),
    ).toBe(true);
    asan.completeChallenge.mockResolvedValue({
      verified: true,
      identifier: KNOWN,
      fin: KNOWN,
      channel: "RETAIL",
    });
    seeded.limiter.resetMemoryForTests();
    const ok = await seeded.service.completeAsanCallback({
      transactionId: "tx-live-ok",
      identifier: KNOWN,
      channel: "RETAIL",
      ip: "10.3.0.4",
    });
    expect(ok.customerJwt).toEqual(expect.any(String));
  });
});
