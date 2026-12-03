import { Body, Controller, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { manualArchiveUnreleased } from "@/domain/lab/lab-device-results.service";

const archiveBodySchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
});

@Controller()
export class LabUnreleasedArchiveController {
  @UseGuards(ClinicApiGuard)
  @Post("api/lab-unreleased/archive")
  @HttpCode(200)
  async archive(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LAB_UNRELEASED_MANAGE);
      if (denied) return clinicBody(denied);
      const parsed = archiveBodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      const archived = await manualArchiveUnreleased(
        parsed.data.ids,
        session.userId ?? null,
        session.organizationId,
      );
      return { archived };
    });
  }
}