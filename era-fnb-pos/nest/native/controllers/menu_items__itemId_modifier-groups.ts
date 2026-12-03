/** Menu item ↔ modifier group links (F4). */
import { Controller, Get, Put, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessAnyPermission, denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { TILL_READ_MENU } from "@/lib/auth/read-permission-sets";
import {
  listModifierGroupsForMenuItem,
  setMenuItemModifierGroups,
} from "@/lib/modifiers.service";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const putSchema = z.object({
  groupIds: z.array(z.string().min(1)),
});

@Controller()
export class MenuItemsItemIdModifierGroupsController {
  @Get("api/menu/items/:itemId/modifier-groups")
  @HttpCode(200)
  async getLinks(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, TILL_READ_MENU);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const groups = await listModifierGroupsForMenuItem(httpReq.params.itemId);
        if (groups === null) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { groups });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Put("api/menu/items/:itemId/modifier-groups")
  @HttpCode(200)
  async putLinks(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = putSchema.parse(httpReq.body ?? {});
        try {
          const groups = await setMenuItemModifierGroups(httpReq.params.itemId, body.groupIds);
          if (groups === null) return sendJson(httpRes, { error: "Not found" }, 404);
          return sendJson(httpRes, { groups });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Bad request";
          return sendJson(httpRes, { error: message }, 400);
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}