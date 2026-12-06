import assert from "node:assert/strict";
import { afterEach, before, describe, it } from "node:test";
import { executeSatelliteSsoExchange, type SsoExchangePrisma } from "./sso-exchange";
import { verifySatelliteSession } from "./session";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function prismaMock(): SsoExchangePrisma & { createdEmail: string | null } {
  const seen = { createdEmail: null as string | null };
  const db: SsoExchangePrisma & { createdEmail: string | null } = {
    createdEmail: null,
    role: {
      async findFirst() {
        return { id: "role-1", code: "BUSINESS_OWNER" };
      },
      async create(args) {
        return { id: "role-new", code: args.data.code };
      },
    },
    user: {
      async findFirst() {
        return null;
      },
      async create(args) {
        seen.createdEmail = args.data.email;
        db.createdEmail = args.data.email;
        return {
          id: "user-1",
          login: args.data.login,
          fullName: args.data.fullName,
          organizationId: args.data.organizationId,
          role: { code: "BUSINESS_OWNER" },
        };
      },
      async update() {
        throw new Error("unexpected update");
      },
    },
  };
  return db;
}

describe("executeSatelliteSsoExchange PSA mapping", () => {
  const prevEmails = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  before(() => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
  });

  afterEach(() => {
    if (prevEmails === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prevEmails;
  });

  it("maps PSA from the verified ticket e-mail and stamps orchestrator SSO claims", async () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    const prisma = prismaMock();
    const result = await executeSatelliteSsoExchange(
      {
        email: "Admin@Example.Test",
        fullName: "Platform Admin",
        organizationId: ORG,
        expiresAt: 4_000_000_000,
        signature: "abc",
        financeRole: "USER",
      },
      prisma,
    );
    assert.equal(result.user.role, "BUSINESS_OWNER");
    assert.equal(result.user.isOwner, true);
    assert.equal(result.user.financeRole, "USER");
    assert.equal(prisma.createdEmail, "admin@example.test");
    assert.equal(result.user.login.startsWith("sso_"), true);
    const session = await verifySatelliteSession(result.token);
    assert.equal(session.email, "admin@example.test");
    assert.equal(session.sso, true);
    assert.equal(session.ssoSource, "orchestrator");
    assert.equal(session.financeRole, "USER");
    assert.equal(session.login, result.user.login);
  });

  it("does not elevate an e-mail that is not on the allow-list", async () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    const prisma = prismaMock();
    const result = await executeSatelliteSsoExchange(
      {
        email: "desk@example.test",
        fullName: "Desk",
        organizationId: ORG,
        expiresAt: 4_000_000_000,
        signature: "abc",
        financeRole: "USER",
      },
      prisma,
    );
    assert.equal(result.user.role, "SATELLITE_OPERATOR");
    assert.equal(result.user.isOwner, false);
    const session = await verifySatelliteSession(result.token);
    assert.equal(session.sso, true);
    assert.equal(session.email, "desk@example.test");
  });
});
