import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import { handleRouteError } from "@/lib/api-utils";
import { runManualProcedureDayClose } from "@/domain/procedure/procedure-day-close.service";
import { recordClinicAudit } from "@/lib/satellite-audit";

const schema = z.object({
  mode: z.enum(["yesterday", "today", "backfill_past", "both"]),
  dryRun: z.boolean().optional(),
});

/**
 * Platform SuperAdmin only — manual procedure day-close / past NO_SHOW backfill.
 * Session org (no orch pool). Same markProcedureNoShow path as the nightly cron.
 */
@Controller()
export class AdminProcedureDayCloseController {
  @UseGuards(ClinicApiGuard)
  @Post("api/admin/procedure-day-close")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
        const isSa = isPlatformSuperAdminUser({
          email: session.email ?? null,
          login: session.login,
        });
        if (!isSa) {
          throw new HttpException({ error: "Forbidden" }, 403);
        }
        const body = schema.parse(httpReq.body ?? {});
        const result = await runManualProcedureDayClose({
          mode: body.mode,
          dryRun: body.dryRun === true,
        });
        await recordClinicAudit(
          { userId: session.sub },
          "ProcedureOrder",
          "manual-day-close",
          "PROCEDURE_DAY_CLOSE_MANUAL",
          { after: result },
        );
        return result;
      } catch (err) {
        if (err instanceof HttpException) throw err;
        if (err instanceof z.ZodError) {
          throw new HttpException({ error: "Invalid body", issues: err.issues }, 400);
        }
        return clinicBody(handleRouteError(err));
      }
    });
  }
}
