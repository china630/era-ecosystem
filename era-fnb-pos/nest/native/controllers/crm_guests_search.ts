/** G14 CRM guest phone search — proxy or honest empty + TODO(verify). */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class CrmGuestsSearchController {
  @Get("api/crm/guests")
  @HttpCode(200)
  async search(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.TICKETS_LINES,
          PERMISSIONS.SCREEN_ORDERS,
          PERMISSIONS.SCREEN_FLOOR,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const phone = String(httpReq.query?.phone ?? httpReq.query?.q ?? "").trim();
        if (phone.length < 3) {
          return sendJson(httpRes, { guests: [], hint: "MIN_PHONE" });
        }
        const base = process.env.ERA_CRM_INTERNAL_URL?.replace(/\/$/, "");
        const token = process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim();
        if (!base || !token) {
          return sendJson(httpRes, {
            guests: [],
            todoVerify: "ERA_CRM_INTERNAL_URL + token for live CRM search",
          });
        }
        try {
          const url = `${base}/api/internal/v1/guests/search?phone=${encodeURIComponent(phone)}`;
          const res = await fetch(url, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(4000),
          });
          if (!res.ok) {
            return sendJson(httpRes, {
              guests: [],
              todoVerify: `CRM HTTP ${res.status}`,
            });
          }
          const data = (await res.json().catch(() => null)) as {
            guests?: unknown;
            items?: unknown;
          } | null;
          const guests = Array.isArray(data?.guests)
            ? data!.guests
            : Array.isArray(data?.items)
              ? data!.items
              : [];
          return sendJson(httpRes, { guests });
        } catch {
          return sendJson(httpRes, {
            guests: [],
            todoVerify: "CRM unreachable",
          });
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
