import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { HotelLookupKind } from "@prisma/client";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { localizedNameFields } from "@/lib/catalog-label";
import { serialize } from "@/lib/serialize";
import { createHotelLookup, listHotelLookups } from "@/lib/services/master-data.service";
import { assertMasterDataWrite } from "@/lib/auth/master-data-guard";
import { assertAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";

const kindSchema = z.nativeEnum(HotelLookupKind);

const createSchema = z.object({
  kind: kindSchema,
  code: z.string().min(1),
  name: z.string().min(1),
  ...localizedNameFields,
  sortOrder: z.number().int().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterLookupsController {
  @Get("api/master/lookups")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {
      assertAnyPermission(session, [PERMISSIONS.LOOKUPS_ADMIN, PERMISSIONS.LOOKUPS_READ]);
      const kindRaw = requestUrl.searchParams.get("kind");
      const activeOnly = requestUrl.searchParams.get("activeOnly") === "1";
      const kind = kindRaw ? kindSchema.parse(kindRaw) : undefined;
      return serialize(await listHotelLookups(kind, activeOnly));
    });
  }

  @Post("api/master/lookups")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertMasterDataWrite(session, PERMISSIONS.LOOKUPS_ADMIN);
      const body = createSchema.parse(httpReq.body);
      return serialize(await createHotelLookup(body));
    });
  }
}
