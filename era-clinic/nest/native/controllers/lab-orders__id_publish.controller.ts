import { Controller, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import {
  withClinicStaff,
  clinicBody,
} from "../../bridge";
import { z } from "zod";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { assertLabOrderDataScope } from "@/lib/auth/clinic-data-scope";
import { findLabOrderWithPatientVisit, publishLabOrder } from "@/domain/lab/lab-order-write.service";


const bodySchema = z.object({
  homeDelivery: z.boolean().optional(),
  customHostname: z.string().optional(),
});

@Controller()
export class LabOrdersIdPublishController {

  @UseGuards(ClinicApiGuard)
  @Post("api/lab-orders/:id/publish")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
  ) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
    const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_PUBLISH);
    if (denied) return clinicBody(denied);

    const { id } = httpReq.params;
    const scopeDenied = await assertLabOrderDataScope(session, id);
    if (scopeDenied) return clinicBody(scopeDenied);
    const body = bodySchema.parse((httpReq.body ?? {}));
    const order = await findLabOrderWithPatientVisit(id);
    if (!order) throw new HttpException({ error: "Lab order not found" }, 404);
    try {
      const published = await publishLabOrder(id, {
        homeDelivery: body.homeDelivery,
        customHostname: body.customHostname,
        actorUserId: session.userId,
      });
      return published;
    } catch (err) {
      if (err instanceof Error) {
        const code = (err as Error & { code?: string }).code;
        const status = (err as Error & { status?: number }).status;
        if (status) {
          throw new HttpException({ error: err.message, ...(code ? { code } : {}) }, status);
        }
        throw new HttpException({ error: err.message }, 400);
      }
      throw err;
    }
  
        });
  }
}
