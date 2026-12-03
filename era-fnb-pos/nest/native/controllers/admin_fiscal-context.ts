/** Admin read-only fiscal route snapshot (F8). */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { TILL_READ_TICKETS } from "@/lib/auth/read-permission-sets";
import { getAdminFiscalContext } from "@/lib/fiscal-context";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class AdminFiscalContextController {
  @Get("api/admin/fiscal-context")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        if (!session?.organizationId) {
          return sendJson(httpRes, { error: "Unauthorized" }, 401);
        }
        const denied = denyUnlessAnyPermission(session, TILL_READ_TICKETS);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const context = await getAdminFiscalContext(session.organizationId);
        return sendJson(httpRes, context);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}