import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { UserRole } from "@era365/database";
import { PrismaService } from "../prisma/prisma.service";
import {
  OrgOperatingModeDto,
  OrgRoutingDto,
} from "./dto/set-operating-mode.dto";
import { OrgOperatingModeService } from "./org-operating-mode.service";
import { CreateDepartmentOrgDto } from "./dto/create-department-org.dto";
import { allocatePublicOrgNumber } from "../organization/public-org-number";

export type DepartmentOrgView = {
  id: string;
  name: string;
  operatingMode: string;
  parentOrgId: string | null;
  fiscalRouting: string;
  revenueRouting: string;
  publicOrgNumber: number;
  createdAt: Date;
};

@Injectable()
export class OrgDepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly operatingMode: OrgOperatingModeService,
  ) {}

  async listForParent(parentOrgId: string): Promise<DepartmentOrgView[]> {
    const parent = await this.prisma.organization.findUnique({
      where: { id: parentOrgId },
      select: { id: true },
    });
    if (!parent) throw new NotFoundException("Parent organization not found");

    const rows = await this.prisma.organization.findMany({
      where: { parentOrgId },
      select: {
        id: true,
        name: true,
        operatingMode: true,
        parentOrgId: true,
        fiscalRouting: true,
        revenueRouting: true,
        publicOrgNumber: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    });
    return rows;
  }

  /**
   * Create a child DEPARTMENT under a STANDALONE parent.
   * Upserts OWNER membership for parent.ownerId and optional actorUserId
   * so the owner switcher sees the new dept.
   */
  async createUnderParent(
    parentOrgId: string,
    dto: CreateDepartmentOrgDto,
    opts?: { actorUserId?: string | null },
  ): Promise<DepartmentOrgView> {
    const parent = await this.prisma.organization.findUnique({
      where: { id: parentOrgId },
      select: {
        id: true,
        operatingMode: true,
        ownerId: true,
        deploymentTopology: true,
      },
    });
    if (!parent) throw new NotFoundException("Parent organization not found");
    if (parent.operatingMode === "DEPARTMENT") {
      throw new BadRequestException("Parent cannot be a department org");
    }

    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException("Department name is required");
    }

    const publicOrgNumber = await allocatePublicOrgNumber(this.prisma);

    const org = await this.prisma.organization.create({
      data: {
        name,
        ownerId: parent.ownerId,
        operatingMode: "STANDALONE",
        deploymentTopology: parent.deploymentTopology,
        fiscalRouting: "OWN",
        revenueRouting: "OWN",
        publicOrgNumber,
      },
      select: {
        id: true,
        name: true,
        operatingMode: true,
        parentOrgId: true,
        publicOrgNumber: true,
        createdAt: true,
      },
    });

    await this.operatingMode.set(org.id, {
      mode: OrgOperatingModeDto.DEPARTMENT,
      parentOrgId,
      fiscalRouting: OrgRoutingDto.PARENT,
      revenueRouting: OrgRoutingDto.PARENT,
    });

    await this.prisma.organizationProfile.upsert({
      where: { organizationId: org.id },
      create: {
        organizationId: org.id,
        tradeName: name,
        nameEn: name,
      },
      update: {
        tradeName: name,
        nameEn: name,
      },
    });

    const memberIds = new Set<string>();
    if (parent.ownerId) memberIds.add(parent.ownerId);
    if (opts?.actorUserId) memberIds.add(opts.actorUserId);
    for (const userId of memberIds) {
      await this.prisma.organizationMembership.upsert({
        where: {
          userId_organizationId: { userId, organizationId: org.id },
        },
        create: {
          userId,
          organizationId: org.id,
          role: UserRole.OWNER,
          isHome: false,
        },
        update: {
          deletedAt: null,
          role: UserRole.OWNER,
        },
      });
    }

    const updated = await this.prisma.organization.findUniqueOrThrow({
      where: { id: org.id },
      select: {
        id: true,
        name: true,
        operatingMode: true,
        parentOrgId: true,
        fiscalRouting: true,
        revenueRouting: true,
        publicOrgNumber: true,
        createdAt: true,
      },
    });
    return updated;
  }
}
