jest.mock("@/lib/prisma", () => ({ prisma: {} }));

jest.mock("@era/satellite-kit", () => {
  class IndustryModuleInactiveError extends Error {}
  return {
    IndustryModuleInactiveError,
    requireSatelliteModule: jest.fn(async () => undefined),
    readSatelliteStaffSession: jest.fn(async () => null),
  };
});

const headerValues: Record<string, string | null> = {};
jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({ get: () => undefined })),
  headers: jest.fn(async () => ({ get: (name: string) => headerValues[name] ?? null })),
}));

import { readSatelliteStaffSession } from "@era/satellite-kit";
import {
  PERMISSIONS,
  ROLE_CODES,
  ROLE_TEMPLATES,
  PERMISSION_CATALOG_VERSION,
  type Permission,
} from "@/lib/auth/permissions";
import { assertApiRouteGrant, assertPermission, PermissionDeniedError } from "@/lib/auth/require";

function staffAs(
  roleCode: string,
  permissions: readonly string[] = ROLE_TEMPLATES[roleCode as keyof typeof ROLE_TEMPLATES],
) {
  (readSatelliteStaffSession as jest.Mock).mockResolvedValue({
    session: { sub: "u-1", login: "staff", role: roleCode, fullName: "Staff", organizationId: "org-1" },
    user: {
      organizationId: "org-1",
      active: true,
      login: "staff",
      email: null,
      role: {
        code: roleCode,
        permissionsJson: JSON.stringify(permissions),
        permissionCatalogVersion: PERMISSION_CATALOG_VERSION,
      },
    },
  });
}

const session = (permissions: readonly Permission[], role = "CUSTOM_ROLE") => ({
  login: "staff",
  email: "staff@example.az",
  role,
  permissions: [...permissions],
});

describe("CRM doors (CRM-RBAC-01)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(headerValues)) delete headerValues[k];
  });

  it("assign, import and pipeline stay on the sales lead; agent, field rep and CP members do not get them", () => {
    for (const code of [
      ROLE_CODES.SALES_AGENT,
      ROLE_CODES.FIELD_REP,
      ROLE_CODES.PLATFORM_MEMBER,
      ROLE_CODES.SATELLITE_OPERATOR,
    ]) {
      expect(ROLE_TEMPLATES[code]).not.toContain(PERMISSIONS.LEADS_ASSIGN);
      expect(ROLE_TEMPLATES[code]).not.toContain(PERMISSIONS.ADMIN_IMPORT);
      expect(ROLE_TEMPLATES[code]).not.toContain(PERMISSIONS.ADMIN_PIPELINE);
      expect(ROLE_TEMPLATES[code]).toContain(PERMISSIONS.LEADS_WRITE);
    }
    expect(ROLE_TEMPLATES[ROLE_CODES.SALES_LEAD]).toContain(PERMISSIONS.LEADS_ASSIGN);
  });

  it("agent assign → 403 from the API door", () => {
    const agent = session(ROLE_TEMPLATES[ROLE_CODES.SALES_AGENT]);
    expect(() => assertApiRouteGrant(agent, "/api/leads/l1/assign", "PATCH")).toThrow(
      expect.objectContaining({ name: "PermissionDeniedError", status: 403 }),
    );
    expect(() => assertPermission(agent, PERMISSIONS.LEADS_ASSIGN)).toThrow(PermissionDeniedError);
  });

  it("sales lead passes the assign door", () => {
    const lead = session(ROLE_TEMPLATES[ROLE_CODES.SALES_LEAD]);
    expect(() => assertApiRouteGrant(lead, "/api/leads/l1/assign", "PATCH")).not.toThrow();
    expect(() => assertPermission(lead, PERMISSIONS.LEADS_ASSIGN)).not.toThrow();
  });

  it("a sales lead whose package lost leads.assign is denied (grant, not name)", () => {
    const stripped = session(
      ROLE_TEMPLATES[ROLE_CODES.SALES_LEAD].filter((p) => p !== PERMISSIONS.LEADS_ASSIGN),
    );
    expect(() => assertApiRouteGrant(stripped, "/api/leads/l1/assign", "PATCH")).toThrow(
      expect.objectContaining({ name: "PermissionDeniedError", status: 403 }),
    );
  });

  it("list and create check their own method grant", () => {
    const readOnly = session(
      ROLE_TEMPLATES[ROLE_CODES.SALES_AGENT].filter((p) => p !== PERMISSIONS.LEADS_WRITE),
    );
    // Catalog is any-of; Nest POST handler asserts LEADS_WRITE separately.
    expect(() => assertApiRouteGrant(readOnly, "/api/leads", "GET")).not.toThrow();
    expect(() => assertPermission(readOnly, PERMISSIONS.LEADS_READ)).not.toThrow();
    expect(() => assertPermission(readOnly, PERMISSIONS.LEADS_WRITE)).toThrow(PermissionDeniedError);
  });

  it("the central gate denies a stamped API path the package lacks", async () => {
    staffAs(ROLE_CODES.SALES_AGENT);
    const { getSatelliteSession } = await import("@/lib/api-utils");
    for (const path of ["/api/leads/import", "/api/pipeline/rules", "/api/admin/roles"]) {
      headerValues["x-era-pathname"] = path;
      await expect(getSatelliteSession()).rejects.toMatchObject({ name: "PermissionDeniedError" });
    }
    headerValues["x-era-pathname"] = "/api/leads";
    await expect(getSatelliteSession()).resolves.toMatchObject({ role: ROLE_CODES.SALES_AGENT });
  });
});
