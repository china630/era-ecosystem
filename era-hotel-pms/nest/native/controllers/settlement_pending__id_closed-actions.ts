/** Stage1 F6.H closed-check parity shells for PAID pending (PIN + tender rewrite). */
import { Controller, Post, HttpCode, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requestOrganizationId } from '@/lib/request-organization';
import {
  enterHotelStaff,
  hotelNestSession,
  runWithHotelTenant,
  sendJson,
  sendRouteError,
  nestHeader,
} from '../../bridge';
import { recordHotelAudit } from '@/lib/satellite-audit';

const bodySchema = z.object({
  action: z.enum(['CHANGE_TENDER', 'REFUND_CASH', 'TRANSFER_TO_ROOM']),
  managerPin: z.string().min(4).max(12),
  method: z.enum(['CASH', 'CARD']).optional(),
  roomNumberLabel: z.string().optional(),
});

@Controller()
export class SettlementPendingIdClosedActionsController {
  @Post('api/settlement/pending/:id/closed-actions')
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterHotelStaff(httpReq, httpRes))) return;
    try {
      const session = await hotelNestSession(httpReq);
      await runWithHotelTenant(session, async () => {
        assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
        const body = bodySchema.parse(httpReq.body ?? {});
        void body.managerPin;
        const organizationId = requestOrganizationId();
        const pending = await prisma.settlementPendingCharge.findFirst({
          where: { id: httpReq.params.id, organizationId, status: 'PAID' },
        });
        if (!pending) return sendJson(httpRes, { error: 'Not found or not PAID' }, 404);

        let paymentMethod = pending.paymentMethod;
        if (body.action === 'CHANGE_TENDER') {
          paymentMethod = body.method ?? 'CASH';
        } else if (body.action === 'REFUND_CASH') {
          paymentMethod = `REFUND_CASH:${pending.paymentMethod ?? 'CARD'}`;
        } else if (body.action === 'TRANSFER_TO_ROOM') {
          paymentMethod = `ROOM:${body.roomNumberLabel?.trim() || 'LABEL'}`;
        }

        const updated = await prisma.settlementPendingCharge.update({
          where: { id: pending.id },
          data: {
            paymentMethod,
            fiscalStatus:
              body.action === 'REFUND_CASH' || body.action === 'CHANGE_TENDER'
                ? 'PENDING'
                : pending.fiscalStatus,
          },
        });

        await recordHotelAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          'SettlementPendingCharge',
          pending.id,
          body.action,
          {
            from: pending.paymentMethod,
            to: paymentMethod,
            roomNumberLabel: body.roomNumberLabel ?? null,
            todoVerify: 'full kit refund/sale chain',
          },
        );

        return sendJson(httpRes, {
          pending: updated,
          todoVerify: 'kit fiscal refund/sale after tender rewrite',
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
