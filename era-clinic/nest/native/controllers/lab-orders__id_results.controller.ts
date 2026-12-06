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
  writeLabResultsForOrder,
} from "@/domain/lab/lab-order-write.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { labResultsDenied, labResultsPreservePublication } from "@/lib/lab-order-status-gates";
import { lisResultLineSchema } from "@era/contracts";
import {
  correctLabOrderResultsViaBuffer,
  storeRawResults,
  type StoreRawResultLineInput,
} from "@/domain/lab/lab-raw-results.service";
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
  /** Optional reason when correcting COMPLETED/PUBLISHED results (buffer version). */
  editReason: z.string().max(500).optional(),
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

    if (!session.sub) {
      throw new HttpException({ error: "Authenticated user id required" }, 401);
    }

    const isLis = body.source?.kind === "LIS";
    const observedAt = new Date();
    const preservePublication = labResultsPreservePublication(order.status);

    let bufferIds: string[] = [];
    let bufferAccepted = 0;
    let written: Awaited<ReturnType<typeof writeLabResultsForOrder>> | null = null;

    if (preservePublication) {
      const amended = await correctLabOrderResultsViaBuffer({
        organizationId: session.organizationId,
        orderId: id,
        patientRefId: order.patientRefId,
        editedByUserId: session.sub,
        lines: body.lines.map((line) => ({
          code: line.code,
          value: line.value,
          unit: line.unit,
          editReason: body.editReason,
        })),
        lisDeviceId: body.deviceMeta?.deviceId ?? null,
        deviceName: body.deviceMeta?.deviceName ?? body.source?.deviceName ?? null,
        idempotencyKey: body.idempotencyKey,
      });
      bufferIds = amended.amendments.map((a) => a.id);
      bufferAccepted = amended.amendments.length - amended.duplicates;
      const refreshed = await findLabOrderById(id);
      if (!refreshed) throw new HttpException({ error: "Lab order not found" }, 404);
      written = {
        order: refreshed,
        enrichedLines: body.lines,
        hasCritical: body.lines.some((l) => l.flag === "CRITICAL"),
        savedCodes: body.lines
          .filter((_, i) => !amended.amendments[i]?.duplicate)
          .map((line) => line.code),
        skippedCodes: [],
      };
    } else {
      written = await writeLabResultsForOrder(
        id,
        body.lines.map((line) => ({
          code: line.code,
          value: line.value,
          unit: line.unit,
          refMin: line.refMin,
          refMax: line.refMax,
          normTextEn: line.normTextEn,
          normTextRu: line.normTextRu,
          normTextAz: line.normTextAz,
          boundKind: line.boundKind,
          flag: line.flag,
        })),
        {
          preservePublication,
          entrySource: isLis ? "LIS" : "MANUAL",
          lisDeviceId: body.deviceMeta?.deviceId,
          enteredByUserId: session.sub,
        },
      );
      if (!written) throw new HttpException({ error: "Lab order not found" }, 404);
    }
    const bufferLines: StoreRawResultLineInput[] = [];
    // LIS staff channel still mirrors primary lines into the raw buffer for unmatched/rematch.
    if (isLis) {
      for (const line of body.lines) {
        bufferLines.push({
          organizationId: session.organizationId,
          source: "INSTRUMENT",
          enteredByUserId: session.sub,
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
          : `lis:${id}:${line.code}:${observedAt.toISOString()}`,
      });
    }
    }
    for (const extra of body.extraLines ?? []) {
      bufferLines.push({
        organizationId: session.organizationId,
        source: isLis ? "INSTRUMENT" : "MANUAL",
        enteredByUserId: session.sub,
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
    if (!preservePublication && bufferLines.length > 0) {
      const buffered = await storeRawResults(bufferLines);
      bufferIds = buffered.ids;
      bufferAccepted = buffered.accepted;
      await distributeForPatient(session.organizationId, order.patientRefId);
    }

    await recordClinicAudit(
      { userId: session.sub },
      "LabOrder",
      id,
      LIS_RESULTS_WRITTEN_ACTION,
      {
        idempotencyKey: body.idempotencyKey ?? null,
        source: body.source ?? { kind: "MANUAL" },
        savedCodes: written.savedCodes,
        skippedCodes: written.skippedCodes,
        bufferAccepted,
        preservePublication,
        viaBufferCorrection: preservePublication,
      },
    );

    return {
      ...written.order,
      hasCritical: written.hasCritical,
      resultLines: written.enrichedLines,
      savedCodes: written.savedCodes,
      skippedCodes: written.skippedCodes,
      conflicts: written.skippedCodes.length > 0 ? written.skippedCodes : undefined,
      bufferIds,
      preservePublication,
    };
  
        });
  }
}
