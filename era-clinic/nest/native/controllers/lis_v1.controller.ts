import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Param,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { createReadStream, statSync } from "node:fs";
import {
  lisHeartbeatRequestSchema,
  lisPairRequestSchema,
  lisPrintJobAckSchema,
  lisProfileSuggestionRequestSchema,
  lisResultSetRequestSchema,
  lisRawResultsRequestSchema,
  lisStaffVerifyRequestSchema,
  lisUnmatchedSyncRequestSchema,
  lisUpdateReportSchema,
} from "@era/contracts";
import {
  authenticateLisConnector,
  LisConnectorAuthError,
  touchConnectorHeartbeat,
} from "@/domain/lis/lis-connector-auth.service";
import { pairLisConnector } from "@/domain/lis/lis-pairing.service";
import {
  buildConnectorConfig,
  resolveOrganizationIdFromPairCode,
} from "@/domain/lis/lis-connector-config.service";
import { ingestLisResultSet } from "@/domain/lis/lis-ingest.service";
import { mapRawResultsRequestToLines } from "@/domain/lab/lab-raw-results-mapper";
import { storeRawResults } from "@/domain/lab/lab-raw-results.service";
import { distributeForPatient } from "@/domain/lab/lab-distributor.service";
import { syncLisUnmatchedItems } from "@/domain/lis/lis-unmatched.service";
import {
  ackPrintJob,
  pollNextPrintJob,
} from "@/domain/lis/lis-print-job.service";
import {
  findWorklistByBarcode,
  listWorklistDelta,
  searchWorklist,
} from "@/domain/lis/lis-worklist.service";
import {
  createProfileSuggestion,
  listLisProfileTemplates,
} from "@/domain/lis/lis-profile-template.service";
import { verifyLisStaffPin } from "@/domain/lis/lis-staff-verify.service";
import {
  checkConnectorUpdate,
  openReleaseFileStream,
  reportConnectorUpdate,
} from "@/domain/lis/lis-update.service";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { toLisHttpException } from "@/domain/lis/lis-http-error";

function rawBody(req: Request): string {
  const buf = (req as Request & { rawBody?: Buffer | string }).rawBody;
  if (typeof buf === "string") return buf;
  if (Buffer.isBuffer(buf)) return buf.toString("utf8");
  return JSON.stringify(req.body ?? {});
}

async function authLis(
  req: Request,
  authorization: string | undefined,
  signature: string | undefined,
  timestamp: string | undefined,
) {
  try {
    return await authenticateLisConnector(authorization, rawBody(req), signature, timestamp);
  } catch (err) {
    if (err instanceof LisConnectorAuthError) {
      if (err.code === "REVOKED") {
        throw new HttpException(
          {
            error: "REVOKED",
            message: err.message,
            status: err.status ?? "REVOKED",
            statusReason: err.statusReason ?? null,
          },
          401,
        );
      }
      throw new HttpException(
        {
          error: err.message,
          ...(err.status ? { status: err.status, statusReason: err.statusReason ?? null } : {}),
        },
        401,
      );
    }
    throw err;
  }
}

@Controller()
export class LisV1Controller {
  @Post("api/lis/v1/pair")
  @HttpCode(200)
  async pair(@Body() body: unknown) {
    const parsed = lisPairRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    const organizationId = await resolveOrganizationIdFromPairCode(parsed.data.orgCode);
    if (!organizationId) throw new HttpException({ error: "Unknown organization code" }, 404);
    try {
      const result = await pairLisConnector({
        organizationId,
        pairingCode: parsed.data.pairingCode,
        machineFingerprint: parsed.data.machineFingerprint,
        appVersion: parsed.data.appVersion,
      });
      return {
        connectorId: result.connectorId,
        token: result.token,
        organization: { id: result.organizationId },
        organizationId: result.organizationId,
      };
    } catch (err) {
      throw toLisHttpException(err, "Pair failed");
    }
  }

  @Get("api/lis/v1/config")
  @HttpCode(200)
  async config(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const { config, etag } = await buildConnectorConfig(auth.organizationId, auth.id);
    res.setHeader("ETag", etag);
    return config;
  }

