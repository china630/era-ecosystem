/** Password-login soft CLOCK_IN (G29) — no PIN; roster match by session login. */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  createPinClockEvent,
  findStaffRosterByStaffCode,
} from "@/lib/labor-pin";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  eventType: z.enum(["CLOCK_IN", "CLOCK_OUT"]).default("CLOCK_IN"),
});

@Controller()
export class LaborClockSessionController {
  @Post("api/labor/clock-session")
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        if (!session?.login) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        // PIN sessions already clock via /api/labor/clock with PIN.
        if (session.pin) {
          return sendJson(httpRes, { skipped: true, reason: "PIN_SESSION" });
        }
        const body = bodySchema.parse(httpReq.body ?? {});
        const staff = await findStaffRosterByStaffCode(session.login);
        if (!staff || !staff.active) {
          return sendJson(httpRes, { skipped: true, reason: "NO_ROSTER" });
        }
        const event = await createPinClockEvent({
          staffCode: session.login,
          eventType: body.eventType,
        });
        return sendJson(httpRes, { event }, 201);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
