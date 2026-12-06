import type { NextRequest } from "next/server";
import {
  createSatelliteStaffMiddleware,
  redirectNoStore,
  staffAccessDeniedRedirect,
} from "@era/satellite-kit/auth/middleware-edge";
import {
  isPublicStaffPage,
  routePermissions,
} from "@/lib/auth/page-route-permissions";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { LOGIN_CHOICE_COOKIE, LOGIN_CHOICE_PASSWORD } from "@/lib/auth/login-choice";
import { OUTLET_COOKIE } from "@/lib/outlet-session";

const TERMINAL_COOKIE = "era_fnb_terminal";

function openPinPad(request: NextRequest): boolean {
  if (!request.cookies.get(TERMINAL_COOKIE)?.value) return false;
  return request.cookies.get(LOGIN_CHOICE_COOKIE)?.value !== LOGIN_CHOICE_PASSWORD;
}

function needsOutletGate(request: NextRequest, pathname: string): boolean {
  if (isPublicStaffPage(pathname)) return false;
  if (pathname === "/select-outlet" || pathname.startsWith("/select-outlet/")) return false;
  if (pathname.startsWith("/api/")) return false;
  if (request.cookies.get(OUTLET_COOKIE)?.value?.trim()) return false;
  // PIN sessions bind outlet on /api/auth/pin; terminal cookie is not the ops cookie.
  return true;
}

const staffGate = createSatelliteStaffMiddleware<NextRequest>({
  satelliteKey: "industry_fnb_pos",
  publicApiPrefixes: [
    "/api/integration/staff-provision",
    // Route checks POS_BRIDGE_SECRET itself.
    "/api/integration/settlement-confirmed",
    // Hotel night audit polls this with X-Pos-Bridge-Secret; the route checks the secret.
    "/api/internal/v1/shifts/open",
    "/api/public/menu",
    "/api/auth/pin",
    "/api/auth/terminal",
  ],
  isPublicPage: isPublicStaffPage,
  loginPaths: ["/login", "/pin"],
  loginRedirectPath: (request) => (openPinPad(request) ? "/pin" : "/login"),
  authorizePage: ({ request, pathname, session }) => {
    if (session && needsOutletGate(request, pathname) && session.pin !== true) {
      const pick = request.nextUrl.clone();
      pick.pathname = "/select-outlet";
      pick.search = "";
      return redirectNoStore(pick);
    }
    const required = routePermissions(pathname);
    const sessionView = {
      login: session.login,
      email: session.email,
      role: session.role,
      permissions: session.permissions,
      isOwner: session.isOwner,
      pin: session.pin,
      sso: session.sso,
      ssoSource: session.ssoSource,
      financeRole: session.financeRole,
    };
    if (required && required.some((p) => sessionHasFnbPermission(sessionView, p))) {
      return null;
    }
    if (session.pin) {
      const floor = request.nextUrl.clone();
      floor.pathname = "/floor";
      floor.search = "";
      return redirectNoStore(floor);
    }
    return staffAccessDeniedRedirect(request);
  },
});

export async function middleware(request: NextRequest): Promise<Response> {
  const res = await staffGate(request);
  // An explicit PIN visit undoes the password choice for the next redirect.
  if (request.nextUrl.pathname === "/pin" && request.cookies.get(LOGIN_CHOICE_COOKIE)) {
    res.headers.append(
      "Set-Cookie",
      `${LOGIN_CHOICE_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
