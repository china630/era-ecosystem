import { z } from "zod";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { hasPermissionBypass } from "@/lib/auth/permission-check";
import { roleAssignDenied } from "@/lib/auth/crm-role-admin";
import {
  findOrgRoleById,
  findOrgUserWithRole,
  updateOrgUser,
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

const patchSchema = z.object({
  fullName: z.string().trim().min(1).max(200).optional(),
  password: z.string().min(6).max(128).optional(),
  roleId: z.string().trim().min(1).optional(),
  status: z.enum(["ACTIVE", "DISABLED"]).optional(),
});

export function register(http: {
  get: Function;
  post: Function;
  put: Function;
  patch: Function;
  delete: Function;
}) {
  http.patch("/api/admin/users/:id", async (httpReq, httpRes) => {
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
          const userId = String(httpReq.params?.id ?? "").trim();
          if (!userId) return sendJson(httpRes, { error: "User id required" }, 400);

          const body = patchSchema.parse(httpReq.body);
          const existing = await findOrgUserWithRole(userId, organizationId);
          if (!existing) return sendJson(httpRes, { error: "User not found" }, 404);

          if (body.roleId && body.roleId !== existing.roleId) {
            const role = await findOrgRoleById(organizationId, body.roleId);
            if (!role) return sendJson(httpRes, { error: "Role not found" }, 400);
            const denied = roleAssignDenied({
              actorBypass: hasPermissionBypass(session!),
              fromRoleCode: existing.role.code,
              toRoleCode: role.code,
            });
            if (denied) return sendJson(httpRes, { error: denied }, 403);
          }

          try {
            const user = await updateOrgUser(organizationId, userId, body);
            if (!user) return sendJson(httpRes, { error: "User not found" }, 404);
            await recordAudit(
              { userId: session!.sub, request: req },
              "User",
              user.id,
              "USER_UPDATE",
              {
                before: {
                  roleCode: existing.role.code,
                  status: existing.status,
                },
                after: {
                  roleCode: user.role.code,
                  status: user.status,
                },
              },
            );
            return sendJson(httpRes, {
              id: user.id,
              login: user.login,
              fullName: user.fullName,
              status: user.status,
              roleId: user.role.id,
              roleCode: user.role.code,
              role: user.role.code,
              cpEmploymentId: user.cpEmploymentId,
              isCrossSystem: user.isCrossSystem,
            });
          } catch (err) {
            const status =
              typeof err === "object" &&
              err !== null &&
              "status" in err &&
              typeof (err as { status: unknown }).status === "number"
                ? (err as { status: number }).status
                : 400;
            return sendJson(
              httpRes,
              { error: err instanceof Error ? err.message : "Update failed" },
              status,
            );
          }
        });
      });
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}
