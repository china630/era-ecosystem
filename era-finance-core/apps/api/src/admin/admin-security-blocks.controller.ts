import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { SecurityMode } from "@erafinance/database";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { SuperAdminGuard } from "../auth/guards/super-admin.guard";
import { AuditChainDiagnosticsService } from "../audit/audit-chain-diagnostics.service";
import { AuditChainResealService } from "../audit/audit-chain-reseal.service";
import { PrismaService } from "../prisma/prisma.service";
import { runWithTenantContextAsync } from "../prisma/tenant-context";

@ApiTags("admin-security-blocks")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, SuperAdminGuard)
@Controller("admin/security-blocks")
export class AdminSecurityBlocksController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly diagnostics: AuditChainDiagnosticsService,
    private readonly reseal: AuditChainResealService,
  ) {}

  @Get()
  @ApiOperation({ summary: "List orgs in HARD_BLOCK_PLATFORM + latest incident" })
  async list() {
    const states = await this.prisma.organizationSecurityState.findMany({
      where: { mode: SecurityMode.HARD_BLOCK_PLATFORM },
      include: {
        organization: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    const items = [];
    for (const state of states) {
      const incident = await this.prisma.organizationSecurityIncident.findFirst({
        where: { organizationId: state.organizationId },
        orderBy: { blockedAt: "desc" },
      });
      items.push({
        organizationId: state.organizationId,
        name: state.organization.name,
        mode: state.mode,
        updatedAt: state.updatedAt,
        incident,
      });
    }
    return { items };
  }

  @Get(":organizationId")
  @ApiOperation({ summary: "Latest incident + live diagnose for one org" })
  async one(@Param("organizationId", ParseUUIDPipe) organizationId: string) {
    const org = await this.prisma.organization.findFirst({
      where: { id: organizationId },
      select: { id: true, name: true },
    });
    if (!org) throw new NotFoundException("Organization not found");
    const state = await this.prisma.organizationSecurityState.findUnique({
      where: { organizationId },
    });
    const incident = await this.prisma.organizationSecurityIncident.findFirst({
      where: { organizationId },
      orderBy: { blockedAt: "desc" },
    });
    const diagnosis = await runWithTenantContextAsync(
      { organizationId, skipTenantFilter: false },
      () => this.diagnostics.diagnoseOrganization(organizationId),
    );
    return { organization: org, state, incident, diagnosis };
  }

  @Post(":organizationId/diagnose")
  @ApiOperation({ summary: "Re-run audit-chain diagnosis (no lift)" })
  async diagnose(@Param("organizationId", ParseUUIDPipe) organizationId: string) {
    return runWithTenantContextAsync(
      { organizationId, skipTenantFilter: false },
      () => this.diagnostics.diagnoseOrganization(organizationId),
    );
  }

  @Post(":organizationId/reseal")
  @ApiOperation({ summary: "Reseal audit hash chain under current secret" })
  async resealOrg(@Param("organizationId", ParseUUIDPipe) organizationId: string) {
    return runWithTenantContextAsync(
      { organizationId, skipTenantFilter: false },
      () => this.reseal.resealOrganization(organizationId),
    );
  }

  @Post(":organizationId/lift")
  @ApiOperation({
    summary: "Lift HARD_BLOCK_PLATFORM only when verify is green",
  })
  async lift(@Param("organizationId", ParseUUIDPipe) organizationId: string) {
    return runWithTenantContextAsync(
      { organizationId, skipTenantFilter: false },
      () => this.reseal.liftOrganization(organizationId),
    );
  }
}
