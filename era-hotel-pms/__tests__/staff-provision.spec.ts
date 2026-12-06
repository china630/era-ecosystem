import { randomBytes } from "crypto";
import {
  handleStaffProvisionEvent,
  SatelliteLoginTakenError,
  UnknownSatelliteRoleError,
} from "@/lib/staff-provision";

/** Per-run PIN — not a product default. */
const TEST_STAFF_PIN = randomBytes(3).toString("hex").replace(/\D/g, "").padEnd(6, "7").slice(0, 6);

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
  enterRequestTenant: jest.fn(),
}));

jest.mock("@/lib/auth/ensure-system-hotel-roles", () => ({
  ensureSystemHotelRoles: jest.fn().mockResolvedValue(undefined),
}));

const CP_EMPLOYMENT_ID = "550e8400-e29b-41d4-a716-446655440000";
const ORG_ID = "770e8400-e29b-41d4-a716-446655440002";

describe("hotel staff-provision", () => {
  const provisionEvent = {
    type: "STAFF_PROVISIONED",
    organizationId: ORG_ID,
    correlationId: "corr-1",
    occurredAt: new Date().toISOString(),
    globalPersonId: "880e8400-e29b-41d4-a716-446655440003",
    payload: {
      cpEmploymentId: CP_EMPLOYMENT_ID,
      satelliteKey: "industry_hotel_pms",
      satelliteRole: "Receptionist",
      staffCode: "FINEMP1",
      fullName: "Front Desk",
      login: "emp-front",
      pin: TEST_STAFF_PIN,
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({ id: "role-1", code: "Receptionist" });
    prisma.role.create.mockResolvedValue({ id: "role-new", code: "Receptionist" });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: "user-1" });
  });

  it("creates user with organizationId and scrypt-shaped passwordHash", async () => {
    const result = await handleStaffProvisionEvent(provisionEvent);
    expect(result).toEqual({ satelliteUserId: "user-1" });
    const { prisma } = jest.requireMock("@/lib/prisma");
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG_ID,
          login: "emp-front",
          passwordHash: `salt:${TEST_STAFF_PIN}`,
          cpEmploymentId: CP_EMPLOYMENT_ID,
          roleId: "role-1",
        }),
      }),
    );
    expect(prisma.role.findFirst).toHaveBeenCalledWith({
      where: { organizationId: ORG_ID, code: "Receptionist" },
    });
    expect(prisma.role.create).not.toHaveBeenCalled();
  });

  it("throws UnknownSatelliteRoleError when role missing (no silent Receptionist)", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(
      handleStaffProvisionEvent({
        ...provisionEvent,
        payload: { ...provisionEvent.payload, satelliteRole: "UNKNOWN_ROLE" },
      }),
    ).rejects.toBeInstanceOf(UnknownSatelliteRoleError);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("throws SatelliteLoginTakenError when login belongs to another cpEmploymentId", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "user-other",
        cpEmploymentId: "other-cp-id",
        login: "emp-front",
      });

    await expect(handleStaffProvisionEvent(provisionEvent)).rejects.toBeInstanceOf(
      SatelliteLoginTakenError,
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("updates existing cp user when login is renamed", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findFirst.mockResolvedValueOnce({
      id: "user-1",
      cpEmploymentId: CP_EMPLOYMENT_ID,
      login: "old-login",
    });
    prisma.user.update.mockResolvedValue({ id: "user-1" });
    const result = await handleStaffProvisionEvent({
      ...provisionEvent,
      payload: { ...provisionEvent.payload, login: "emp-front-new" },
    });
    expect(result).toEqual({ satelliteUserId: "user-1" });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "user-1" },
        data: expect.objectContaining({ login: "emp-front-new" }),
      }),
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("deactivates only satelliteUserId on STAFF_DEACTIVATED", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findFirst.mockResolvedValue({ id: "user-1" });
    await handleStaffProvisionEvent({
      type: "STAFF_DEACTIVATED",
      organizationId: ORG_ID,
      correlationId: "corr-2",
      occurredAt: new Date().toISOString(),
      payload: {
        cpEmploymentId: CP_EMPLOYMENT_ID,
        satelliteKey: "industry_hotel_pms",
        staffCode: "FINEMP1",
        satelliteUserId: "user-1",
      },
    });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { status: "DISABLED" },
    });
  });

  it("deactivates by cpEmploymentId when satelliteUserId omitted and unique", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findMany = jest.fn().mockResolvedValue([{ id: "user-1" }]);
    await handleStaffProvisionEvent({
      type: "STAFF_DEACTIVATED",
      organizationId: ORG_ID,
      correlationId: "corr-4",
      occurredAt: new Date().toISOString(),
      payload: {
        cpEmploymentId: CP_EMPLOYMENT_ID,
        satelliteKey: "industry_hotel_pms",
        staffCode: "FINEMP1",
      },
    });
    expect(prisma.user.findMany).toHaveBeenCalled();
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { status: "DISABLED" },
    });
  });

  it("throws TARGET_AMBIGUOUS when multiple users share cpEmploymentId", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    const { SatelliteTargetAmbiguousError } = await import("@/lib/staff-provision");
    prisma.user.findMany = jest
      .fn()
      .mockResolvedValue([{ id: "u1" }, { id: "u2" }]);
    await expect(
      handleStaffProvisionEvent({
        type: "STAFF_DEACTIVATED",
        organizationId: ORG_ID,
        correlationId: "corr-5",
        occurredAt: new Date().toISOString(),
        payload: {
          cpEmploymentId: CP_EMPLOYMENT_ID,
          satelliteKey: "industry_hotel_pms",
          staffCode: "FINEMP1",
        },
      }),
    ).rejects.toBeInstanceOf(SatelliteTargetAmbiguousError);
  });

  it("rejects RESERVED_IDENTITY when login matches the platform super-admin allow-list", async () => {
    const prev = process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "admin@example.test";
    try {
      const { prisma } = jest.requireMock("@/lib/prisma");
      await expect(
        handleStaffProvisionEvent({
          ...provisionEvent,
          payload: { ...provisionEvent.payload, login: "Admin@Example.Test" },
        }),
      ).rejects.toMatchObject({ code: "RESERVED_IDENTITY", status: 409 });
      expect(prisma.user.create).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
      else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev;
    }
  });
});
