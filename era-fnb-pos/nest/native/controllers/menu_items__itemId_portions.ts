/** Menu item portions CRUD (Stage1 F4). */
import { Controller, Get, Post, Patch, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessAnyPermission, denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { TILL_READ_MENU } from "@/lib/auth/read-permission-sets";
import {
  createPortion,
  listPortionsForMenuItem,
  updatePortion,
} from "@/lib/menu-portions.service";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const createSchema = z.object({
  name: z.string().min(1),
  priceAzn: z.number().nonnegative(),
  recipeFactor: z.number().positive().optional(),
  sortOrder: z.number().int().optional(),
});

const patchSchema = z.object({
  name: z.string().min(1).optional(),
  priceAzn: z.number().nonnegative().optional(),
  recipeFactor: z.number().positive().optional(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
});

@Controller()
export class MenuItemsItemIdPortionsController {
  @Get("api/menu/items/:itemId/portions")
  @HttpCode(200)
  async list(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, TILL_READ_MENU);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const portions = await listPortionsForMenuItem(httpReq.params.itemId, {
          activeOnly: String(httpReq.query?.all ?? "") !== "1",
        });
        if (portions === null) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { portions });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/menu/items/:itemId/portions")
  @HttpCode(201)
  async create(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = createSchema.parse(httpReq.body ?? {});
        const row = await createPortion(httpReq.params.itemId, body);
        if (!row) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { portion: row }, 201);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/menu/portions/:portionId")
  @HttpCode(200)
  async patch(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = patchSchema.parse(httpReq.body ?? {});
        const row = await updatePortion(httpReq.params.portionId, body);
        if (!row) return sendJson(httpRes, { error: "Not found" }, 404);
        return sendJson(httpRes, { portion: row });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
