import { z } from "zod";
import { assertAnyPermission, assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { hasPermissionBypass } from "@/lib/auth/permission-check";
import { normalizeRoleCode, roleAssignDenied } from "@/lib/auth/crm-role-admin";
import {
  assignUserRole,
  createOrgUser,
  findOrgRoleByCode,
  findOrgRoleById,
  findOrgUserWithRole,
  listOrgUsers,
} from "@/lib/admin-users.service";
import { recordAudit } from "@/lib/satellite-audit";
import {
  enterCrmStaff,
  crmNestSession,
  nestHeader,
  runWithCrmTenant,
  runWithNestHttp,
  sendJson,
  sendRouteError,
  sendWebResponse,
} from "../bridge";

const patchAssignSchema = z.object({
  userId: z.string().trim().min(1),
  roleCode: z.string().trim().min(1).max(64),
});

const createSchema = z.object({
  login: z.string().trim().min(2).max(64),
  fullName: z.string().trim().min(1).max(200),
  password: z.string().min(6).max(128),
  roleId: z.string().trim().min(1).optional(),
  roleCode: z.string().trim().min(1).max(64).optional(),
  email: z.string().email().optional(),
});

function mapUser(u: {
  id: string;
  login: string;
  fullName: string;
  status: string;
  isCrossSystem?: boolean;
  cpEmploymentId?: string | null;
  positionTitle?: string | null;
  lastLoginAt?: Date | null;
  role: { id?: string; code: string; name?: string };
}) {
  return {
    id: u.id,
    login: u.login,
    fullName: u.fullName,
    status: u.status,
    isCrossSystem: u.isCrossSystem ?? false,
    cpEmploymentId: u.cpEmploymentId ?? null,
    positionTitle: u.positionTitle ?? null,
    lastLoginAt: u.lastLoginAt ?? null,
    roleId: u.role.id,
    roleCode: u.role.code,
    roleName: u.role.name,
    role: u.role.code,
  };
}

export function register(http: {
  get: Function;
  post: Function;
  put: Function;
  patch: Function;
  delete: Function;
}) {
  http.get("/api/admin/users", async (httpReq, httpRes) => {
    if (!(await enterCrmStaff(httpReq, httpRes))) return;
    try {
      const session = await crmNestSession(httpReq);
      const web = await runWithCrmTenant(session, async () => {
        return runWithNestHttp(httpReq, async () => {
          assertAnyPermission(session, [
            PERMISSIONS.ACCESS_MANAGE,
            PERMISSIONS.SCREEN_ADMIN_USERS,
            PERMISSIONS.USERS_LIST,
          ]);
          const users = await listOrgUsers(session!.organizationId);
          return sendJson(httpRes, users.map(mapUser));
        });
      });
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });

  http.post("/api/admin/users", async (httpReq, httpRes) => {
    if (!(await enterCrmStaff(httpReq, httpRes))) return;
    try {
      const session = await crmNestSession(httpReq);
      const web = await runWithCrmTenant(session, async () => {
        return runWithNestHttp(httpReq, async () => {
          const requestUrl = new URL(
            httpReq.originalUrl ?? httpReq.url ?? "/",
            "http://127.0.0.1",
          );
          const req = {
            url: requestUrl.toString(),
            method: httpReq.method,
            nextUrl: requestUrl,
            headers: { get: (name: string) => nestHeader(httpReq, name) },
            json: async () => httpReq.body,
            text: async () =>
              typeof httpReq.body === "string"
                ? httpReq.body
                : JSON.stringify(httpReq.body ?? ""),
          };

          assertPermission(session, PERMISSIONS.ACCESS_MANAGE);
          const body = createSchema.parse(httpReq.body);
          const organizationId = session!.organizationId;

          let roleId = body.roleId;
          if (!roleId && body.roleCode) {
            const role = await findOrgRoleByCode(
              organizationId,
              normalizeRoleCode(body.roleCode),
            );
            if (!role) return sendJson(httpRes, { error: "Unknown role code" }, 400);
            roleId = role.id;
          }
          if (!roleId) {
            return sendJson(httpRes, { error: "roleId or roleCode required" }, 400);
          }

          const role = await findOrgRoleById(organizationId, roleId);
          if (!role) return sendJson(httpRes, { error: "Role not found" }, 400);

          const denied = roleAssignDenied({
            actorBypass: hasPermissionBypass(session!),
            fromRoleCode: "",
            toRoleCode: role.code,
          });
          if (denied) return sendJson(httpRes, { error: denied }, 403);

          try {
            const user = await createOrgUser({
              organizationId,
              login: body.login,
              fullName: body.fullName,
              password: body.password,
              roleId,
              email: body.email,
            });
            await recordAudit(
              { userId: session!.sub, request: req },
              "User",
              user.id,
              "USER_CREATE",
              { after: { login: user.login, roleCode: user.role.code } },
            );
            return sendJson(httpRes, mapUser(user), 201);
          } catch (err) {
            if (
              err instanceof Error &&
              (err as Error & { code?: string }).code === "LOGIN_TAKEN"
            ) {
              return sendJson(httpRes, { error: err.message, code: "LOGIN_TAKEN" }, 409);
            }
            throw err;
          }
        });
      });
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });

  /** Legacy assign-by-body (kept for /admin/access). Prefer PATCH /:id. */
  http.patch("/api/admin/users", async (httpReq, httpRes) => {
    if (!(await enterCrmStaff(httpReq, httpRes))) return;
    try {
      const session = await crmNestSession(httpReq);
      const web = await runWithCrmTenant(session, async () => {
        return runWithNestHttp(httpReq, async () => {
          const requestUrl = new URL(
            httpReq.originalUrl ?? httpReq.url ?? "/",
            "http://127.0.0.1",
          );
          const req = {
            url: requestUrl.toString(),
            method: httpReq.method,
            nextUrl: requestUrl,
            headers: { get: (name: string) => nestHeader(httpReq, name) },
            json: async () => httpReq.body,
            text: async () =>
              typeof httpReq.body === "string"
                ? httpReq.body
                : JSON.stringify(httpReq.body ?? ""),
          };

          assertPermission(session, PERMISSIONS.ACCESS_MANAGE);
          const organizationId = session!.organizationId;
          const body = patchAssignSchema.parse(httpReq.body);
          const roleCode = normalizeRoleCode(body.roleCode);

          const role = await findOrgRoleByCode(organizationId, roleCode);
          if (!role) return sendJson(httpRes, { error: "Unknown role code" }, 400);
          const user = await findOrgUserWithRole(body.userId, organizationId);
          if (!user) return sendJson(httpRes, { error: "User not found" }, 404);

          const denied = roleAssignDenied({
            actorBypass: hasPermissionBypass(session!),
            fromRoleCode: user.role.code,
            toRoleCode: role.code,
          });
          if (denied) return sendJson(httpRes, { error: denied }, 403);

          await assignUserRole(user.id, role.id);
          await recordAudit(
            { userId: session!.sub, request: req },
            "User",
            user.id,
            "USER_ROLE_ASSIGN",
            { before: user.role.code, after: role.code },
          );

          return sendJson(httpRes, { userId: user.id, roleCode: role.code });
        });
      });
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}
