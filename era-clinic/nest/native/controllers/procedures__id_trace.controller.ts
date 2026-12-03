import { Controller, Get, HttpCode, HttpException, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import { getProcedureOrderTrace } from "@/domain/procedure/procedure-order-trace.service";

/** Platform SuperAdmin only — procedure provenance / seat outcome / lifecycle. */
@Controller()
export class ProceduresIdTraceController {
  @UseGuards(ClinicApiGuard)
  @Get("api/procedures/:id/trace")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
      if (
        !isPlatformSuperAdminUser({
          email: session.email ?? null,
          login: session.login,
        })
      ) {
        throw new HttpException({ error: "Forbidden" }, 403);
      }
      const { id } = httpReq.params;
      const trace = await getProcedureOrderTrace(id);
      if (!trace) throw new HttpException({ error: "Not found" }, 404);
      return trace;
    });
  }
}
