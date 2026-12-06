import { ReservedIdentityError } from "@era/satellite-kit/auth/platform-super-admin";
import { createUser } from "@/lib/services/user.service";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    role: { findUnique: jest.fn() },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "770e8400-e29b-41d4-a716-446655440002",
}));

jest.mock("@/lib/licensing/client", () => ({
  checkSeatQuota: jest.fn(async () => ({ allowed: true })),
}));

describe("hotel create user reserved identity", () => {
  const prev = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  afterEach(() => {
    if (prev === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev;
  });

  it("returns 409 RESERVED_IDENTITY for an allow-listed login", async () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    const { prisma } = jest.requireMock("@/lib/prisma");
    await expect(
      createUser({
        login: "Admin@Example.Test",
        fullName: "Tenant Admin",
        password: "not-a-real-secret",
        roleId: "550e8400-e29b-41d4-a716-446655440000",
      }),
    ).rejects.toBeInstanceOf(ReservedIdentityError);
    expect(prisma.user.create).not.toHaveBeenCalled();
    await expect(
      createUser({
        login: "Admin@Example.Test",
        fullName: "Tenant Admin",
        password: "not-a-real-secret",
        roleId: "550e8400-e29b-41d4-a716-446655440000",
      }),
    ).rejects.toMatchObject({ status: 409, code: "RESERVED_IDENTITY" });
  });
});
