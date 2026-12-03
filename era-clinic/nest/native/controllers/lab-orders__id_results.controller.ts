import { Controller, HttpCode, Post, Req, Res, UseGuards, HttpException } from "@nestjs/common";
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
import {
  findLabOrderById,
  findLabResultsIdempotencyRecord,
  LIS_RESULTS_WRITTEN_ACTION,
} from "@/domain/lab/lab-order-write.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { labResultsDenied, labResultsPreservePublication } from "@/lib/lab-order-status-gates";
import { lisResultLineSchema } from "@era/contracts";
import { storeRawResults, type StoreRawResultLineInput } from "@/domain/lab/lab-raw-results.service";
import { distributeForPatient } from "@/domain/lab/lab-distributor.service";

const extraLineSchema = lisResultLineSchema;

const bodySchema = z.object({
  lines: z
    .array(
      z.object({
        code: z.string(),
        value: z.string(),
        unit: z.string().optional(),
        refMin: z.string().optional(),
        refMax: z.string().optional(),
        normTextEn: z.string().optional(),
        normTextRu: z.string().optional(),
        normTextAz: z.string().optional(),
        boundKind: z
          .enum(["INTERVAL", "UPPER_ONLY", "LOWER_ONLY", "QUALITATIVE", "ZONES"])
          .optional(),
        flag: z.enum(["NORMAL", "HIGH", "LOW", "CRITICAL"]).optional(),
      }),
    )
    .min(1),
  /** Optional LIS staff-channel provenance (ERA Lab Connector). Old clients omit it. */
  source: z
    .object({
      kind: z.literal("LIS"),
      deviceName: z.string().max(120).optional(),
      packetSha256: z.string().max(128).optional(),
    })
    .optional(),
  /** Optional replay guard: a repeated key on the same order is a no-op. */
  idempotencyKey: z.string().min(8).max(128).optional(),
  /** Additional device lines stored to lab storage (LIS staff channel). */
  extraLines: z.array(extraLineSchema).optional(),
  deviceMeta: z
    .object({
      deviceId: z.string().min(1),
      deviceName: z.string().max(120).optional(),
      idempotencyKey: z.string().min(16).max(128).optional(),
      packetSha256: z.string().max(128).optional(),
      receivedAt: z.string().optional(),
    })
    .optional(),
});

@Controller()
export class LabOrdersIdResultsController {

  @UseGuards(ClinicApiGuard)
  @Post("api/lab-orders/:id/results")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
  ) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
    const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_WRITE);
    if (denied) return clinicBody(denied);

    const { id } = httpReq.params;
    const scopeDenied = await assertLabOrderDataScope(session, id);
    if (scopeDenied) return clinicBody(scopeDenied);
    const body = bodySchema.parse(httpReq.body);
    const order = await findLabOrderById(id);
    if (!order) throw new HttpException({ error: "Lab order not found" }, 404);
    const { labAwaitingPaymentDenied } = await import("@/domain/lab/lab-order-pay-gate");
    const unpaid = labAwaitingPaymentDenied(order);
    if (unpaid) throw new HttpException({ error: unpaid.message, ...{ code: unpaid.code } }, unpaid.status);
    const statusDenied = labResultsDenied(order.status);
    if (statusDenied) {
      throw new HttpException({ error: statusDenied }, 400);
    }

    if (body.idempotencyKey) {
      const prior = await findLabResultsIdempotencyRecord(id, body.idempotencyKey);
      if (prior) {
        // Replay: no write, return current state with the originally recorded outcome.
        return {
          ...order,
          hasCritical: false,
          resultLines: [],
          savedCodes: prior.savedCodes,
          skippedCodes: prior.skippedCodes,
          idempotentReplay: true,
        };
      }
    }

    const isLis = body.source?.kind === "LIS";
    const observedAt = new Date();
    const bufferLines: StoreRawResultLineInput[] = body.lines.map((line) => ({
      organizationId: session.organizationId,
      source: "MANUAL",
      enteredByUserId: session.userId ?? null,
      lisDeviceId: body.deviceMeta?.deviceId ?? null,
      deviceName: body.deviceMeta?.deviceName ?? body.source?.deviceName ?? null,
      patientRefId: order.patientRefId,
      labOrderIdHint: id,
      deviceCode: line.code,
      valueRaw: line.value,
      unitRaw: line.unit ?? null,
      observedAt,
      idempotencyKey: body.idempotencyKey
        ? `${body.idempotencyKey}:${line.code}`
        : `manual:${id}:${line.code}:${observedAt.toISOString()}`,
    }));
  for (const extra of body.extraLines ?? []) {
    bufferLines.push({
      organizationId: session.organizationId,
      source: isLis ? "INSTRUMENT" : "MANUAL",
      enteredByUserId: session.userId ?? null,
      lisDeviceId: body.deviceMeta?.deviceId ?? null,
      deviceName: body.deviceMeta?.deviceName ?? null,
      patientRefId: order.patientRefId,
      labOrderIdHint: id,
      deviceCode: extra.deviceCode,
      deviceObxName: extra.deviceName ?? null,
      valueRaw: extra.value,
      unitRaw: extra.unit ?? null,
      observedAt,
      unitConverted: extra.unitConverted ?? false,
      idempotencyKey: body.deviceMeta?.idempotencyKey
        ? `${body.deviceMeta.idempotencyKey}:${extra.deviceCode}`
        : undefined,
    });
  }

    const buffered = await storeRawResults(bufferLines);
    await distributeForPatient(session.organizationId, order.patientRefId);

    const refreshed = await findLabOrderById(id);
    if (!refreshed) throw new HttpException({ error: "Lab order not found" }, 404);

    const savedCodes = body.lines.map((l) => l.code);
    const conflicts = await import("@/lib/prisma").then(({ prisma }) =>
      prisma.labRawResult.findMany({
        where: {
          organizationId: session.organizationId,
          labOrderIdHint: id,
          distState: "CONFLICT",
        },
        select: { deviceCode: true },
      }),
    );
    const skippedCodes = conflicts.map((c) => c.deviceCode);

    if (body.idempotencyKey || isLis) {
      await recordClinicAudit(
        { userId: session.userId ?? null },
        "LabOrder",
        id,
        LIS_RESULTS_WRITTEN_ACTION,
        {
          idempotencyKey: body.idempotencyKey ?? null,
          source: body.source ?? null,
          savedCodes,
          skippedCodes,
          bufferAccepted: buffered.accepted,
        },
      );
    }

    return {
      ...refreshed,
      hasCritical: false,
      resultLines: body.lines,
      savedCodes,
      skippedCodes,
      conflicts: skippedCodes.length > 0 ? skippedCodes : undefined,
      bufferIds: buffered.ids,
      preservePublication: labResultsPreservePublication(order.status),
    };
  
        });
  }
}
