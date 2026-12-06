import { auditMutation, type SatelliteAuditWriter } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

export const writeSatelliteAudit: SatelliteAuditWriter = async (row) => {
  await prisma.satelliteAuditLog.create({ data: row });
};

export function clientIp(request: { headers: { get(name: string): string | null } }): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? null;
  return request.headers.get("x-real-ip");
}

export async function recordFbAudit(
  ctx: { userId?: string | null; request?: { headers: { get(name: string): string | null } } },
  entityType: string,
  entityId: string,
  action: string,
  changes?: Record<string, unknown>,
): Promise<void> {
  await auditMutation(
    writeSatelliteAudit,
    {
      userId: ctx.userId,
      ipAddress: ctx.request ? clientIp(ctx.request) : null,
    },
    entityType,
    entityId,
    action,
    changes,
  );
}

export async function listAuditLogs(entityType: string, entityId: string, limit = 50) {
  return prisma.satelliteAuditLog.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export function queryAdminAuditLogs(filters: {
  entityType: string;
  entityId?: string;
  action?: string;
  userId?: string;
  createdAt?: { gte?: Date; lte?: Date };
  limit: number;
}) {
  const { entityType, entityId, action, userId, createdAt, limit } = filters;
  return prisma.satelliteAuditLog.findMany({
    where: {
      entityType,
      ...(entityId ? { entityId } : {}),
      ...(action ? { action } : {}),
      ...(userId ? { userId } : {}),
      ...(createdAt?.gte || createdAt?.lte ? { createdAt } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}
