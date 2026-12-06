import { prisma } from "@/lib/prisma";
import { assertNotReservedIdentity } from "@era/satellite-kit/auth/platform-super-admin";

/** Tenant writes must not claim a platform super-admin allow-list identity. */
export function rejectReservedTenantIdentity(input: {
  login?: string | null;
  email?: string | null;
}): void {
  assertNotReservedIdentity(input);
}

export function listUsersForOrganization(organizationId: string) {
  return prisma.user.findMany({
    where: { organizationId },
    orderBy: { login: "asc" },
    select: {
      id: true,
      login: true,
      fullName: true,
      status: true,
      role: { select: { code: true } },
    },
  });
}

export function findRoleByOrganizationAndCode(
  organizationId: string,
  roleCode: string,
) {
  return prisma.role.findFirst({ where: { organizationId, code: roleCode } });
}

export function findUserForRoleAssign(userId: string, organizationId: string) {
  return prisma.user.findFirst({
    where: { id: userId, organizationId },
    include: { role: { select: { code: true } } },
  });
}

export function assignUserRole(userId: string, roleId: string) {
  return prisma.user.update({
    where: { id: userId },
    data: { roleId },
  });
}
