import { isPlatformSuperAdminEdge } from "@/lib/auth/platform-super-admin-edge";
import {
  ALL_PERMISSIONS,
  coerceHotelPermission,
  type Permission,
} from "@/lib/auth/permissions";

export type HotelPermissionSession = {
  login: string;
  email?: string;
  role: string;
  permissions?: string[];
  isOwner?: boolean;
  sso?: boolean;
  ssoSource?: string | null;
  financeRole?: string | null;
};

/**
 * Platform super-admin + OrgOwner (BUSINESS_OWNER / isOwner) bypass.
 * Hotel_Admin does NOT bypass — matrix applies.
 * Edge-safe (no Prisma / no @era/satellite-kit barrel).
 */
export function hasHotelPermissionBypass(
  session: HotelPermissionSession,
): boolean {
  if (session.isOwner === true) return true;
  if (session.role === "BUSINESS_OWNER") return true;
  return isPlatformSuperAdminEdge(session);
}

export function resolveSessionPermissions(
  session: HotelPermissionSession,
): Permission[] {
  if (hasHotelPermissionBypass(session)) {
    return [...ALL_PERMISSIONS];
  }
  if (!session.permissions?.length) return [];
  // Dual-read JWT snapshot: legacy alias → fleet-canon until refresh.
  const out: Permission[] = [];
  const seen = new Set<string>();
  for (const raw of session.permissions) {
    const n = coerceHotelPermission(String(raw));
    if (n && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

export function sessionHasHotelPermission(
  session: HotelPermissionSession,
  permission: Permission,
): boolean {
  if (hasHotelPermissionBypass(session)) return true;
  return resolveSessionPermissions(session).includes(permission);
}
