/** Merge another open ticket into this one (F3 stub). */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { mergeTicketsIntoTarget } from "@/lib/services/ticket-merge.service";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  sourceTicketId: z.string().min(1),
});

@Controller()
export class TicketsIdMergeController {
  @Post("api/tickets/:id/merge")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_MOVE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const targetTicketId = httpReq.params.id;
        const body = bodySchema.parse(httpReq.body ?? {});
        try {
          const result = await mergeTicketsIntoTarget(
            organizationId,
            targetTicketId,
            body.sourceTicketId,
          );
          await recordFbAudit(
            {
              userId: session?.sub,
              request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
            },
            "Ticket",
            targetTicketId,
            "MERGE",
            result,
          );
          return sendJson(httpRes, result);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Merge failed";
          return sendJson(httpRes, { error: message }, 400);
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}