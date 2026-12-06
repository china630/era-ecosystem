import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  assertNotReservedIdentity,
  isAllowListedPlatformSuperAdminEmail,
  isPlatformSuperAdminUser,
  platformSuperAdminEmails,
  ReservedIdentityError,
  sessionIsPlatformSuperAdmin,
} from "./platform-super-admin";
import {
  ecosystemDemoPassword,
  platformSuperAdminBootstrapPassword,
} from "./platform-super-admin-bootstrap";

describe("platformSuperAdminBootstrapPassword", () => {
  const prev = {
    cwd: process.cwd(),
    nodeEnv: process.env.NODE_ENV,
    eraEnv: process.env.ERA_ENV,
    bootstrap: process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD,
    eco: process.env.ECOSYSTEM_DEMO_PASSWORD,
    emails: process.env.PLATFORM_SUPER_ADMIN_EMAILS,
  };
  let tmpRoot = "";

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "era-psa-"));
    fs.writeFileSync(
      path.join(tmpRoot, "package.json"),
      JSON.stringify({ name: "era-psa-test" }),
    );
    process.chdir(tmpRoot);
    delete process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD;
    delete process.env.ECOSYSTEM_DEMO_PASSWORD;
    delete process.env.ERA_ENV;
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    process.chdir(prev.cwd);
    if (prev.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prev.nodeEnv;
    if (prev.eraEnv === undefined) delete process.env.ERA_ENV;
    else process.env.ERA_ENV = prev.eraEnv;
    if (prev.bootstrap === undefined) {
      delete process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD;
    } else {
      process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD = prev.bootstrap;
    }
    if (prev.eco === undefined) delete process.env.ECOSYSTEM_DEMO_PASSWORD;
    else process.env.ECOSYSTEM_DEMO_PASSWORD = prev.eco;
    if (prev.emails === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev.emails;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("uses env when set (≥12 chars)", () => {
    const pw = randomBytes(9).toString("hex");
    process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD = pw;
    assert.equal(platformSuperAdminBootstrapPassword(), pw);
  });

  it("rejects short env passwords", () => {
    process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD = "short";
    assert.throws(() => platformSuperAdminBootstrapPassword(), /at least 12/);
  });

  it("fails fast in production without env", () => {
    process.env.NODE_ENV = "production";
    assert.throws(
      () => platformSuperAdminBootstrapPassword(),
      /required in production/,
    );
  });

  it("generates once into tmp outside production", () => {
    const a = platformSuperAdminBootstrapPassword();
    const b = platformSuperAdminBootstrapPassword();
    assert.equal(a, b);
    assert.ok(a.length >= 12);
    const credPath = path.join(tmpRoot, "tmp", "era-local-credentials.md");
    assert.ok(fs.existsSync(credPath));
    const text = fs.readFileSync(credPath, "utf8");
    assert.match(text, /^PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD=/m);
    // Never assert the password value in the test output path beyond equality.
  });

  it("ecosystemDemoPassword falls back to bootstrap helper", () => {
    const pw = randomBytes(9).toString("hex");
    process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD = pw;
    assert.equal(ecosystemDemoPassword(), pw);
  });

  it("returns empty emails allowlist in production when unset", () => {
    process.env.NODE_ENV = "production";
    delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    assert.deepEqual(platformSuperAdminEmails(), []);
  });

  for (const nodeEnv of ["staging", "development", "test"]) {
    it(`has no default allow-list when NODE_ENV=${nodeEnv}`, () => {
      process.env.NODE_ENV = nodeEnv;
      delete process.env.ERA_ENV;
      delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
      assert.deepEqual(platformSuperAdminEmails(), []);
      assert.equal(
        sessionIsPlatformSuperAdmin({
          sso: true,
          ssoSource: "orchestrator",
          financeRole: "OWNER",
          email: "admin@example.test",
        }),
        false,
      );
    });
  }
});

describe("sessionIsPlatformSuperAdmin", () => {
  const prevEmails = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  beforeEach(() => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
  });

  afterEach(() => {
    if (prevEmails === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prevEmails;
  });

  const sso = {
    sso: true as const,
    ssoSource: "orchestrator" as const,
    financeRole: "OWNER",
  };

  it("rejects a local session whose login or e-mail is allow-listed", () => {
    assert.equal(
      sessionIsPlatformSuperAdmin({
        login: "admin@example.test",
        email: "admin@example.test",
      }),
      false,
    );
    assert.equal(
      isPlatformSuperAdminUser({
        login: "admin@example.test",
        email: "Admin@Example.Test",
      }),
      false,
    );
  });

  it("accepts an orchestrator SSO session with the verified ticket e-mail", () => {
    assert.equal(
      sessionIsPlatformSuperAdmin({
        ...sso,
        login: "sso_admin",
        email: "Admin@Example.Test",
      }),
      true,
    );
  });

  it("does not treat login as the allow-list identity", () => {
    assert.equal(
      sessionIsPlatformSuperAdmin({
        ...sso,
        login: "admin@example.test",
        email: "person@example.test",
      }),
      false,
    );
  });

  it("rejects SSO when financeRole or ssoSource is missing", () => {
    assert.equal(
      sessionIsPlatformSuperAdmin({
        sso: true,
        ssoSource: "orchestrator",
        email: "admin@example.test",
      }),
      false,
    );
    assert.equal(
      sessionIsPlatformSuperAdmin({
        sso: true,
        ssoSource: "local",
        financeRole: "OWNER",
        email: "admin@example.test",
      }),
      false,
    );
  });

  it("matches nobody when the allow-list is empty", () => {
    delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    assert.equal(isAllowListedPlatformSuperAdminEmail("admin@example.test"), false);
    assert.equal(
      sessionIsPlatformSuperAdmin({ ...sso, email: "admin@example.test" }),
      false,
    );
  });

  it("rejects a reserved login or e-mail on tenant user create", () => {
    assert.throws(
      () => assertNotReservedIdentity({ login: "Admin@Example.Test" }),
      (err: unknown) =>
        err instanceof ReservedIdentityError &&
        err.status === 409 &&
        err.code === "RESERVED_IDENTITY",
    );
    assert.throws(
      () => assertNotReservedIdentity({ email: "admin@example.test" }),
      ReservedIdentityError,
    );
    assert.doesNotThrow(() =>
      assertNotReservedIdentity({ login: "reception", email: "desk@example.test" }),
    );
  });
});
