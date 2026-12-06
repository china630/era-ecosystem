import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { HOTEL_SESSION_KEY, type HotelRequest } from "../session";

export const Staff = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): SatelliteStaffSessionPayload => {
    const req = ctx.switchToHttp().getRequest<HotelRequest>();
    const session = req[HOTEL_SESSION_KEY];
    if (!session) throw new Error("Staff session missing after guard");
    return session;
  },
);
