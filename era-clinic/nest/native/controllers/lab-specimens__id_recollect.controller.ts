import { Body, Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { recollectSpecimen } from "@/domain/lab/lab-specimen.service";

const bodySchema = z.object({
  reason: z.string().min(2).max(500),
  print: z.boolean().optional(),
});

@Controller()
export class LabSpecimensIdRecollectController {
  @UseGuards(ClinicApiGuard)
  @Post("api/lab-specimens/:id/recollect")
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_COLLECT);
      if (denied) return denied;
      const parsed = bodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      const { id } = httpReq.params;
      return recollectSpecimen({
        organizationId: session.organizationId,
        specimenId: id,
        reason: parsed.data.reason,
        actorUserId: session.userId,
        enqueuePrint: parsed.data.print ?? true,
      });
    });
  }
}