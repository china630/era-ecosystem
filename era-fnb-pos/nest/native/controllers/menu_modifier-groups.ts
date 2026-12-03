/** Modifier group CRUD stubs (F4). */
import { Controller, Get, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission, denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { TILL_READ_MENU } from "@/lib/auth/read-permission-sets";
import {
  createModifierGroup,
  listModifierGroups,
} from "@/lib/modifier-groups.service";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  outletId: z.string().optional().nullable(),
  minSelect: z.number().int().min(0).optional(),
  maxSelect: z.number().int().min(1).optional(),
  required: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

@Controller()
export class MenuModifierGroupsController {
  @Get("api/menu/modifier-groups")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, TILL_READ_MENU);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const url = new URL(
          new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString(),
        );
        const outletId = url.searchParams.get("outletId") ?? undefined;
        const groups = await listModifierGroups(outletId);
        return sendJson(httpRes, { groups });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/menu/modifier-groups")
  @HttpCode(200)
  async post_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = createSchema.parse(httpReq.body ?? {});
        const group = await createModifierGroup(body);
        return sendJson(httpRes, { group });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}