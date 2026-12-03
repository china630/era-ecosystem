/** Card terminal settlement row for shift (F11). */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { sessionActorName } from "@/lib/session";
import { createCardSettlement } from "@/lib/services/day-close.service";
import { prisma } from "@/lib/prisma";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  kitBankDeviceId: z.string().max(64).optional().nullable(),
  terminalLabel: z.string().max(64).optional().nullable(),
  ourTotalAzn: z.number().nonnegative(),
  terminalTotalAzn: z.number().nonnegative(),
  count: z.number().int().nonnegative().default(0),
  slipPhotoUrl: z.string().url().optional().nullable(),
});

@Controller()
export class ShiftsIdCardSettlementController {
  @Post("api/shifts/:id/card-settlement")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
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
        const body = bodySchema.parse(httpReq.body ?? {});
        const row = await createCardSettlement({
          organizationId,
          shiftId,
          kitBankDeviceId: body.kitBankDeviceId,
          terminalLabel: body.terminalLabel,
          ourTotalAzn: body.ourTotalAzn,
          terminalTotalAzn: body.terminalTotalAzn,
          count: body.count,
          slipPhotoUrl: body.slipPhotoUrl,
          enteredBy: sessionActorName(session),
        });
        return sendJson(httpRes, { settlement: row });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}