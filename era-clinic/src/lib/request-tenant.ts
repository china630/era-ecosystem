import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";

const DEFAULT_CODE = "default";

/**
 * Tenant for the current request ALS org. Never falls back to oldest Tenant
 * (Nafta poison on SHARED). Creates a minimal row when missing.
 */
export async function requireRequestTenant() {
  const organizationId = requestOrganizationId();
  const existing = await prisma.tenant.findFirst({
    where: { organizationId, code: DEFAULT_CODE },
  });
  if (existing) return existing;
  const anyForOrg = await prisma.tenant.findFirst({
    where: { organizationId },
    orderBy: { createdAt: "asc" },
  });
  if (anyForOrg) return anyForOrg;
  return prisma.tenant.create({
    data: {
      organizationId,
      code: DEFAULT_CODE,
      name: "Clinic",
    },
  });
}
