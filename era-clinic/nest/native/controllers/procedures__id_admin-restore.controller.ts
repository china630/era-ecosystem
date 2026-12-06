import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import { handleRouteError } from "@/lib/api-utils";
import { evaluateAndPublishCapacity } from "@/lib/capacity.service";
import {
  adminRestoreProcedureOrder,
  attendanceErrorBody,
  mapAttendanceHttpStatus,
  ProcedureAttendanceError,
} from "@/domain/procedure/procedure-attendance.service";

/**
 * Platform SuperAdmin only — matrix A Restore (CHECKED_IN | NO_SHOW → SCHEDULED).
 */
@Controller()
export class ProceduresIdAdminRestoreController {
  @UseGuards(ClinicApiGuard)
  @Post("api/procedures/:id/admin-restore")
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
        const { id } = httpReq.params;
        const updated = await adminRestoreProcedureOrder(id, {
          userId: session.sub,
          canOverrideCheckIn: true,
          isPlatformSuperAdmin: true,
        });
        void evaluateAndPublishCapacity().catch(() => null);
        return updated;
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
