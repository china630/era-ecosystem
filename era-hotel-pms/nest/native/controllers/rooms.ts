import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { serialize } from "@/lib/serialize";
import { createRoom, listRoomsMaster } from "@/lib/services/room.service";
import { listRoomsForRack } from "@/lib/services/room-rack.service";
import { assertAnyPermission, assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";

const createSchema = z.object({
  roomNumber: z.string().min(1),
  roomTypeId: z.string().uuid(),
  floor: z.number().int().optional(),
  description: z.string().optional(),
  viewCode: z.string().optional(),
  bedTypeCode: z.string().optional(),
  location: z.string().optional(),
  maxBed: z.number().int().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class RoomsController {
  @Get("api/rooms")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {
      const scope = requestUrl.searchParams.get("scope");
      if (scope === "master") {
        assertPermission(session, PERMISSIONS.ROOMS_ADMIN);
        return serialize(await listRoomsMaster());
      }
      assertAnyPermission(session, [
        PERMISSIONS.ROOMS_LIST,
        PERMISSIONS.ROOMS_STATUS,
        PERMISSIONS.HOUSEKEEPING_MANAGE,
      ]);
      return serialize(await listRoomsForRack());
    });
  }

  @Post("api/rooms")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.ROOMS_ADMIN);
      const body = createSchema.parse(httpReq.body);
      return serialize(await createRoom(body));
    });
  }
}