  @Post("api/lis/v1/heartbeat")
  @HttpCode(200)
  async heartbeat(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Body() body: unknown,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const parsed = lisHeartbeatRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    const appVersion = parsed.data.version || parsed.data.appVersion;
    const snap = {
      appVersion,
      configVersion: parsed.data.configVersion,
      queueDepth: parsed.data.queueDepth,
      devices: parsed.data.devices,
      printer: parsed.data.printer,
      updateStatus: parsed.data.updateStatus,
      receivedAt: new Date().toISOString(),
    };
    await touchConnectorHeartbeat(auth.id, {
      appVersion,
      printerName: parsed.data.printer?.name,
      printerLanguage: parsed.data.printer?.language,
      heartbeat: snap,
    });
    if (parsed.data.updateStatus) {
      await prisma.lisConnector.update({
        where: { id: auth.id },
        data: { updateStatus: parsed.data.updateStatus } as Parameters<
          typeof prisma.lisConnector.update
        >[0]["data"],
      });
    }
    const { etag } = await buildConnectorConfig(auth.organizationId, auth.id);
    return {
      serverTime: new Date().toISOString(),
      configVersion: etag,
      commands: [],
    };
  }

  @Get("api/lis/v1/worklist")
  @HttpCode(200)
  async worklist(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Query("since") since?: string,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    return runWithSatelliteTenant({ organizationId: auth.organizationId }, () =>
      listWorklistDelta(auth.organizationId, since),
    );
  }

  @Get("api/lis/v1/worklist/by-barcode/:barcode")
  @HttpCode(200)
  async worklistBarcode(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Param("barcode") barcode: string,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const item = await runWithSatelliteTenant({ organizationId: auth.organizationId }, () =>
      findWorklistByBarcode(auth.organizationId, barcode),
    );
    if (!item) throw new HttpException(null, 404);
    return item;
  }

  @Get("api/lis/v1/worklist/search")
  @HttpCode(200)
  async worklistSearch(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Query("q") q?: string,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    return runWithSatelliteTenant({ organizationId: auth.organizationId }, () =>
      searchWorklist(auth.organizationId, q ?? ""),
    );
  }

  @Get("api/lis/v1/print-jobs/next")
  @HttpCode(200)
  async printNext(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Query("wait") wait?: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const waitSec = Number(wait ?? "0");
    const job = await pollNextPrintJob(auth.id, auth.organizationId, waitSec);
    if (!job) {
      res.status(204);
      return;
    }
    return job;
  }

  @Post("api/lis/v1/print-jobs/:id/ack")
  @HttpCode(200)
  async printAck(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const parsed = lisPrintJobAckSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    await ackPrintJob(auth.id, auth.organizationId, id, parsed.data.status, parsed.data.error);
    return { ok: true };
  }

  @Post("api/lis/v1/unmatched")
  @HttpCode(200)
  async unmatchedV1(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Body() body: unknown,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const parsed = lisUnmatchedSyncRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    return runWithSatelliteTenant({ organizationId: auth.organizationId }, () =>
      syncLisUnmatchedItems(auth.organizationId, auth.id, parsed.data),
    );
  }

  @Post("api/lis/v1/raw-results")
  @HttpCode(200)
  async rawResults(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Body() body: unknown,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const parsed = lisRawResultsRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    return runWithSatelliteTenant({ organizationId: auth.organizationId }, async () => {
      const lines = mapRawResultsRequestToLines({
        organizationId: auth.organizationId,
        connectorId: auth.id,
        body: parsed.data,
      });
      const outcome = await storeRawResults(lines);
      const patientRef = lines.find((l) => l.patientRefId)?.patientRefId;
      if (patientRef) await distributeForPatient(auth.organizationId, patientRef);
      return outcome;
    });
  }

  @Post("api/lis/v1/result-sets")
  @HttpCode(200)
  async resultSets(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Body() body: unknown,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const parsed = lisResultSetRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    return runWithSatelliteTenant({ organizationId: auth.organizationId }, () =>
      ingestLisResultSet(auth.organizationId, auth.id, parsed.data),
    );
  }

