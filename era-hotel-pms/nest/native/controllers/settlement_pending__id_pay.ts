/** Lifted from era-hotel-pms/nest/generated/settlement_pending__id_pay.ts. Domain body unchanged. */
import { Controller, Get, Post, Put, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { pendingPayBodySchema } from '@/lib/settlement-pending-pay.schema';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { payPendingCharge } from '@/lib/services/settlement-hub.service';
import { enterHotelStaff, hotelNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithHotelTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, sendRouteError } from "../../bridge";

@Controller()
export class SettlementPendingIdPayController {
  @Post("api/settlement/pending/:id/pay")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterHotelStaff(httpReq, httpRes))) return;
    try {
      const session = await hotelNestSession(httpReq);
      const web = await runWithHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const body = pendingPayBodySchema.parse(httpReq.body);
    const paid = await payPendingCharge({
      pendingId: id,
      paymentMethod: body.paymentMethod,
      amount: body.amount,
      tenders: body.tenders,
    });
    return sendJson(httpRes, serialize(paid));
  
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
    }
}
