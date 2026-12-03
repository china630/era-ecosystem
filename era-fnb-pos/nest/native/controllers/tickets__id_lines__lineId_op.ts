/** Stage1 F3 — line ops VOID / IKRAM / ZAY with reason + optional manager PIN. */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { recordFbAudit } from "@/lib/satellite-audit";
import { requestOrganizationId } from "@/lib/request-organization";
import { sessionActorName } from "@/lib/session";
import { findTicketLineOnTicket } from "@/lib/ticket.service";
import {
  applyTicketLineOp,
  TicketLineOpError,
} from "@/lib/services/ticket-line-op.service";
import { ManagerPinError } from "@/lib/services/ticket-payments.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const opSchema = z.object({
  op: z.enum(["VOID", "IKRAM", "ZAY"]),
  reasonId: z.string().min(1).max(64).optional(),
  managerPin: z.string().min(4).max(8).optional(),
});

@Controller()
export class TicketsIdLinesLineIdOpController {
  @Post("api/tickets/:id/lines/:lineId/op")
  @HttpCode(200)
  async postLineOp(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const body = opSchema.parse(httpReq.body);
        const permission =
          body.op === "IKRAM" ? PERMISSIONS.TICKETS_IKRAM : PERMISSIONS.TICKETS_VOID;
        const denied = denyUnlessPermission(session, permission);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const { id, lineId } = httpReq.params;
        const organizationId = requestOrganizationId();
        const line = await findTicketLineOnTicket(id, lineId);
        const fired = line && line.kitchenStatus !== "NEW";
        if (fired && body.op === "VOID" && (!session || !sessionHasFnbPermission(session, PERMISSIONS.TICKETS_VOID))) {
          return sendJson(
            httpRes,
            { error: "Fired line requires void permission", code: "FNB_FIRED_LINE" },
            403,
          );
        }

        const actor = sessionActorName(session) ?? session?.sub?.trim() ?? "staff";

        const result = await applyTicketLineOp(id, lineId, organizationId, actor, body);

        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "TicketLine",
          lineId,
          "LINE_OP",
          {
            ticketId: id,
            op: body.op,
            reasonId: body.reasonId ?? null,
            lineName: line?.description ?? null,
          },
        );

        return sendJson(httpRes, result);
      });
    } catch (err) {
      if (err instanceof ManagerPinError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, 401);
      }
      if (err instanceof TicketLineOpError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}