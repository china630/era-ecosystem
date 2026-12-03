import { Injectable } from "@nestjs/common";
import {
  AuditChainBreakClassification,
  type Prisma,
} from "@erafinance/database";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

export type AuditChainDiagnosis = {
  organizationId: string;
  total: number;
  compromisedCount: number;
  nullHashCount: number;
  byEntityType: Record<string, number>;
  burstScore: number;
  classification: AuditChainBreakClassification;
  compromisedIdSample: string[];
  report: Record<string, unknown>;
};

@Injectable()
export class AuditChainDiagnosticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async diagnoseOrganization(organizationId: string): Promise<AuditChainDiagnosis> {
    const chain = await this.audit.verifyOrganizationChain(organizationId);
    const compromisedIds = chain.compromisedIds;
    const sample = compromisedIds.slice(0, 24);

    let nullHashCount = 0;
    const byEntityType: Record<string, number> = {};
    let compromisedInBurst = 0;

    if (compromisedIds.length > 0) {
      const rows = await this.prisma.auditLog.findMany({
        where: { id: { in: compromisedIds } },
        select: {
          id: true,
          entityType: true,
          hash: true,
          createdAt: true,
        },
      });
      for (const row of rows) {
        if (!row.hash) nullHashCount += 1;
        byEntityType[row.entityType] = (byEntityType[row.entityType] ?? 0) + 1;
      }

      const orgLogs = await this.prisma.auditLog.findMany({
        where: { organizationId },
        select: { createdAt: true },
      });
      const secCounts = new Map<number, number>();
      for (const log of orgLogs) {
        const sec = Math.floor(log.createdAt.getTime() / 1000);
        secCounts.set(sec, (secCounts.get(sec) ?? 0) + 1);
      }
      const burstSecs = new Set(
        [...secCounts.entries()].filter(([, n]) => n > 1).map(([s]) => s),
      );
      for (const row of rows) {
        const sec = Math.floor(row.createdAt.getTime() / 1000);
        if (burstSecs.has(sec)) compromisedInBurst += 1;
      }
    }

    const burstScore =
      compromisedIds.length === 0
        ? 0
        : compromisedInBurst / compromisedIds.length;

    const classification = this.classify({
      total: chain.total,
      compromisedCount: chain.compromisedCount,
      nullHashCount,
      byEntityType,
      burstScore,
    });

    return {
      organizationId,
      total: chain.total,
      compromisedCount: chain.compromisedCount,
      nullHashCount,
      byEntityType,
      burstScore,
      classification,
      compromisedIdSample: sample,
      report: {
        topEntityTypes: Object.entries(byEntityType)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8),
        compromisedInBurstSeconds: compromisedInBurst,
        failRate: chain.total === 0 ? 0 : chain.compromisedCount / chain.total,
      },
    };
  }

  classify(input: {
    total: number;
    compromisedCount: number;
    nullHashCount: number;
    byEntityType: Record<string, number>;
    burstScore: number;
  }): AuditChainBreakClassification {
    if (input.compromisedCount <= 0) {
      return AuditChainBreakClassification.UNKNOWN;
    }
    if (input.nullHashCount > 0 && input.nullHashCount >= input.compromisedCount * 0.5) {
      return AuditChainBreakClassification.NULL_HASH;
    }
    const failRate = input.total === 0 ? 0 : input.compromisedCount / input.total;
    if (failRate >= 0.85) {
      return AuditChainBreakClassification.SECRET_MISMATCH;
    }
    const top = Object.entries(input.byEntityType).sort((a, b) => b[1] - a[1])[0];
    const topIsSystem =
      !!top &&
      (top[0].startsWith("integration.") ||
        top[0].startsWith("banking.") ||
        top[0] === "billing.notification");
    if (failRate < 0.35 && input.burstScore >= 0.4 && topIsSystem) {
      return AuditChainBreakClassification.CONCURRENT_APPEND_RACE;
    }
    if (input.compromisedCount <= 5 && input.burstScore < 0.2) {
      return AuditChainBreakClassification.PAYLOAD_TAMPER;
    }
    return AuditChainBreakClassification.UNKNOWN;
  }

  async persistHardBlockIncident(
    organizationId: string,
    diagnosis: AuditChainDiagnosis,
    trigger = "AUDIT_CHAIN_CRON",
  ) {
    return this.prisma.organizationSecurityIncident.create({
      data: {
        organizationId,
        trigger,
        totalLogs: diagnosis.total,
        compromisedCount: diagnosis.compromisedCount,
        nullHashCount: diagnosis.nullHashCount,
        byEntityType: diagnosis.byEntityType as Prisma.InputJsonValue,
        burstScore: diagnosis.burstScore,
        classification: diagnosis.classification,
        compromisedIdSample: diagnosis.compromisedIdSample,
        report: diagnosis.report as Prisma.InputJsonValue,
      },
    });
  }
}
