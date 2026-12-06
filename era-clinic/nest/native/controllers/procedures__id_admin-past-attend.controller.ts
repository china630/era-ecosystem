import { Body, Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import { handleRouteError } from "@/lib/api-utils";
import {
  adminPastAttendProcedureOrder,
  attendanceErrorBody,
  mapAttendanceHttpStatus,
  ProcedureAttendanceError,
} from "@/domain/procedure/procedure-attendance.service";

/**
 * Platform SuperAdmin — past-day WAS / WAS_NOT (nurse Late, list, matrix OPEN).
 */
@Controller()
export class ProceduresIdAdminPastAttendController {
  @UseGuards(ClinicApiGuard)
  @Post("api/procedures/:id/admin-past-attend")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Body() body: { outcome?: string }) {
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
        const outcome = body?.outcome;
        if (outcome !== "WAS" && outcome !== "WAS_NOT") {
          throw new HttpException({ error: "outcome must be WAS or WAS_NOT" }, 400);
        }
        const { id } = httpReq.params;
        return await adminPastAttendProcedureOrder(
          id,
          {
            userId: session.sub,
            canOverrideCheckIn: true,
            isPlatformSuperAdmin: true,
          },
          { outcome },
        );
      } catch (err) {
        if (err instanceof HttpException) throw err;
        if (err instanceof ProcedureAttendanceError) {
          throw new HttpException(attendanceErrorBody(err), mapAttendanceHttpStatus(err));
        }
        return clinicBody(handleRouteError(err));
      }
    });
  }
}
