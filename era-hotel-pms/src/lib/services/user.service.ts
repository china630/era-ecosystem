import { runWithSatelliteTenant } from '@era/satellite-kit';
import { bakuDayBounds } from '@era/satellite-kit/time';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth/password';
import {
  ALL_PERMISSIONS,
  effectiveRolePermissions,
  ROLE_CODES,
  type Permission,
} from '@/lib/auth/permissions';
import {
  assertNotReservedIdentity,
  isPlatformSuperAdminUser,
} from '@/lib/auth/platform-super-admin';
import { checkSeatQuota } from '@/lib/licensing/client';
import { requestOrganizationId } from '@/lib/request-organization';
import { clientIp } from '@/lib/satellite-audit';

export async function listUsers() {
  return prisma.user.findMany({
    include: { role: true },
    orderBy: { fullName: 'asc' },
  });
}

export async function createUser(input: {
  login: string;
  fullName: string;
  password: string;
  roleId: string;
  email?: string;
  department?: string;
}) {
  assertNotReservedIdentity({ login: input.login, email: input.email });
  const organizationId = requestOrganizationId();
  const existing = await prisma.user.findFirst({
    where: { organizationId, login: input.login },
  });
  if (existing) throw new Error('Login already exists');

  const role = await prisma.role.findUnique({ where: { id: input.roleId } });
  if (!role) throw new Error('Role not found');

  if (role.code !== ROLE_CODES.FINANCIAL_AUDITOR) {
    const quota = await checkSeatQuota({
      organizationId,
      satelliteType: 'hotel_pms',
    });
    if (!quota.allowed) {
      const err = new Error(quota.message ?? 'Seat quota exceeded');
      (err as Error & { code?: string }).code = 'QUOTA_EXCEEDED';
      throw err;
    }
  }

  const passwordHash = await hashPassword(input.password);
  return prisma.user.create({
    data: {
      organizationId,
      login: input.login,
      fullName: input.fullName,
      passwordHash,
      roleId: input.roleId,
      email: input.email,
      department: input.department,
      status: 'ACTIVE',
    },
    include: { role: true },
  });
}

export async function updateUser(
  id: string,
  input: {
    fullName?: string;
    password?: string;
    roleId?: string;
    email?: string | null;
    department?: string | null;
    status?: 'ACTIVE' | 'DISABLED';
  },
) {
  const existing = await prisma.user.findUnique({
    where: { id },
    include: { role: true },
  });
  if (!existing) throw new Error('User not found');
  if (
    input.email !== undefined &&
    input.email?.trim().toLowerCase() !== existing.email?.trim().toLowerCase()
  ) {
    assertNotReservedIdentity({ email: input.email });
  }
  if (existing.passwordHash === 'sso:no-password' && input.password) {
    throw new Error('Cannot set local password for SSO user');
  }
  if (existing.cpEmploymentId && input.password) {
    throw Object.assign(new Error('Workforce login password is set at provision'), { status: 400 });
  }
  if (
    existing.cpEmploymentId &&
    input.fullName != null &&
    input.fullName !== existing.fullName
  ) {
    throw Object.assign(new Error('Workforce login name is set at provision'), { status: 400 });
  }

  if (input.roleId && input.roleId !== existing.roleId) {
    const role = await prisma.role.findUnique({ where: { id: input.roleId } });
    if (!role) throw new Error('Role not found');
  }

  const data: {
    fullName?: string;
    passwordHash?: string;
    roleId?: string;
    email?: string | null;
    department?: string | null;
    status?: 'ACTIVE' | 'DISABLED';
  } = {};
  if (input.fullName != null) data.fullName = input.fullName;
  if (input.roleId != null) data.roleId = input.roleId;
  if (input.email !== undefined) data.email = input.email;
  if (input.department !== undefined) data.department = input.department;
  if (input.status != null) data.status = input.status;
  if (input.password && input.password.length >= 6) {
    data.passwordHash = await hashPassword(input.password);
  }

  return prisma.user.update({
    where: { id },
    data,
    include: { role: true },
  });
}

export async function listUserLogins(opts: { q?: string; from?: string; to?: string; limit?: number } = {}) {
  let from = opts.from?.trim();
  let to = opts.to?.trim();
  if (from && to && from > to) {
    const swap = from;
    from = to;
    to = swap;
  }
  const createdAt: { gte?: Date; lt?: Date } = {};
  if (from) createdAt.gte = bakuDayBounds(from).start;
  if (to) createdAt.lt = bakuDayBounds(to).end;
  const q = opts.q?.trim();
  return prisma.userLogin.findMany({
    where: {
      ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
      ...(q
        ? {
            OR: [
              { login: { contains: q, mode: 'insensitive' } },
              { user: { fullName: { contains: q, mode: 'insensitive' } } },
              { ipAddress: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: opts.limit ?? 200,
    include: { user: { select: { fullName: true, login: true } } },
  });
}

export async function recordUserLogin(
  user: { id: string; organizationId: string; login: string },
  request: { headers: { get(name: string): string | null } },
) {
  await runWithSatelliteTenant({ organizationId: user.organizationId }, async () => {
    try {
      await prisma.userLogin.create({
        data: {
          organizationId: user.organizationId,
          userId: user.id,
          login: user.login,
          ipAddress: clientIp(request),
          userAgent: request.headers.get('user-agent'),
        },
      });
    } catch {
      // Sign-in continues when the login journal is not migrated yet.
    }
  });
}

export function userPermissions(user: {
  email?: string | null;
  login: string;
  role: { code: string; permissionsJson: string };
  sso?: boolean;
  ssoSource?: string | null;
  financeRole?: string | null;
}): Permission[] {
  if (isPlatformSuperAdminUser(user)) {
    return [...ALL_PERMISSIONS];
  }
  return effectiveRolePermissions(user.role.code, user.role.permissionsJson);
}
