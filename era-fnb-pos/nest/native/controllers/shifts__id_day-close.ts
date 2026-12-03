/** Shift day-close draft + cash sheet JSON (F11). */
import { Controller, Get, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { sessionActorName } from "@/lib/session";
import {
  getOrDraftDayClose,
  upsertDayCloseDraft,
} from "@/lib/services/day-close.service";
import { prisma } from "@/lib/prisma";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const postSchema = z.object({
  shiftOpenWitness: z.string().max(120).optional().nullable(),
  countWitness: z.string().max(120).optional().nullable(),
  chiefCashierName: z.string().max(120).optional().nullable(),
  accountantName: z.string().max(120).optional().nullable(),
});

@Controller()
export class ShiftsIdDayCloseController {
  @Get("api/shifts/:id/day-close")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.SHIFTS_CLOSE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const shiftId = httpReq.params.id;
        const shift = await prisma.posShift.findFirst({
          where: { id: shiftId, organizationId },
        });
        if (!shift) return sendJson(httpRes, { error: "Shift not found" }, 404);
        const cashierName = sessionActorName(session) ?? "Cashier";
        const sheet = await getOrDraftDayClose(organizationId, shiftId, cashierName);
        return sendJson(httpRes, { printSheet: sheet });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/shifts/:id/day-close")
  @HttpCode(200)
  async post_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.SHIFTS_CLOSE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const shiftId = httpReq.params.id;
        const shift = await prisma.posShift.findFirst({
          where: { id: shiftId, organizationId },
        });
        if (!shift) return sendJson(httpRes, { error: "Shift not found" }, 404);
        const body = postSchema.parse(httpReq.body ?? {});
        const cashierName = sessionActorName(session) ?? "Cashier";
        const row = await upsertDayCloseDraft({
          organizationId,
          shiftId,
          cashierName,
          shiftOpenWitness: body.shiftOpenWitness,
          countWitness: body.countWitness,
          chiefCashierName: body.chiefCashierName,
          accountantName: body.accountantName,
        });
        const sheet = await getOrDraftDayClose(organizationId, shiftId, cashierName);
        return sendJson(httpRes, { dayClose: row, printSheet: sheet });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}