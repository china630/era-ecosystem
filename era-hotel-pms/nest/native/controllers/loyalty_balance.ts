import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { requestOrganizationId } from "@/lib/request-organization";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";

const CP_URL = process.env.CONTROL_PLANE_URL?.replace(/\/$/, "");
const CP_TOKEN =
  process.env.CONTROL_PLANE_SERVICE_TOKEN?.trim() ||
  process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim();

@Controller()
@UseGuards(HotelStaffGuard)
export class LoyaltyBalanceController {
  @Get("api/loyalty/balance")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.FOLIO_READ);
      const customerRef = requestUrl.searchParams.get("customerRef");
      if (!customerRef) throw new Error("customerRef required");

      const orgId = requestOrganizationId();
      if (!CP_URL || !CP_TOKEN || !orgId || orgId === "demo-org") {
        return { balance: 0, maxRedeemableAzn: 0, mode: "mock", pointsPerAzn: 100 };
      }

      const res = await fetch(
        `${CP_URL}/api/platform/loyalty/v1/points/balance?customerRef=${encodeURIComponent(customerRef)}`,
        {
          headers: {
            Authorization: `Bearer ${CP_TOKEN}`,
            "X-Organization-Id": orgId,
          },
        },
      );
      if (!res.ok) throw new Error("Balance lookup failed");
      const data = (await res.json()) as { balance?: number };
      const points = data.balance ?? 0;
      const pointsPerAzn = Number(process.env.LOYALTY_POINTS_PER_AZN ?? "100");
      return {
        balance: points,
        maxRedeemableAzn: Math.floor(points / pointsPerAzn),
        pointsPerAzn,
        mode: "live",
      };
    });
  }
}
