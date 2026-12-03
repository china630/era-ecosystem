import { verifyPassword } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { permissionsForUser } from "@/lib/auth/clinic-permission.service";

export type LisStaffVerifyResult =
  | {
      ok: true;
      userId: string;
      displayName: string;
      permissions: string[];
      verifiedOffline: false;
    }
  | { ok: false; error: string };

/** Connector staff PIN = local user login password (workforce provision PIN). */
export async function verifyLisStaffPin(params: {
  organizationId: string;
  staffLogin: string;
  pin: string;
}): Promise<LisStaffVerifyResult> {
  const login = params.staffLogin.trim();
  if (!login || !params.pin) return { ok: false, error: "Invalid credentials" };
  const user = await prisma.user.findFirst({
    where: {
      organizationId: params.organizationId,
      login: { equals: login, mode: "insensitive" },
      status: "ACTIVE",
    },
  });
  if (!user) return { ok: false, error: "Invalid credentials" };
  if (user.passwordHash === "sso:no-password") {
    return { ok: false, error: "SSO accounts cannot verify PIN on connector" };
  }
  const ok = await verifyPassword(params.pin, user.passwordHash);
  if (!ok) return { ok: false, error: "Invalid credentials" };
  const permissions = await permissionsForUser(user.id);
  return {
    ok: true,
    userId: user.id,
    displayName: user.fullName,
    permissions,
    verifiedOffline: false,
  };
}
