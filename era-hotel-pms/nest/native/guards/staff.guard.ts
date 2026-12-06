import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { hotelNestSession, hotelStaffGuard } from "../../bridge";
import { HOTEL_SESSION_KEY, type HotelRequest } from "../session";

/** Staff cookie or bearer. 401 `{ error: "Unauthorized" }` when the kit guard rejects. */
@Injectable()
export class HotelStaffGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<HotelRequest>();
    try {
      await hotelStaffGuard.canActivate({
        switchToHttp: () => ({ getRequest: () => req }),
      } as never);
    } catch (err) {
      if (err instanceof HttpException) throw err;
      throw new UnauthorizedException({ error: "Unauthorized" });
    }
    req[HOTEL_SESSION_KEY] = await hotelNestSession(req);
    return true;
  }
}
