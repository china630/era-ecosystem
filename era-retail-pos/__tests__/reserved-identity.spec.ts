import { ReservedIdentityError } from "@era/satellite-kit/auth/platform-super-admin";
import { createLocalUser } from "@/lib/retail-user-admin.service";

jest.mock("@era/satellite-kit", () => ({
  hashPassword: jest.fn(async () => "hash"),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { create: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    role: { findFirst: jest.fn() },
    userLogin: { findMany: jest.fn() },
  },
}));

describe("retail create user reserved identity", () => {
  const prev = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  afterEach(() => {
    if (prev === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev;
  });

  it("returns 409 RESERVED_IDENTITY for an allow-listed login", async () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    const { prisma } = jest.requireMock("@/lib/prisma");
    let caught: unknown;
    await expect(
      createLocalUser({
        organizationId: "770e8400-e29b-41d4-a716-446655440002",
        login: "Admin@Example.Test",
        fullName: "Tenant Admin",
        password: "not-a-real-secret",
        roleId: "role-1",
      }).catch((err) => {
        caught = err;
        throw err;
      }),
    ).rejects.toBeInstanceOf(ReservedIdentityError);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(caught).toMatchObject({ status: 409, code: "RESERVED_IDENTITY" });
  });
});
