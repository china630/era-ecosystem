import { CanActivate, ExecutionContext, HttpException, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { isOrganizationPlacementFrozen, placementFrozenJsonBody } from "@era/satellite-kit";
import { HOTEL_SESSION_KEY, type HotelRequest } from "../session";
import { PLACEMENT_FREEZE_ALLOW_PREFIXES } from "../public-api.manifest";

/**
 * Writes for a frozen org are 423. The org is the staff session when the staff
 * guard has already run, otherwise `x-era-organization-id` on a credentialed call.
 * A shared Nest guard was not added to satellite-kit: the session key is hotel-specific.
 * The kit helpers `isOrganizationPlacementFrozen` and `placementFrozenJsonBody` are used as-is.
 */
@Injectable()
export class PlacementFreezeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<HotelRequest>();
    const method = (req.method ?? "GET").toUpperCase();
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
    const path = (req.originalUrl ?? req.url ?? "/").split("?")[0];
    if (PLACEMENT_FREEZE_ALLOW_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix))) {
      return true;
    }
    const org =
      req[HOTEL_SESSION_KEY]?.organizationId?.trim() ||
      (typeof req.get === "function" ? req.get("x-era-organization-id")?.trim() : "") ||
      "";
    if (!org || !isOrganizationPlacementFrozen(org)) return true;
    throw new HttpException(placementFrozenJsonBody(), 423);
  }
}
