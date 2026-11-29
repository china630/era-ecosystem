import { prisma } from "@/lib/prisma";

/**
 * Ensure CRM Tenant row exists for the SSO/ticket organization.
 * Leads and outlets hang off organizationId; Tenant is the org appliance row.
 */
export async function ensureCrmTenant(organizationId: string, nameHint?: string) {
  const orgId = organizationId.trim();
  if (!orgId) throw new Error("organizationId required");
  const existing = await prisma.tenant.findFirst({
    where: { organizationId: orgId, code: "default" },
  });
  if (existing) return existing;
  const any = await prisma.tenant.findFirst({
    where: { organizationId: orgId },
    orderBy: { createdAt: "asc" },
  });
  if (any) return any;
  return prisma.tenant.create({
    data: {
      organizationId: orgId,
      code: "default",
      name: nameHint?.trim() || "CRM",
    },
  });
}
