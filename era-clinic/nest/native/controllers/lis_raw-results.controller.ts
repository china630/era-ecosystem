import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  closeRawResult,
  listRawResults,
  reassignRawResult,
  restoreRawResult,
  storeRawResults,
} from "@/domain/lab/lab-raw-results.service";
import { prisma } from "@/lib/prisma";
import { resolveConflict } from "@/domain/lab/lab-distributor.service";
import { lisRawResultsRequestSchema } from "@era/contracts";
import { mapRawResultsRequestToLines } from "@/domain/lab/lab-raw-results-mapper";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reassign"),
    patientRefId: z.string().optional(),
    labOrderIdHint: z.string().optional(),
  }),
  z.object({
    action: z.literal("resolveConflict"),
    choice: z.enum(["keep_existing", "take_raw"]),
  }),
  z.object({
    action: z.literal("close"),
    reason: z.string().min(1),
    comment: z.string().optional(),
  }),
  z.object({
    action: z.literal("restore"),
  }),
]);

@Controller()
export class LisRawResultsController {
  /** Staff session channel — machine HMAC path stays on lis_v1 `api/lis/v1/raw-results`. */
  @UseGuards(ClinicApiGuard)
  @Post("api/lis/raw-results")
  @HttpCode(200)
  async postRaw(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_WRITE);
      if (denied) return clinicBody(denied);
      const parsed = lisRawResultsRequestSchema.parse(body ?? {});
      const lines = mapRawResultsRequestToLines({
        organizationId: session.organizationId,
        body: parsed,
        enteredByUserId: session.userId,
      });
      // storeRawResults enqueues + processDueDistributionJobs (sync distribute).
      return storeRawResults(lines);
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/lis/raw-results")
  @HttpCode(200)
  async list(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW);
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const state = url.searchParams.get("state") ?? undefined;
      const items = await listRawResults({
        organizationId: session.organizationId,
        state,
        limit: Number(url.searchParams.get("limit") ?? "100"),
      });
      const conflictIds = [
        ...new Set(items.map((row) => row.conflictLabResultId).filter((id): id is string => Boolean(id))),
      ];
      const conflictRows =
        conflictIds.length > 0
          ? await prisma.labResult.findMany({
              where: { id: { in: conflictIds } },
              select: { id: true, code: true, value: true, unit: true },
            })
          : [];
      const conflictById = new Map(conflictRows.map((row) => [row.id, row]));
      return {
        items: items.map((row) => ({
          ...row,
          conflictExisting: row.conflictLabResultId
            ? conflictById.get(row.conflictLabResultId) ?? null
            : null,
        })),
      };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Patch("api/lis/raw-results/:id")
  @HttpCode(200)
  async patch(@Req() httpReq: Request, @Param("id") id: string, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_RESULTS_MATCH);
      if (denied) return clinicBody(denied);
      const parsed = patchSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      if (parsed.data.action === "reassign") {
        await reassignRawResult(
          id,
          session.organizationId,
          {
            patientRefId: parsed.data.patientRefId,
            labOrderIdHint: parsed.data.labOrderIdHint,
          },
          session.userId ?? null,
        );
        return { ok: true };
      }
      if (parsed.data.action === "resolveConflict") {
        await resolveConflict(id, session.organizationId, parsed.data.choice, session.userId ?? null);
        return { ok: true };
      }
      if (parsed.data.action === "restore") {
        await restoreRawResult(id, session.organizationId, session.userId ?? null);
        return { ok: true };
      }
      await closeRawResult(
        id,
        session.organizationId,
        parsed.data.reason,
        session.userId ?? null,
        parsed.data.comment,
      );
      return { ok: true };
    });
  }
}
