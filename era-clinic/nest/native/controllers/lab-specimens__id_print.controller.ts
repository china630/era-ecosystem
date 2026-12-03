import { Body, Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { reprintSpecimen } from "@/domain/lab/lab-specimen.service";

const bodySchema = z.object({
  target: z.enum(["CONNECTOR", "BROWSER"]).default("CONNECTOR"),
  connectorId: z.string().optional(),
  copies: z.number().int().min(1).max(5).default(1),
});

@Controller()
export class LabSpecimensIdPrintController {
  @UseGuards(ClinicApiGuard)
  @Post("api/lab-specimens/:id/print")
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(
        session,
        CLINIC_PERMISSION.API_LAB_SPECIMENS_PRINT,
      );
      if (denied) return denied;
      const parsed = bodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      const { id } = httpReq.params;
      if (parsed.data.target === "BROWSER") {
        return { printRoute: "BROWSER", labelUrl: `/api/lab-specimens/${id}/label.pdf` };
      }
      const result = await reprintSpecimen({
        organizationId: session.organizationId,
        specimenId: id,
        actorUserId: session.userId,
        copies: parsed.data.copies,
      });
      if (result.printRoute === "BROWSER") {
        return { ...result, labelUrl: `/api/lab-specimens/${id}/label.pdf` };
      }
      return result;
    });
  }
}