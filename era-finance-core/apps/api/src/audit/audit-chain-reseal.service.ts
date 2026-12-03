import {
  BadRequestException,
  Injectable,
  Logger,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SecurityMode } from "@erafinance/database";
import { lockOrgAuditChainForUpdate } from "../common/db/lock-org-audit-chain";
import { PrismaService } from "../prisma/prisma.service";
import { computeAuditHash } from "./audit-hash";
import { AuditService } from "./audit.service";
import { AuditChainDiagnosticsService } from "./audit-chain-diagnostics.service";

@Injectable()
export class AuditChainResealService {
  private readonly logger = new Logger(AuditChainResealService.name);
  private readonly hashSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly diagnostics: AuditChainDiagnosticsService,
    config: ConfigService,
  ) {
    this.hashSecret =
      config.get<string>("AUDIT_HASH_SECRET")?.trim() || "audit-hash-dev-only";
  }

  /** Recompute tenant chain hashes under current AUDIT_HASH_SECRET. */
  async resealOrganization(organizationId: string): Promise<{
    organizationId: string;
    total: number;
    rewritten: number;
    verifyCompromisedCount: number;
  }> {
    let rewritten = 0;
    let total = 0;
    await this.prisma.$transaction(async (tx) => {
      await lockOrgAuditChainForUpdate(tx, organizationId);
      const logs = await tx.auditLog.findMany({
        where: { organizationId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      total = logs.length;
      let prevHash: string | null = null;
      for (const log of logs) {
        const nextHash = computeAuditHash(
          {
            organizationId: log.organizationId,
            userId: log.userId,
            entityType: log.entityType,
            entityId: log.entityId,
            action: log.action,
            oldValues: log.oldValues,
            newValues: log.newValues,
            changes: log.changes,
            clientIp: log.clientIp,
            userAgent: log.userAgent,
            createdAt: log.createdAt,
            prevHash,
          },
          this.hashSecret,
        );
        if (log.hash !== nextHash) {
          await tx.auditLog.update({
            where: { id: log.id },
            data: { hash: nextHash },
          });
          rewritten += 1;
        }
        prevHash = nextHash;
      }
    });

    const verify = await this.audit.verifyOrganizationChain(organizationId);
    if (verify.compromisedCount > 0) {
      this.logger.error(
        `Reseal left ${verify.compromisedCount} compromised rows for ${organizationId}`,
      );
      throw new BadRequestException({
        code: "AUDIT_RESEAL_VERIFY_FAILED",
        message: `Reseal completed but verify still reports ${verify.compromisedCount} compromised row(s)`,
        compromisedCount: verify.compromisedCount,
      });
    }

    await this.prisma.organizationSecurityIncident.updateMany({
      where: { organizationId, liftedAt: null },
      data: { resealedAt: new Date() },
    });

    await this.audit.appendTenantAuditChainEntry({
      organizationId,
      userId: null,
      entityType: "platform.audit_chain",
      entityId: organizationId,
      action: "RESEAL",
      newValues: { rewritten, total: verify.total },
      changes: { source: "AuditChainResealService.resealOrganization" },
    });

    return {
      organizationId,
      total,
      rewritten,
      verifyCompromisedCount: verify.compromisedCount,
    };
  }

  async liftOrganization(organizationId: string): Promise<{
    organizationId: string;
    mode: SecurityMode;
  }> {
    const verify = await this.audit.verifyOrganizationChain(organizationId);
    if (verify.compromisedCount > 0) {
      throw new BadRequestException({
        code: "AUDIT_LIFT_VERIFY_FAILED",
        message:
          "Cannot lift HARD_BLOCK_PLATFORM while audit chain verify is red. Reseal first.",
        compromisedCount: verify.compromisedCount,
      });
    }

    await this.prisma.organizationSecurityState.upsert({
      where: { organizationId },
      create: { organizationId, mode: SecurityMode.NORMAL },
      update: { mode: SecurityMode.NORMAL },
    });
    await this.prisma.organizationSecurityIncident.updateMany({
      where: { organizationId, liftedAt: null },
      data: { liftedAt: new Date() },
    });

    await this.audit.appendTenantAuditChainEntry({
      organizationId,
      userId: null,
      entityType: "platform.audit_chain",
      entityId: organizationId,
      action: "LIFT_HARD_BLOCK",
      newValues: { mode: SecurityMode.NORMAL },
      changes: { source: "AuditChainResealService.liftOrganization" },
    });

    return { organizationId, mode: SecurityMode.NORMAL };
  }

  async diagnose(organizationId: string) {
    return this.diagnostics.diagnoseOrganization(organizationId);
  }
}
