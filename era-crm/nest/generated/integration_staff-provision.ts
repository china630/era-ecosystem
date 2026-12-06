import {
  handleStaffProvisionEvent,
  SatelliteLoginTakenError,
  SatelliteTargetAmbiguousError,
  UnknownSatelliteRoleError,
} from "@/lib/staff-provision";
import { enterRequestTenant } from "@/lib/request-organization";
import {
  nestHeader,
  runWithStaffTenantIfPresent,
  sendJson,
  sendRouteError,
} from "../bridge";

/** Orchestrator fan-out: CP STAFF_PROVISIONED / STAFF_DEACTIVATED. */
export function register(http: {
  get: Function;
  post: Function;
  put: Function;
  patch: Function;
  delete: Function;
}) {
  http.post("/api/integration/staff-provision", async (httpReq, httpRes) => {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        const secret = process.env.SATELLITE_BRIDGE_SECRET?.trim() ?? "";
        const header =
          nestHeader(httpReq, "x-satellite-bridge-secret")?.trim() ?? "";
        if (!secret) {
          if (process.env.NODE_ENV === "production") {
            return sendJson(httpRes, { error: "Unauthorized" }, 401);
          }
        } else if (header !== secret) {
          return sendJson(httpRes, { error: "Unauthorized" }, 401);
        }

        try {
          const event = httpReq.body as { organizationId?: string };
          const organizationId =
            typeof event.organizationId === "string"
              ? event.organizationId.trim()
              : "";
          if (!organizationId) {
            return sendJson(httpRes, { error: "organizationId required" }, 400);
          }
          enterRequestTenant(organizationId);
          const result = await handleStaffProvisionEvent(event);
          return sendJson(httpRes, result);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Provision failed";
          const prismaCode =
            typeof err === "object" && err !== null && "code" in err
              ? String((err as { code: unknown }).code)
              : "";
          const code =
            err instanceof SatelliteLoginTakenError || prismaCode === "P2002"
              ? "LOGIN_TAKEN"
              : err instanceof SatelliteTargetAmbiguousError
                ? "TARGET_AMBIGUOUS"
                : err instanceof UnknownSatelliteRoleError
                  ? "UNKNOWN_SATELLITE_ROLE"
                  : undefined;
          const status =
            code === "LOGIN_TAKEN" || code === "TARGET_AMBIGUOUS" || code === "RESERVED_IDENTITY" ? 409 : 400;
          return sendJson(
            httpRes,
            { error: message, ...(code ? { code } : {}) },
            status,
          );
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}
