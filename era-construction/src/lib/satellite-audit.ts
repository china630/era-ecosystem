import { auditMutation, type SatelliteAuditWriter } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";

export const writeSatelliteAudit: SatelliteAuditWriter = async (row) => {
  await prisma.satelliteAuditLog.create({
    data: { ...row, organizationId: requestOrganizationId() },
  });
};

type HeaderBag = { get(name: string): string | null };

export function clientIp(source: HeaderBag | { headers: HeaderBag }): string | null {
  const headers: HeaderBag = "headers" in source ? source.headers : source;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() ?? null;
  return headers.get("x-real-ip");
}

export async function recordAudit(
  ctx: {
    userId?: string | null;
    request?: { get(name: string): string | null } | { headers: { get(name: string): string | null } };
  },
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
