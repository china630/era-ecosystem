/** Modifier group patch/delete (F4). */
import { Controller, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { deleteModifierGroup, updateModifierGroup } from "@/lib/modifier-groups.service";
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
    minSelect: z.number().int().min(0).optional(),
    maxSelect: z.number().int().min(1).optional(),
    required: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
    active: z.boolean().optional(),
  })
  .strict();

@Controller()
export class MenuModifierGroupsIdController {
  @Patch("api/menu/modifier-groups/:id")
  @HttpCode(200)
  async patch_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = patchSchema.parse(httpReq.body ?? {});
        const group = await updateModifierGroup(httpReq.params.id, body);
        if (!group) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { group });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Delete("api/menu/modifier-groups/:id")
  @HttpCode(200)
  async delete_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const ok = await deleteModifierGroup(httpReq.params.id);
        if (!ok) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { deleted: true });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}