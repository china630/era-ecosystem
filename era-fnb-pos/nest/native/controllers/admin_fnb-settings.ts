/** F&B org/outlet settings (FnbSetting) — §2.5 toggles and migrated env flags. */
import { Controller, Get, Patch, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  FNB_SETTING_KEYS,
  getFnbSettingsBundle,
  setFnbSetting,
  type FnbSettingKey,
  type FnbSettingValueMap,
} from "@/lib/fnb-settings";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const patchSchema = z
  .object({
    outletId: z.string().trim().min(1).optional().nullable(),
    settings: z.record(z.unknown()).optional(),
    "stock.consumptionEnabled": z.boolean().optional(),
    "pms.stub": z.boolean().optional(),
    "notify.recipient": z.string().optional(),
    "payments.bankRefFieldsEnabled": z.boolean().optional(),
    "payments.bankSlipReconcileMode": z.enum(["DAILY_TOTAL", "PER_SLIP"]).optional(),
    "fiscal.cashlessEntryMode": z.enum(["MANUAL_TENDER", "TERMINAL_LINKED"]).optional(),
    "payments.allowedSplitCombos": z.union([z.literal("ALL"), z.array(z.string())]).optional(),
    "card.rrnPattern": z.string().min(1).optional(),
  })
  .strict();

function outletFromQuery(req: Request): string | null {
  const q = req.query.outletId;
  if (typeof q === "string" && q.trim()) return q.trim();
  return null;
}

@Controller()
export class AdminFnbSettingsController {
  @Get("api/admin/fnb-settings")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        if (!session?.organizationId) {
          return sendJson(httpRes, { error: "Unauthorized" }, 401);
        }
        const denied = denyUnlessPermission(session, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const outletId = outletFromQuery(httpReq);
        const settings = await getFnbSettingsBundle({
          org: session.organizationId,
          outlet: outletId,
        });

        return sendJson(httpRes, {
          organizationId: session.organizationId,
          outletId,
          keys: FNB_SETTING_KEYS,
          settings,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/admin/fnb-settings")
  @HttpCode(200)
  async patch_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        if (!session?.organizationId) {
          return sendJson(httpRes, { error: "Unauthorized" }, 401);
        }
        const denied = denyUnlessPermission(session, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const body = patchSchema.parse(httpReq.body ?? {});
        const outletId =
          body.outletId === undefined
            ? outletFromQuery(httpReq)
            : body.outletId;

        const ctx = { org: session.organizationId, outlet: outletId };
        const updated: Partial<FnbSettingValueMap> = {};
        const nested = body.settings ?? {};

        for (const key of FNB_SETTING_KEYS) {
          const raw =
            key in body
              ? (body as Record<string, unknown>)[key]
              : nested[key];
          if (raw === undefined) continue;
          const value = await setFnbSetting(
            key as FnbSettingKey,
            raw as FnbSettingValueMap[FnbSettingKey],
            ctx,
            session.sub ?? null,
          );
          updated[key] = value;
        }

        const settings = await getFnbSettingsBundle(ctx);
        return sendJson(httpRes, {
          organizationId: session.organizationId,
          outletId,
          updated,
          settings,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}