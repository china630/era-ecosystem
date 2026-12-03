import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { lisDeviceResultsResponseSchema, lisResultSetRequestSchema } from "@era/contracts";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { ingestDeviceLines } from "@/domain/lis/lis-device-results.service";
import {
  listRecentUnrecognized,
  reassignUnreleasedDeviceResult,
} from "@/domain/lab/lab-device-results.service";
import { prisma } from "@/lib/prisma";
import { toLisHttpException } from "@/domain/lis/lis-http-error";
import { z } from "zod";

const deviceResultsBodySchema = lisResultSetRequestSchema.extend({
  labOrderId: z.string().optional(),
  deviceAlarms: z.array(z.string()).optional(),
});

const reassignBodySchema = z.object({
  patientRefId: z.string().min(1),
  visitId: z.string().min(1).optional().nullable(),
  clinicalEpisodeId: z.string().min(1).optional().nullable(),
});

@Controller()
export class LisDeviceResultsController {
  @UseGuards(ClinicApiGuard)
  @Get("api/lis/device-results/unrecognized")
  @HttpCode(200)
  async getUnrecognized(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LAB_UNRELEASED_VIEW);
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const limit = Number(url.searchParams.get("limit") ?? "50");
      const rows = await listRecentUnrecognized(session.organizationId, limit);
      return {
        items: rows.map((r) => ({
          id: r.id,
          lisDeviceId: r.lisDeviceId,
          deviceCode: r.deviceCode,
          deviceName: r.deviceName,
          receivedAt: r.receivedAt.toISOString(),
          patientRefId: r.patientRefId,
        })),
      };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/lis/device-results/:id/reassign")
  @HttpCode(200)
  async reassign(
    @Req() httpReq: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LAB_UNRELEASED_MANAGE);
      if (denied) return clinicBody(denied);
      const parsed = reassignBodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);

      const patient = await prisma.patientRef.findFirst({
        where: { id: parsed.data.patientRefId, organizationId: session.organizationId },
        select: { id: true },
      });
      if (!patient) throw new HttpException({ error: "Patient not found" }, 404);

      const outcome = await reassignUnreleasedDeviceResult(
        id,
        {
          patientRefId: parsed.data.patientRefId,
          visitId: parsed.data.visitId,
          clinicalEpisodeId: parsed.data.clinicalEpisodeId,
        },
        session.userId ?? null,
        session.organizationId,
      );
      if (!outcome.ok) {
        if (outcome.reason === "not_found") throw new HttpException({ error: "Not found" }, 404);
        throw new HttpException({ error: "Row is not unreleased" }, 409);
      }
      return { reassigned: true, patientChanged: outcome.patientChanged };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/lis/device-results")
  @HttpCode(200)
  async postDeviceResults(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_WRITE);
      if (denied) return clinicBody(denied);
      const parsed = deviceResultsBodySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);

      let patientRefId: string | null = null;
      let visitId: string | null = null;
      let clinicalEpisodeId: string | null = null;
      const labOrderId = parsed.data.labOrderId ?? parsed.data.match?.labOrderId ?? null;

      if (labOrderId) {
        const order = await prisma.labOrder.findFirst({
          where: { id: labOrderId, organizationId: session.organizationId },
          select: { patientRefId: true, visitId: true, clinicalEpisodeId: true },
        });
        if (!order) throw new HttpException({ error: "Lab order not found" }, 404);
        patientRefId = order.patientRefId;
        visitId = order.visitId;
        clinicalEpisodeId = order.clinicalEpisodeId;
      } else if (parsed.data.patientRefCode) {
        const ref = await prisma.patientRef.findFirst({
          where: { organizationId: session.organizationId, refCode: parsed.data.patientRefCode },
          select: { id: true },
        });
        if (!ref) throw new HttpException({ error: "Patient not found" }, 404);
        patientRefId = ref.id;
      } else {
        throw new HttpException({ error: "labOrderId or patientRefCode required" }, 400);
      }

      let outcome;
      try {
        outcome = await ingestDeviceLines({
          organizationId: session.organizationId,
          body: parsed.data,
          labOrderId,
          patientRefId,
          visitId,
          clinicalEpisodeId,
          approvalUserId: session.userId,
          matchMethod: parsed.data.match?.method ?? "MANUAL",
        });
      } catch (e) {
        throw toLisHttpException(e, "ingest device results failed");
      }

      return lisDeviceResultsResponseSchema.parse({
        state: "APPLIED",
        labOrderId,
        orderStatus: outcome.orderStatus,
        appliedCodes: outcome.appliedCodes,
        storedCodes: outcome.storedCodes,
        unrecognizedCodes: outcome.unrecognizedCodes,
        publish: outcome.publish,
        hasCritical: outcome.hasCritical,
        duplicate: false,
        heldReason: null,
      });
    });
  }
}