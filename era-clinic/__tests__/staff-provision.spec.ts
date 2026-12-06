import { randomBytes } from "crypto";
import {
  handleStaffProvisionEvent,
  SatelliteLoginTakenError,
  UnknownSatelliteRoleError,
} from "@/lib/staff-provision";

/** Per-run PIN — not a product default. */
const TEST_STAFF_PIN = randomBytes(3).toString("hex").replace(/\D/g, "").padEnd(6, "7").slice(0, 6);

jest.mock("@/lib/auth/ensure-system-clinic-roles", () => ({
  ensureSystemClinicRoles: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/domain/catalog/ensure-clinic-catalog-from-templates", () => ({
  ensureClinicCatalogFromTemplates: jest.fn().mockResolvedValue(undefined),
  ensureClinicCatalogIfEmpty: jest.fn().mockResolvedValue({ skipped: true }),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    role: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    practitioner: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "770e8400-e29b-41d4-a716-446655440002",
  enterRequestTenant: jest.fn(),
}));

const CP_EMPLOYMENT_ID = "550e8400-e29b-41d4-a716-446655440000";
const FIN_EMPLOYEE_ID = "660e8400-e29b-41d4-a716-446655440001";
const ORG_ID = "770e8400-e29b-41d4-a716-446655440002";
const GLOBAL_PERSON_ID = "880e8400-e29b-41d4-a716-446655440003";

describe("clinic staff-provision", () => {
  const provisionEvent = {
    type: "STAFF_PROVISIONED",
    organizationId: ORG_ID,
    correlationId: "corr-1",
    occurredAt: new Date().toISOString(),
    globalPersonId: GLOBAL_PERSON_ID,
    payload: {
      cpEmploymentId: CP_EMPLOYMENT_ID,
      financeEmployeeId: FIN_EMPLOYEE_ID,
      satelliteKey: "industry_clinic",
      satelliteRole: "DOCTOR",
      staffCode: "FINEMP1",
      fullName: "Dr Test",
      login: "dr-test",
      pin: TEST_STAFF_PIN,
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({
      id: "role-1",
      code: "DOCTOR",
      staffKind: "DOCTOR",
    });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: "user-1" });
    prisma.practitioner.findFirst.mockResolvedValue(null);
    prisma.practitioner.findMany.mockResolvedValue([]);
    prisma.practitioner.create.mockResolvedValue({ id: "pr-1" });
    prisma.practitioner.update.mockResolvedValue({ id: "pr-1" });
  });

  it("creates practitioner when none exists and returns satelliteUserId", async () => {
    const result = await handleStaffProvisionEvent(provisionEvent);
    expect(result).toEqual({ satelliteUserId: "user-1" });
    const { prisma } = jest.requireMock("@/lib/prisma");
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG_ID,
          login: "dr-test",
          passwordHash: `salt:${TEST_STAFF_PIN}`,
          cpEmploymentId: CP_EMPLOYMENT_ID,
        }),
      }),
    );
    const { ensureClinicCatalogIfEmpty, ensureClinicCatalogFromTemplates } =
      jest.requireMock("@/domain/catalog/ensure-clinic-catalog-from-templates");
    expect(ensureClinicCatalogIfEmpty).toHaveBeenCalledWith(expect.anything(), ORG_ID);
    expect(ensureClinicCatalogFromTemplates).not.toHaveBeenCalled();
    expect(prisma.practitioner.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG_ID,
          code: "FINEMP1",
          cpEmploymentId: CP_EMPLOYMENT_ID,
          financeEmployeeId: FIN_EMPLOYEE_ID,
          userId: "user-1",
        }),
      }),
    );
  });

  it("links imported practitioner by fullName instead of creating a duplicate", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.practitioner.findFirst.mockResolvedValue(null);
    prisma.practitioner.findMany.mockResolvedValue([
      {
        id: "imported-1",
        fullName: "Dr Test",
        staffKind: "DOCTOR",
        cpEmploymentId: null,
      },
    ]);
    const result = await handleStaffProvisionEvent(provisionEvent);
    expect(result).toEqual({ satelliteUserId: "user-1" });
    expect(prisma.practitioner.create).not.toHaveBeenCalled();
    expect(prisma.practitioner.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "imported-1" },
        data: expect.objectContaining({
          cpEmploymentId: CP_EMPLOYMENT_ID,
          userId: "user-1",
          globalPersonId: GLOBAL_PERSON_ID,
        }),
      }),
    );
  });

  it("links imported Azerbaijani FIO to MDM Last-First-Patronymic without a duplicate", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.practitioner.findFirst.mockResolvedValue(null);
    prisma.practitioner.findMany.mockResolvedValue([
      {
        id: "imported-rena",
        fullName: "R\u0259na K\u0259ng\u0259rli",
        staffKind: "DOCTOR",
        cpEmploymentId: null,
      },
    ]);
    const result = await handleStaffProvisionEvent({
      ...provisionEvent,
      payload: {
        ...provisionEvent.payload,
        fullName: "Kangarli Rana Kamil qizi",
      },
    });
    expect(result).toEqual({ satelliteUserId: "user-1" });
    expect(prisma.practitioner.create).not.toHaveBeenCalled();
    expect(prisma.practitioner.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "imported-rena" },
        data: expect.objectContaining({
          cpEmploymentId: CP_EMPLOYMENT_ID,
          userId: "user-1",
        }),
      }),
    );
  });

  it("throws SatelliteLoginTakenError when login belongs to another cpEmploymentId", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "user-other",
        cpEmploymentId: "other-cp-id",
        login: "dr-test",
      });

    await expect(handleStaffProvisionEvent(provisionEvent)).rejects.toBeInstanceOf(
      SatelliteLoginTakenError,
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("throws UnknownSatelliteRoleError for custom role missing in DB", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(
      handleStaffProvisionEvent({
        ...provisionEvent,
        payload: {
          ...provisionEvent.payload,
          satelliteRole: "CHIEF_DOCTOR",
        },
      }),
    ).rejects.toBeInstanceOf(UnknownSatelliteRoleError);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("looks up CLINIC_ADMIN by the code that arrived", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({
      id: "role-admin",
      code: "CLINIC_ADMIN",
      staffKind: "NONE",
    });
    await handleStaffProvisionEvent({
      ...provisionEvent,
      payload: {
        ...provisionEvent.payload,
        satelliteRole: "CLINIC_ADMIN",
      },
    });
    expect(prisma.role.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ code: "CLINIC_ADMIN" }),
      }),
    );
  });

  it("does not create a practitioner for a reception role", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({
      id: "role-reception",
      code: "RECEPTION",
      staffKind: "NONE",
    });
    await handleStaffProvisionEvent({
      ...provisionEvent,
      payload: {
        ...provisionEvent.payload,
        satelliteRole: "RECEPTION",
        fullName: "Rahman Shirinov",
        login: "rahman",
      },
    });
    expect(prisma.user.create).toHaveBeenCalled();
    expect(prisma.practitioner.create).not.toHaveBeenCalled();
    expect(prisma.practitioner.update).not.toHaveBeenCalled();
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
        financeEmployeeId: FIN_EMPLOYEE_ID,
        satelliteKey: "industry_clinic",
        staffCode: "FINEMP1",
        satelliteUserId: "user-1",
      },
    });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { status: "INACTIVE" },
    });
    expect(prisma.practitioner.updateMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      data: { active: false },
    });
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
