import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { OrgOperatingMode } from "@era365/database";
import { StructureService } from "./structure.service";

describe("CP-STRUCTURE negative paths", () => {
  const orgId = "00000000-0000-4000-8000-000000000001";
  const userId = "00000000-0000-4000-8000-0000000000u1";
  const moduleRef = { get: jest.fn().mockReturnValue(undefined) };

  it("assertOwner rejects when access control denies", async () => {
    const access = {
      assertOwnerForBilling: jest
        .fn()
        .mockRejectedValue(
          new ForbiddenException({ code: "BILLING_OWNER_ONLY" }),
        ),
    };
    const prisma = {};
    const svc = new StructureService(
      prisma as never,
      access as never,
      moduleRef as never,
    );
    await expect(svc.assertOwner(userId, orgId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("assertMember rejects missing membership", async () => {
    const prisma = {
      organizationMembership: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    };
    const svc = new StructureService(
      prisma as never,
      { assertOwnerForBilling: jest.fn() } as never,
      moduleRef as never,
    );
    await expect(svc.assertMember(userId, orgId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("updateOutlet rejects foreign outlet", async () => {
    const access = {
      assertOwnerForBilling: jest.fn().mockResolvedValue(undefined),
    };
    const prisma = {
      commercialOutlet: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    const svc = new StructureService(
      prisma as never,
      access as never,
      moduleRef as never,
    );
    await expect(
      svc.updateOutlet(userId, orgId, "00000000-0000-4000-8000-0000000000o1", {
        name: "x",
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("createDepartment rejects non-owner", async () => {
    const access = {
      assertOwnerForBilling: jest
        .fn()
        .mockRejectedValue(
          new ForbiddenException({ code: "BILLING_OWNER_ONLY" }),
        ),
    };
    const svc = new StructureService(
      {} as never,
      access as never,
      moduleRef as never,
    );
    await expect(
      svc.createDepartment(userId, orgId, { name: "Clinic" }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("createDepartment rejects when active org is DEPARTMENT", async () => {
    const access = {
      assertOwnerForBilling: jest.fn().mockResolvedValue(undefined),
    };
    const prisma = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: orgId,
          operatingMode: OrgOperatingMode.DEPARTMENT,
        }),
      },
    };
    const svc = new StructureService(
      prisma as never,
      access as never,
      moduleRef as never,
    );
    await expect(
      svc.createDepartment(userId, orgId, { name: "Clinic" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("createDepartment happy path calls OrgDepartmentsService", async () => {
    const access = {
      assertOwnerForBilling: jest.fn().mockResolvedValue(undefined),
    };
    const prisma = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: orgId,
          operatingMode: OrgOperatingMode.STANDALONE,
        }),
      },
    };
    const created = {
      id: "dept-1",
      name: "Clinic",
      operatingMode: "DEPARTMENT",
      parentOrgId: orgId,
      fiscalRouting: "PARENT",
      revenueRouting: "PARENT",
      publicOrgNumber: 42,
      createdAt: new Date(),
    };
    const departments = {
      createUnderParent: jest.fn().mockResolvedValue(created),
    };
    const ref = { get: jest.fn().mockReturnValue(departments) };
    const svc = new StructureService(
      prisma as never,
      access as never,
      ref as never,
    );
    const r = await svc.createDepartment(userId, orgId, { name: "Clinic" });
    expect(r).toEqual(created);
    expect(departments.createUnderParent).toHaveBeenCalledWith(
      orgId,
      { name: "Clinic" },
      { actorUserId: userId },
    );
  });
});
