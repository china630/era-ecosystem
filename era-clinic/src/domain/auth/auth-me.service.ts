import { prisma } from "@/lib/prisma";
import { requireRequestTenant } from "@/lib/request-tenant";

export async function findSessionUserWithRole(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: { role: true },
  });
}

export async function findDefaultTenantCheckInSettings() {
  const tenant = await requireRequestTenant();
  return {
    name: tenant.name,
    checkInRequiresQr: tenant.checkInRequiresQr,
    procedureCheckInMode: tenant.procedureCheckInMode,
  };
}
