import { randomBytes } from "node:crypto";
import { handleStaffProvisionEvent } from "@/lib/staff-provision";

jest.mock("@era/satellite-kit", () => ({
  resolveStaffSecret: jest.fn(async () => ({ passwordHash: "hash" })),
  StaffPinRequiredError: class StaffPinRequiredError extends Error {
    code = "PIN_REQUIRED";
  },
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    role: { findFirst: jest.fn(), create: jest.fn() },
    user: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "770e8400-e29b-41d4-a716-446655440002",
}));

jest.mock("@/lib/auth/ensure-system-construction-roles", () => ({
  ensureSystemRoles: jest.fn(async () => undefined),
}));

const ORG_ID = "770e8400-e29b-41d4-a716-446655440002";

describe("construction staff provision reserved identity", () => {
  const prev = process.env.PLATFORM_SUPER_ADMIN_EMAILS;

  beforeEach(() => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({ id: "role-1", code: "SITE_MANAGER" });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: "user-1" });
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev;
  });

  it("rejects RESERVED_IDENTITY when login matches the allow-list", async () => {
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    const { prisma } = jest.requireMock("@/lib/prisma");
    await expect(
      handleStaffProvisionEvent({
        type: "STAFF_PROVISIONED",
        organizationId: ORG_ID,
        correlationId: "corr-reserved",
        occurredAt: "2026-01-01T00:00:00.000Z",
        payload: {
          cpEmploymentId: "550e8400-e29b-41d4-a716-446655440000",
          satelliteKey: "industry_construction",
          satelliteRole: "SITE_MANAGER",
          staffCode: "EMP1",
          fullName: "Site Lead",
          login: "Admin@Example.Test",
          pin: randomBytes(3).toString("hex"),
        },
      }),
    ).rejects.toMatchObject({ code: "RESERVED_IDENTITY", status: 409 });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
