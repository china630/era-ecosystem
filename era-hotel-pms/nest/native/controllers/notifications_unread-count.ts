import { Controller, Get, HttpCode, UseGuards } from "@nestjs/common";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";

/** In-app notifications stub — integrate with orchestrator CP when available. */
@Controller()
@UseGuards(HotelStaffGuard)
export class NotificationsUnreadCountController {
  @Get("api/notifications/unread-count")
  @HttpCode(200)
  get_0(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      return { count: 0 };
    });
  }
}
