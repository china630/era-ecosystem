import {
  handleStaffProvisionEvent,
  SatelliteLoginTakenError,
  UnknownSatelliteRoleError,
} from "@/lib/staff-provision";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    role: { findFirst: jest.fn() },
    user: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/auth/ensure-system-crm-roles", () => ({
  ensureSystemRoles: jest.fn(async () => undefined),
}));

const ORG_ID = "770e8400-e29b-41d4-a716-446655440002";
const CP_EMPLOYMENT_ID = "550e8400-e29b-41d4-a716-446655440000";

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => ORG_ID,
}));

jest.mock("@era/satellite-kit", () => ({
  hashPassword: jest.fn(async (p: string) => `hash:${p}`),
}));

const provisionBase = {
  type: "STAFF_PROVISIONED" as const,
  organizationId: ORG_ID,
  correlationId: "corr-1",
  occurredAt: new Date().toISOString(),
  payload: {
    cpEmploymentId: CP_EMPLOYMENT_ID,
    satelliteKey: "industry_crm",
    satelliteRole: "SALES_AGENT",
    staffCode: "CRM1",
    fullName: "Agent One",
    login: "agent1",
    pin: "1234",
  },
};

describe("CRM staff-provision", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates a user when role exists and login is free", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({ id: "role-1", code: "SALES_AGENT" });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: "u-new" });

    const result = await handleStaffProvisionEvent(provisionBase);
    expect(result).toEqual({ satelliteUserId: "u-new" });
    expect(prisma.user.create).toHaveBeenCalled();
  });

  it("throws UnknownSatelliteRoleError when role missing", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(
      handleStaffProvisionEvent({
        ...provisionBase,
        payload: { ...provisionBase.payload, satelliteRole: "NOPE" },
      }),
    ).rejects.toBeInstanceOf(UnknownSatelliteRoleError);
  });

  it("throws LOGIN_TAKEN when login belongs to another employment", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({ id: "role-1", code: "SALES_AGENT" });
    prisma.user.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "u-other",
        cpEmploymentId: "660e8400-e29b-41d4-a716-446655440099",
      });

    await expect(
      handleStaffProvisionEvent({
        ...provisionBase,
        payload: { ...provisionBase.payload, login: "taken" },
      }),
    ).rejects.toBeInstanceOf(SatelliteLoginTakenError);
  });
});
