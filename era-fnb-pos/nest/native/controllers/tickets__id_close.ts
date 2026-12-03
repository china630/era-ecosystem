/** Stage1 F5 — close ticket after approved payments. */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { sessionActorName } from "@/lib/session";
import { recordFbAudit } from "@/lib/satellite-audit";
import { requestOrganizationId } from "@/lib/request-organization";
import { ensureClientOp } from "@/lib/client-op";
import {
  closeTicket,
  TicketPaymentRouteError,
} from "@/lib/services/ticket-payments.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const closeSchema = z.object({
  print: z.boolean().optional(),
  clientOpId: z.string().min(1).max(64).optional(),
});

@Controller()
export class TicketsIdCloseController {
  @Post("api/tickets/:id/close")
  @HttpCode(200)
  async postClose(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_PAY);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const { id } = httpReq.params;
        const body = closeSchema.parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();

        const { duplicate, body: result } = await ensureClientOp(
          organizationId,
          body.clientOpId,
          `POST /api/tickets/${id}/close`,
          async () =>
            closeTicket(id, {
              print: body.print,
              closedByName: sessionActorName(session),
            }),
        );

        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "Ticket",
          id,
          "CLOSE",
          {
            fiscalStatus: result.fiscalStatus,
            fiscalRoute: result.fiscalRoute,
            fiscalReceiptId: result.fiscalReceiptId,
          },
        );

        return sendJson(httpRes, { ...result, duplicate }, duplicate ? 200 : 201);
      });
    } catch (err) {
      if (err instanceof TicketPaymentRouteError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}