import { hashPassword } from "@era/satellite-kit";
import { assertNotReservedIdentity } from "@era/satellite-kit/auth/platform-super-admin";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-crm-roles";

export async function listOrgUsers(organizationId: string) {
  return prisma.user.findMany({
    where: { organizationId },
    orderBy: { login: "asc" },
    select: {
      id: true,
      login: true,
      fullName: true,
      status: true,
      isCrossSystem: true,
      cpEmploymentId: true,
      positionTitle: true,
      lastLoginAt: true,
      role: { select: { id: true, code: true, name: true } },
    },
  });
}

export async function findOrgRoleByCode(organizationId: string, code: string) {
  return prisma.role.findFirst({ where: { organizationId, code } });
}

export async function findOrgRoleById(organizationId: string, roleId: string) {
  return prisma.role.findFirst({ where: { id: roleId, organizationId } });
}

export async function findOrgUserWithRole(
  userId: string,
  organizationId: string,
) {
  return prisma.user.findFirst({
    where: { id: userId, organizationId },
    include: { role: { select: { id: true, code: true, name: true } } },
  });
}

export async function assignUserRole(userId: string, roleId: string) {
  await prisma.user.update({ where: { id: userId }, data: { roleId } });
}

export async function createOrgUser(input: {
  organizationId: string;
  login: string;
  fullName: string;
  password: string;
  roleId: string;
  email?: string;
}) {
  assertNotReservedIdentity({ login: input.login, email: input.email });
  await ensureSystemRoles(prisma, input.organizationId);
  const login = input.login.trim().toLowerCase();
  const existing = await prisma.user.findFirst({
    where: { organizationId: input.organizationId, login },
  });
  if (existing) {
    const err = new Error("Login already exists");
    (err as Error & { code?: string }).code = "LOGIN_TAKEN";
    throw err;
  }
  const role = await findOrgRoleById(input.organizationId, input.roleId);
  if (!role) {
    throw new Error("Role not found");
  }
  const passwordHash = await hashPassword(input.password);
  return prisma.user.create({
    data: {
      organizationId: input.organizationId,
      login,
      fullName: input.fullName.trim(),
      passwordHash,
      roleId: role.id,
      email: input.email?.trim() || null,
      status: "ACTIVE",
      isCrossSystem: false,
    },
    include: { role: { select: { id: true, code: true, name: true } } },
  });
}

export async function updateOrgUser(
  organizationId: string,
  userId: string,
  input: {
    fullName?: string;
    password?: string;
    roleId?: string;
    status?: "ACTIVE" | "DISABLED";
  },
) {
  const existing = await findOrgUserWithRole(userId, organizationId);
  if (!existing) return null;

  if (existing.passwordHash === "sso:no-password" && input.password) {
    throw Object.assign(new Error("Cannot set local password for SSO user"), {
      status: 400,
    });
  }
  if (existing.cpEmploymentId && input.password) {
    throw Object.assign(
      new Error("Workforce login password is set at provision"),
      { status: 400 },
    );
  }
  if (
    existing.cpEmploymentId &&
    input.fullName != null &&
    input.fullName !== existing.fullName
  ) {
    throw Object.assign(
      new Error("Workforce login name is set at provision"),
      { status: 400 },
    );
  }

  if (input.roleId && input.roleId !== existing.roleId) {
    const role = await findOrgRoleById(organizationId, input.roleId);
    if (!role) throw new Error("Role not found");
  }

  const data: {
    fullName?: string;
    passwordHash?: string;
    roleId?: string;
    status?: string;
  } = {};
  if (input.fullName != null && !existing.cpEmploymentId) {
    data.fullName = input.fullName.trim();
  }
  if (input.roleId != null) data.roleId = input.roleId;
  if (input.status != null) data.status = input.status;
  if (input.password && input.password.length >= 6) {
    data.passwordHash = await hashPassword(input.password);
  }

  return prisma.user.update({
    where: { id: userId },
    data,
    include: { role: { select: { id: true, code: true, name: true } } },
  });
}
