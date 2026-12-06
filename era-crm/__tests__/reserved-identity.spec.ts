import { ReservedIdentityError } from "@era/satellite-kit/auth/platform-super-admin";
import { createOrgUser } from "@/lib/admin-users.service";

jest.mock("@era/satellite-kit", () => ({
  hashPassword: jest.fn(async () => "hash"),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    role: { findFirst: jest.fn() },
  },
}));

jest.mock("@/lib/auth/ensure-system-crm-roles", () => ({
  ensureSystemRoles: jest.fn(),
}));

describe("crm create user reserved identity", () => {
  const prev = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  afterEach(() => {
    if (prev === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev;
  });

  it("returns 409 RESERVED_IDENTITY for an allow-listed e-mail", async () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    const { prisma } = jest.requireMock("@/lib/prisma");
    let caught: unknown;
    await expect(
      createOrgUser({
        organizationId: "770e8400-e29b-41d4-a716-446655440002",
        login: "desk",
        fullName: "Tenant Admin",
        password: "not-a-real-secret",
        roleId: "role-1",
        email: "Admin@Example.Test",
      }).catch((err) => {
        caught = err;
        throw err;
      }),
    ).rejects.toBeInstanceOf(ReservedIdentityError);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(caught).toMatchObject({ status: 409, code: "RESERVED_IDENTITY" });
  });
});
