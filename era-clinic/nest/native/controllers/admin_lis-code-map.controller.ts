import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  listInstrumentAnalyteAliases,
  listTenantLisCodeMaps,
} from "@/domain/lis/lis-connector-admin.service";

@Controller()
export class AdminLisCodeMapController {
  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-analyte-aliases")
  @HttpCode(200)
  async listAliases(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const q = url.searchParams.get("q") ?? undefined;
      const status = url.searchParams.get("status") ?? undefined;
      const limitRaw = Number(url.searchParams.get("limit") ?? "200");
      const aliases = await listInstrumentAnalyteAliases({
        q,
        status,
        limit: Number.isFinite(limitRaw) ? limitRaw : 200,
      });
      return { aliases };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-code-maps")
  @HttpCode(200)
  async listTenantMaps(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const q = url.searchParams.get("q") ?? undefined;
      const limitRaw = Number(url.searchParams.get("limit") ?? "500");
      const maps = await listTenantLisCodeMaps(session.organizationId, {
        q,
        limit: Number.isFinite(limitRaw) ? limitRaw : 500,
      });
      return { maps };
    });
  }
}
