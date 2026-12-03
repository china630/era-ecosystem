/** Stage1 F5 — manager fiscal manual mark (off-device receipt). */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { recordFbAudit } from "@/lib/satellite-audit";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  ManagerPinError,
  markFiscalManual,
  TicketPaymentRouteError,
  verifyManagerPin,
} from "@/lib/services/ticket-payments.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const manualMarkSchema = z.object({
  managerPin: z.string().min(4).max(8),
  fiscalReceiptId: z.string().trim().min(1).max(128),
  fiscalReceiptNo: z.string().trim().max(64).optional().nullable(),
  fiscalQr: z.string().trim().max(512).optional().nullable(),
});

@Controller()
export class TicketsIdFiscalManualMarkController {
  @Post("api/tickets/:id/fiscal/manual-mark")
  @HttpCode(200)
  async postManualMark(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.PAYMENT_OVERRIDE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const { id } = httpReq.params;
        const body = manualMarkSchema.parse(httpReq.body);
        const organizationId = requestOrganizationId();
        const manager = await verifyManagerPin(organizationId, body.managerPin);
        const result = await markFiscalManual(id, body);

        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "Ticket",
          id,
          "FISCAL_MANUAL_MARK",
          {
            manager: manager.staffCode,
            fiscalReceiptId: result.fiscalReceiptId,
            fiscalReceiptNo: result.fiscalReceiptNo,
            fiscalStatus: result.fiscalStatus,
          },
        );

        return sendJson(httpRes, result);
      });
    } catch (err) {
      if (err instanceof ManagerPinError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, 401);
      }
      if (err instanceof TicketPaymentRouteError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}