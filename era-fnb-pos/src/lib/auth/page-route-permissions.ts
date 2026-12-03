import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";

/**
 * Coarse pathname → screen permission(s) for page middleware (any-of).
 * APIs stay on api:/admin: keys. Fail-closed: unknown paths must not return null.
 */
export function routePermissions(pathname: string): Permission[] | null {
  if (
    pathname === "/admin/access" ||
    pathname.startsWith("/admin/access/")
  ) {
    return [PERMISSIONS.SCREEN_ADMIN_ACCESS];
  }
  if (pathname === "/admin/menu" || pathname.startsWith("/admin/menu/")) {
    return [PERMISSIONS.SCREEN_ADMIN_MENU];
  }
  if (pathname === "/admin/tables" || pathname.startsWith("/admin/tables/")) {
    return [PERMISSIONS.SCREEN_ADMIN_TABLES];
  }
  if (
    pathname === "/admin/daily-menu" ||
    pathname.startsWith("/admin/daily-menu/")
  ) {
    return [PERMISSIONS.SCREEN_ADMIN_DAILY_MENU];
  }
  if (pathname === "/admin/buffet" || pathname.startsWith("/admin/buffet/")) {
    return [PERMISSIONS.SCREEN_ADMIN_BUFFET];
  }
  if (pathname === "/admin/import" || pathname.startsWith("/admin/import/")) {
    return [PERMISSIONS.SCREEN_ADMIN_IMPORT];
  }
  if (
    pathname === "/admin/settings" ||
    pathname.startsWith("/admin/settings/")
  ) {
    return [PERMISSIONS.SCREEN_ADMIN_SETTINGS];
  }
  if (pathname === "/admin/audit" || pathname.startsWith("/admin/audit/")) {
    return [PERMISSIONS.SCREEN_ADMIN_AUDIT];
  }
  if (pathname === "/admin/links" || pathname.startsWith("/admin/links/")) {
    return [PERMISSIONS.SCREEN_ADMIN_LINKS];
  }
  if (pathname === "/admin/limits" || pathname.startsWith("/admin/limits/")) {
    return [PERMISSIONS.SCREEN_ADMIN_LIMITS];
  }
  if (
    pathname === "/admin/integration" ||
    pathname.startsWith("/admin/integration/")
  ) {
    return [PERMISSIONS.SCREEN_ADMIN_INTEGRATION];
  }
  if (
    pathname === "/admin/roster" ||
    pathname.startsWith("/admin/roster/") ||
    pathname === "/admin/cedvel" ||
    pathname.startsWith("/admin/cedvel/")
  ) {
    return [PERMISSIONS.SCREEN_ADMIN_ROSTER];
  }
  if (
    pathname === "/admin/fiscal-status" ||
    pathname.startsWith("/admin/fiscal-status/")
  ) {
    return [PERMISSIONS.SCREEN_SALES];
  }
  if (pathname.startsWith("/admin")) {
    return [PERMISSIONS.SCREEN_ADMIN_SETTINGS];
  }
  if (pathname === "/floor" || pathname.startsWith("/floor/")) {
    return [PERMISSIONS.SCREEN_FLOOR];
  }
  if (pathname === "/orders" || pathname.startsWith("/orders/")) {
    return [PERMISSIONS.SCREEN_ORDERS];
  }
  if (pathname === "/sales" || pathname.startsWith("/sales/")) {
    return [PERMISSIONS.SCREEN_SALES];
  }
  if (pathname === "/reports" || pathname.startsWith("/reports/")) {
    return [PERMISSIONS.SCREEN_SALES, PERMISSIONS.SCREEN_EXECUTIVE];
  }
  if (pathname.startsWith("/print/")) {
    return [PERMISSIONS.SCREEN_ORDERS, PERMISSIONS.SCREEN_FLOOR];
  }
  if (
    pathname === "/kds" ||
    pathname.startsWith("/kds/") ||
    pathname === "/garson" ||
    pathname.startsWith("/garson/")
  ) {
    return [PERMISSIONS.SCREEN_KDS];
  }
  if (pathname === "/calendar" || pathname.startsWith("/calendar/")) {
    return [PERMISSIONS.SCREEN_CALENDAR];
  }
  if (pathname === "/executive" || pathname.startsWith("/executive/")) {
    return [PERMISSIONS.SCREEN_EXECUTIVE];
  }
  if (pathname === "/select-outlet" || pathname.startsWith("/select-outlet/")) {
    return [PERMISSIONS.SCREEN_HOME, PERMISSIONS.OUTLET_BIND, PERMISSIONS.SCREEN_FLOOR];
  }
  if (pathname === "/" || pathname === "") {
    return [PERMISSIONS.SCREEN_HOME];
  }
  return null;
}

export const PUBLIC_STAFF_PAGE_PREFIXES = [
  "/login",
  "/pin",
  "/m",
  "/sso/callback",
  "/help",
] as const;

export function isPublicStaffPage(pathname: string): boolean {
  return PUBLIC_STAFF_PAGE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}
