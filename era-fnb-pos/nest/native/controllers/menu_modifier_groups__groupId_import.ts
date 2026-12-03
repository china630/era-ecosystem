/** CSV/Excel-ish modifier import into a group (Stage1 F4). */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { createModifier } from "@/lib/modifiers.service";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  /** CSV text: name,priceDelta (header optional). */
  csv: z.string().min(1),
});

function parseCsvRows(csv: string): Array<{ name: string; priceDeltaAzn: number }> {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: Array<{ name: string; priceDeltaAzn: number }> = [];
  for (const line of lines) {
    if (/^name\s*[,;\t]/i.test(line)) continue;
    const parts = line.split(/[,;\t]/).map((p) => p.trim().replace(/^"|"$/g, ""));
    const name = parts[0];
    if (!name) continue;
    const price = parts[1] != null && parts[1] !== "" ? Number(parts[1]) : 0;
    out.push({
      name,
      priceDeltaAzn: Number.isFinite(price) ? price : 0,
    });
  }
  return out;
}

@Controller()
export class MenuModifierGroupsGroupIdImportController {
  @Post("api/menu/modifier-groups/:groupId/import")
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.MENU_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = bodySchema.parse(httpReq.body ?? {});
        const rows = parseCsvRows(body.csv);
        if (rows.length === 0) {
          return sendJson(httpRes, { error: "No rows" }, 400);
        }
        const created: string[] = [];
        for (const row of rows) {
          const mod = await createModifier(httpReq.params.groupId, {
            name: row.name,
            priceDeltaAzn: row.priceDeltaAzn,
          });
          if (mod) created.push(mod.id);
        }
        if (created.length === 0) {
          return sendJson(httpRes, { error: "Group not found" }, 404);
        }
        return sendJson(httpRes, { imported: created.length, ids: created });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
