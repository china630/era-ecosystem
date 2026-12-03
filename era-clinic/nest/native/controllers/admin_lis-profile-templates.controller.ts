import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  acceptProfileSuggestion,
  createDeviceFromTemplate,
  listLisProfileTemplates,
  syncLisProfileTemplatesFromCatalog,
} from "@/domain/lis/lis-profile-template.service";
import { prisma } from "@/lib/prisma";

const createDeviceSchema = z.object({
  connectorId: z.string().min(1),
  templateKey: z.string().min(1),
  templateVersion: z.string().optional(),
  name: z.string().min(2).max(80).optional(),
  hostQueryEnabled: z.boolean().optional(),
});

@Controller()
export class AdminLisProfileTemplatesController {
  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-profile-templates")
  @HttpCode(200)
  async list(@Req() httpReq: Request, @Query("category") category?: string) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const templates = await listLisProfileTemplates({ category, summary: true });
      return { templates };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-profile-templates/sync")
  @HttpCode(200)
  async sync(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      return syncLisProfileTemplatesFromCatalog();
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-profile-templates/create-device")
  @HttpCode(200)
  async createDevice(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const parsed = createDeviceSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        const device = await createDeviceFromTemplate({
          organizationId: session.organizationId,
          connectorId: parsed.data.connectorId,
          templateKey: parsed.data.templateKey,
          templateVersion: parsed.data.templateVersion,
          name: parsed.data.name,
          hostQueryEnabled: parsed.data.hostQueryEnabled,
          userId: session.userId,
        });
        return { device };
      } catch (err) {
        throw new HttpException(
          { error: err instanceof Error ? err.message : "Create failed" },
          400,
        );
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-profile-suggestions")
  @HttpCode(200)
  async listSuggestions(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const suggestions = await prisma.lisProfileSuggestion.findMany({
        where: { organizationId: session.organizationId, status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      return {
        suggestions: suggestions.map((s) => ({
          id: s.id,
          connectorId: s.connectorId,
          deviceId: s.deviceId,
          note: s.note,
          createdAt: s.createdAt.toISOString(),
          draft: JSON.parse(s.draftJson) as unknown,
        })),
      };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-profile-suggestions/:id/accept")
  @HttpCode(200)
  async accept(@Req() httpReq: Request, @Param("id") id: string) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      try {
        const tpl = await acceptProfileSuggestion({
          organizationId: session.organizationId,
          suggestionId: id,
          userId: session.userId,
        });
        return { template: { key: tpl.key, version: tpl.version, status: tpl.status } };
      } catch (err) {
        throw new HttpException(
          { error: err instanceof Error ? err.message : "Accept failed" },
          400,
        );
      }
    });
  }
}