  @Post("api/lis/v1/staff/verify")
  @HttpCode(200)
  async staffVerify(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Body() body: unknown,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const parsed = lisStaffVerifyRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    const result = await verifyLisStaffPin({
      organizationId: auth.organizationId,
      staffLogin: parsed.data.staffLogin,
      pin: parsed.data.pin,
    });
    if (!result.ok) throw new HttpException({ error: result.error }, 401);
    return {
      userId: result.userId,
      displayName: result.displayName,
      permissions: result.permissions,
      verifiedOffline: result.verifiedOffline,
    };
  }

  @Get("api/lis/v1/profile-templates")
  @HttpCode(200)
  async profileTemplates(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Query("since") since?: string,
    @Query("summary") summary?: string,
    @Query("category") category?: string,
  ) {
    await authLis(req, authorization, signature, timestamp);
    const items = await listLisProfileTemplates({
      since,
      category,
      summary: summary === "1" || summary === "true",
    });
    return { items, serverTime: new Date().toISOString() };
  }

  @Post("api/lis/v1/profile-suggestions")
  @HttpCode(200)
  async profileSuggestions(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
    @Body() body: unknown,
  ) {
    const auth = await authLis(req, authorization, signature, timestamp);
    const parsed = lisProfileSuggestionRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    const row = await createProfileSuggestion({
      organizationId: auth.organizationId,
      connectorId: auth.id,
      deviceId: parsed.data.deviceId,
      draft: parsed.data.draft,
      note: parsed.data.note,
    });
    return { id: row.id, status: row.status };
  }

  @Post("api/lis/v1/diagnostics")
  @HttpCode(202)
  async diagnostics(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestamp: string | undefined,
  ) {
    await authLis(req, authorization, signature, timestamp);
    // Multipart raw capture upload lands in a later wave; accept auth + acknowledge.
    return { accepted: false, error: "Diagnostics upload storage not configured" };
  }

  @Get("api/lis/v1/update/check")
  @HttpCode(200)
  async updateCheck(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestampHeader: string | undefined,
    @Query("version") version?: string,
    @Query("channel") channel?: string,
  ) {
    const auth = await authLis(req, authorization, signature, timestampHeader);
    const ver = (version || "").trim();
    if (!ver) throw new HttpException({ error: "version required" }, 400);
    return checkConnectorUpdate(auth.id, auth.organizationId, ver, channel);
  }

  @Get("api/lis/v1/update/download/:id")
  @HttpCode(200)
  async updateDownload(
    @Req() req: Request,
    @Res() res: Response,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestampHeader: string | undefined,
    @Param("id") id: string,
  ) {
    const auth = await authLis(req, authorization, signature, timestampHeader);
    const opened = await openReleaseFileStream(id, auth.organizationId);
    if (!opened) throw new HttpException({ error: "Not found" }, 404);
    const { path, size, release } = opened;
    const range = req.headers.range;
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="era-lab-connector-${release.version}.exe"`,
    );
    res.setHeader("Accept-Ranges", "bytes");
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!m) throw new HttpException({ error: "Invalid Range" }, 416);
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Number(m[2]) : size - 1;
      if (start >= size || end >= size || start > end) {
        throw new HttpException({ error: "Invalid Range" }, 416);
      }
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
      res.setHeader("Content-Length", String(end - start + 1));
      createReadStream(path, { start, end }).pipe(res);
      return;
    }
    const st = statSync(path);
    res.setHeader("Content-Length", String(st.size));
    createReadStream(path).pipe(res);
  }

  @Post("api/lis/v1/update/report")
  @HttpCode(200)
  async updateReport(
    @Req() req: Request,
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-era-signature") signature: string | undefined,
    @Headers("x-era-timestamp") timestampHeader: string | undefined,
    @Body() body: unknown,
  ) {
    const auth = await authLis(req, authorization, signature, timestampHeader);
    const parsed = lisUpdateReportSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
    return reportConnectorUpdate(auth.id, auth.organizationId, parsed.data);
  }
}