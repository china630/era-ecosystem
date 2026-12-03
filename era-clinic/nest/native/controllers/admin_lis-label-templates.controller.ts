import { Body, Controller, Get, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { createLabelTemplate, listLabelTemplates } from "@/domain/lis/lis-connector-admin.service";

const createSchema = z.object({
  name: z.string().min(2).max(80),
  language: z.enum(["TSPL", "ZPL", "ESCPOS", "PDF"]),
  widthMm: z.number().int().min(10).max(200),
  heightMm: z.number().int().min(10).max(200),
  gapMm: z.number().int().min(0).max(20).optional(),
  body: z.string().min(10),
  isDefault: z.boolean().optional(),
});

@Controller()
export class AdminLisLabelTemplatesController {
  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-label-templates")
  @HttpCode(200)
  async list(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      return { templates: await listLabelTemplates(session.organizationId) };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-label-templates")
  @HttpCode(200)
  async create(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const parsed = createSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      const row = await createLabelTemplate(session.organizationId, parsed.data);
      return { template: row };
    });
  }
}