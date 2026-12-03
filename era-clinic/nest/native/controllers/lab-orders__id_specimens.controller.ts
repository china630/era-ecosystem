import { Controller, Get, HttpCode, HttpException, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { clinicBody, withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { assertLabOrderDataScope } from "@/lib/auth/clinic-data-scope";
import { listSpecimensForOrder } from "@/domain/lab/lab-specimen.service";
import { findLabOrderById } from "@/domain/lab/lab-order-write.service";

@Controller()
export class LabOrdersIdSpecimensController {
  @UseGuards(ClinicApiGuard)
  @Get("api/lab-orders/:id/specimens")
  @HttpCode(200)
  async get(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_COLLECT);
      if (denied) return clinicBody(denied);
      const { id } = httpReq.params;
      const scopeDenied = await assertLabOrderDataScope(session, id);
      if (scopeDenied) return clinicBody(scopeDenied);
      const order = await findLabOrderById(id);
      if (!order) throw new HttpException({ error: "Lab order not found" }, 404);
      const specimens = await listSpecimensForOrder(id, session.organizationId);
      return { specimens };
    });
  }
}