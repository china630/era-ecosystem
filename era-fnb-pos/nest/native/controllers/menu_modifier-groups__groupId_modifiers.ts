/** Modifiers under a modifier group (F4). */
import { Controller, Get, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessAnyPermission, denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { TILL_READ_MENU } from "@/lib/auth/read-permission-sets";
import { createModifier, listModifiersInGroup } from "@/lib/modifiers.service";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  priceDeltaAzn: z.number().optional(),
  sortOrder: z.number().int().optional(),
});

@Controller()
export class MenuModifierGroupsGroupIdModifiersController {
  @Get("api/menu/modifier-groups/:groupId/modifiers")
  @HttpCode(200)
  async getList(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, TILL_READ_MENU);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const { groupId } = httpReq.params;
        const modifiers = await listModifiersInGroup(groupId);
        if (modifiers === null) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { modifiers });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/menu/modifier-groups/:groupId/modifiers")
  @HttpCode(200)
  async postCreate(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = createSchema.parse(httpReq.body ?? {});
        const modifier = await createModifier(httpReq.params.groupId, body);
        if (!modifier) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { modifier });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}