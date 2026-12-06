import { auditMutation, type SatelliteAuditWriter } from '@era/satellite-kit';
import { prisma } from '@/lib/prisma';

export const writeSatelliteAudit: SatelliteAuditWriter = async (row) => {
  await prisma.satelliteAuditLog.create({ data: row });
};

export function clientIp(request: { headers: { get(name: string): string | null } }): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() ?? null;
  return request.headers.get('x-real-ip');
}

export async function recordHotelAudit(
  ctx: { userId?: string | null; request?: { headers: { get(name: string): string | null } } },
  entityType: string,
  entityId: string,
  action: string,
  changes?: Record<string, unknown>,
): Promise<void> {
  await auditMutation(writeSatelliteAudit, {
    userId: ctx.userId,
    ipAddress: ctx.request ? clientIp(ctx.request) : null,
  }, entityType, entityId, action, changes);
}

export type AuditListFilters = {
  /** Omit or pass HTTP_MUTATION for org-wide Layer A list. */
  entityType?: string;
  entityId?: string;
  action?: string;
  userId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  limit?: number;
};

export async function listAuditLogs(filters: AuditListFilters) {
  const where: {
    entityType?: string;
    entityId?: string;
    action?: string;
    userId?: string;
    createdAt?: { gte?: Date; lte?: Date };
  } = {};

  if (filters.entityType) where.entityType = filters.entityType;
  if (filters.entityId) where.entityId = filters.entityId;
  if (filters.action) where.action = filters.action;
  if (filters.userId) where.userId = filters.userId;
  if (filters.dateFrom || filters.dateTo) {
    where.createdAt = {};
    if (filters.dateFrom) where.createdAt.gte = filters.dateFrom;
    if (filters.dateTo) where.createdAt.lte = filters.dateTo;
  }

  return prisma.satelliteAuditLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: filters.limit ?? 50,
  });
}
