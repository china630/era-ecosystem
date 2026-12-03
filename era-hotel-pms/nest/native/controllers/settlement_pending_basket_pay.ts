/** Lifted from era-hotel-pms/nest/generated/settlement_pending_basket_pay.ts. Domain body unchanged. */
import { Controller, Get, Post, Put, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { pendingBasketPayBodySchema } from '@/lib/settlement-pending-pay.schema';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { payPendingBasket } from '@/lib/services/settlement-hub.service';
import { enterHotelStaff, hotelNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithHotelTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, sendRouteError } from "../../bridge";

@Controller()
export class SettlementPendingBasketPayController {
  @Post("api/settlement/pending/basket/pay")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterHotelStaff(httpReq, httpRes))) return;
    try {
      const session = await hotelNestSession(httpReq);
      const web = await runWithHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const body = pendingBasketPayBodySchema.parse(httpReq.body);
    const paid = await payPendingBasket({
      basketRef: body.basketRef,
      paymentMethod: body.paymentMethod,
      tenders: body.tenders,
    });
    return sendJson(httpRes, paid);
  
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
    }
}
