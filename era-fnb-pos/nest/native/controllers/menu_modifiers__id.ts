/** Modifier patch / deactivate (F4). */
import { Controller, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { deactivateModifier, updateModifier } from "@/lib/modifiers.service";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    priceDeltaAzn: z.number().optional(),
    sortOrder: z.number().int().optional(),
    active: z.boolean().optional(),
  })
  .strict();

@Controller()
export class MenuModifiersIdController {
  @Patch("api/menu/modifiers/:id")
  @HttpCode(200)
  async patchModifier(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = patchSchema.parse(httpReq.body ?? {});
        const modifier = await updateModifier(httpReq.params.id, body);
        if (!modifier) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { modifier });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Delete("api/menu/modifiers/:id")
  @HttpCode(200)
  async deleteModifier(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const ok = await deactivateModifier(httpReq.params.id);
        if (!ok) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { deactivated: true });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}