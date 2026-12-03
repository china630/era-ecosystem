import type { LabResultEntrySource, Prisma, LabResultSource } from "@prisma/client";
import { type SatelliteTransactionClient } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  assertLabOrderCanCreate,
  findPatientLabConflict,
  lockPatientForLabCreate,
} from "@/domain/lab/lab-order-conflict.service";
import {
  applyAnalyteNormToLine,
  enrichResultLines,
  hasCriticalFlag,
  type ResultLineInput,
} from "@/lib/lab-result-flags";
import type { AnalyteBoundKind } from "@/lib/lab-analyte-norms";

export type { ResultLineInput };

/** Thrown when over-quota labs are blocked by `procedureOverQuotaPolicy`. */
export const LAB_OVER_QUOTA_BLOCKED = "LAB_OVER_QUOTA_BLOCKED";
/** Thrown when a fresh guest blank already covers this lab on the episode. */
export const LAB_BROUGHT_IN_COVERS = "LAB_BROUGHT_IN_COVERS";

type Tx = SatelliteTransactionClient;

type RawResultLine = {
  code?: string;
  analyte?: string;
  value: string;
  unit?: string;
  refMin?: string | number;
  refMax?: string | number;
  normTextEn?: string | null;
  normTextRu?: string | null;
  normTextAz?: string | null;
  boundKind?: AnalyteBoundKind;
  flag?: string;
};

type ServiceWithAnalytes = Prisma.DiagnosticServiceGetPayload<{
  include: { analytes: { include: { valueOptions: true } } };
}>;

type ResultTargetItem = {
  id: string;
  diagnosticService: { analytes: { code: string }[] } | null;
};

const labOrderFullInclude = {
  patientRef: true,
  visit: true,
  items: {
    include: {
      diagnosticService: { include: { modality: true } },
      results: true,
    },
    orderBy: { sortOrder: "asc" },
  },
} satisfies Prisma.LabOrderInclude;

/** Normalizes loose create/import result-line shapes into the enrichable line format. */
export function normalizeResultLines(raw: RawResultLine[]): ResultLineInput[] {
  return raw.map((r) => ({
    code: r.code ?? r.analyte ?? "value",
    value: r.value,
    unit: r.unit,
    refMin: r.refMin != null ? String(r.refMin) : undefined,
    refMax: r.refMax != null ? String(r.refMax) : undefined,
    normTextEn: r.normTextEn ?? undefined,
    normTextRu: r.normTextRu ?? undefined,
    normTextAz: r.normTextAz ?? undefined,
    boundKind: r.boundKind,
    flag: normalizeFlag(r.flag),
  }));
}

function normalizeFlag(flag?: string): ResultLineInput["flag"] {
  return flag === "HIGH" || flag === "LOW" || flag === "CRITICAL" || flag === "NORMAL"
    ? flag
    : undefined;
}

/** Resolves DiagnosticService rows (with analytes) by catalog code or serviceCode, keyed by both. */
export async function resolveDiagnosticServicesByCodes(
  codes: string[],
): Promise<Map<string, ServiceWithAnalytes>> {
  if (codes.length === 0) return new Map();
  const rows = await prisma.diagnosticService.findMany({
    where: { OR: [{ code: { in: codes } }, { serviceCode: { in: codes } }] },
    include: {
      analytes: { include: { valueOptions: { orderBy: { sortOrder: "asc" } } } },
    },
  });
  const map = new Map<string, ServiceWithAnalytes>();
  for (const row of rows) {
    map.set(row.code, row);
    map.set(row.serviceCode, row);
  }
  return map;
}

type AnalyteNormRow = {
  code: string;
  boundKind?: AnalyteBoundKind | null;
  refMin?: string | null;
  refMax?: string | null;
  refMinFemale?: string | null;
  refMaxFemale?: string | null;
  refMinMale?: string | null;
  refMaxMale?: string | null;
  normTextEn?: string | null;
  normTextRu?: string | null;
  normTextAz?: string | null;
  zonesJson?: string | null;
  valueType?: string | null;
  valueOptions?: { code: string; sortOrder: number }[];
};

function mergeLinesWithCatalog(
  lines: ResultLineInput[],
  servicesByCode: Map<string, ServiceWithAnalytes>,
  sex?: string | null,
): ResultLineInput[] {
  const analyteByCode = new Map<string, AnalyteNormRow>();
  for (const svc of servicesByCode.values()) {
    for (const a of svc.analytes) {
      if (!analyteByCode.has(a.code)) analyteByCode.set(a.code, a);
    }
  }
  return lines.map((line) => {
    const analyte = analyteByCode.get(line.code);
    if (!analyte) return { ...line, sex: sex ?? line.sex };
    const expected =
      analyte.valueType === "QUALITATIVE"
        ? [...(analyte.valueOptions ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)[0]?.code
        : undefined;
    return applyAnalyteNormToLine(
      line,
      {
        boundKind: analyte.boundKind ?? undefined,
        refMin: analyte.refMin,
        refMax: analyte.refMax,
        refMinFemale: analyte.refMinFemale,
        refMaxFemale: analyte.refMaxFemale,
        refMinMale: analyte.refMinMale,
        refMaxMale: analyte.refMaxMale,
        normTextEn: analyte.normTextEn,
        normTextRu: analyte.normTextRu,
        normTextAz: analyte.normTextAz,
        zonesJson: analyte.zonesJson,
        valueType: analyte.valueType,
        expectedOptionCode: expected,
      },
      sex,
    );
  });
}

/** Picks the item whose service analytes include the line code; falls back to the first item. */
function pickItemForCode<T extends ResultTargetItem>(items: T[], code: string): T | undefined {
  const match = items.find((it) =>
    it.diagnosticService?.analytes.some((a) => a.code === code),
  );
  return match ?? items[0];
}

/** Creates one LabOrderItem per code, resolving the DiagnosticService link when the code matches the catalog. */
async function createOrderItems(
  tx: Tx,
  labOrderId: string,
  codes: string[],
  servicesByCode: Map<string, ServiceWithAnalytes>,
  stamps?: Map<string, { inPackage: boolean; packageQuotaCode: string | null }>,
  amountsByCode?: Record<string, number>,
): Promise<Array<ResultTargetItem>> {
  const items: Array<ResultTargetItem> = [];
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    const svc = servicesByCode.get(code);
    const stamp = stamps?.get(code);
    const amountNet =
      amountsByCode && Object.prototype.hasOwnProperty.call(amountsByCode, code)
        ? Number(amountsByCode[code] ?? 0)
        : 0;
    const item = await tx.labOrderItem.create({
      data: {
        labOrderId,
        diagnosticServiceId: svc?.id,
        serviceCode: code,
        sortOrder: i,
        amountNet,
        inPackage: stamp?.inPackage ?? false,
        packageQuotaCode: stamp?.packageQuotaCode ?? null,
      },
    });
    items.push({
      id: item.id,
      diagnosticService: svc ? { analytes: svc.analytes } : null,
    });
  }
  return items;
}

/** Creates fresh LabResult rows for enriched lines, distributing across items by analyte code. */
async function createResultsForItems(
  tx: Tx,
  items: ResultTargetItem[],
  lines: ResultLineInput[],
): Promise<void> {
  if (items.length === 0) return;
  for (const line of lines) {
    const target = pickItemForCode(items, line.code);
    if (!target) continue;
    await tx.labResult.create({
      data: {
        labOrderItemId: target.id,
        code: line.code,
        value: line.value,
        unit: line.unit,
        refMin: line.refMin,
        refMax: line.refMax,
        normTextEn: line.normTextEn,
        normTextRu: line.normTextRu,
        normTextAz: line.normTextAz,
        flag: line.flag ?? "NORMAL",
      },
    });
  }
}

type ResultWriteMeta = {
  enteredByUserId?: string | null;
  entrySource?: LabResultEntrySource;
  lisDeviceId?: string;
  lisResultSetId?: string;
  /**
   * When true, a line whose code is not an analyte of any catalog-backed order item is skipped
   * instead of falling back to the first item (LIS staff channel: "not in the order").
   */
  strictAnalyteMatch?: boolean;
};

export type UpsertResultsOutcome = {
  savedCodes: string[];
  skippedCodes: string[];
};

/** Upserts LabResult rows (by labOrderItemId+code) so results entry stays editable up to publish. */
async function upsertResultsForItems(
  tx: Tx,
  items: ResultTargetItem[],
  lines: ResultLineInput[],
  meta?: ResultWriteMeta,
): Promise<UpsertResultsOutcome> {
  const savedCodes: string[] = [];
  const skippedCodes: string[] = [];
  if (items.length === 0) {
    for (const line of lines) {
      if (!skippedCodes.includes(line.code)) skippedCodes.push(line.code);
    }
    return { savedCodes, skippedCodes };
  }
  const organizationId = requestOrganizationId();
  const hasCatalogAnalytes = items.some((it) => (it.diagnosticService?.analytes.length ?? 0) > 0);
  for (const line of lines) {
    let target = pickItemForCode(items, line.code);
    if (
      target &&
      meta?.strictAnalyteMatch &&
      hasCatalogAnalytes &&
      !target.diagnosticService?.analytes.some((a) => a.code === line.code)
    ) {
      target = undefined;
    }
    if (!target) {
      if (!skippedCodes.includes(line.code)) skippedCodes.push(line.code);
      continue;
    }
    if (!savedCodes.includes(line.code)) savedCodes.push(line.code);
    await tx.labResult.upsert({
      where: { labOrderItemId_code: { labOrderItemId: target.id, code: line.code } },
      create: {
        organizationId,
        labOrderItemId: target.id,
        code: line.code,
        value: line.value,
        unit: line.unit,
        refMin: line.refMin,
        refMax: line.refMax,
        normTextEn: line.normTextEn,
        normTextRu: line.normTextRu,
        normTextAz: line.normTextAz,
        flag: line.flag ?? "NORMAL",
        entrySource: meta?.entrySource ?? "MANUAL",
        lisDeviceId: meta?.lisDeviceId ?? null,
        lisResultSetId: meta?.lisResultSetId ?? null,
        enteredByUserId: meta?.enteredByUserId ?? null,
        enteredAt: meta?.enteredByUserId ? new Date() : undefined,
      },
      update: {
        value: line.value,
        unit: line.unit,
        refMin: line.refMin,
        refMax: line.refMax,
        normTextEn: line.normTextEn,
        normTextRu: line.normTextRu,
        normTextAz: line.normTextAz,
        flag: line.flag ?? "NORMAL",
        entrySource: meta?.entrySource ?? undefined,
        lisDeviceId: meta?.lisDeviceId ?? undefined,
        lisResultSetId: meta?.lisResultSetId ?? undefined,
        ...(meta?.enteredByUserId
          ? { enteredByUserId: meta.enteredByUserId, enteredAt: new Date() }
          : {}),
      },
    });
  }
  return { savedCodes, skippedCodes };
}

export type CreateLabOrderWithItemsParams = {
  patientRefId: string;
  visitId?: string;
  clinicalEpisodeId?: string;
  codes: string[];
  amountNet?: number;
  /** Optional per-code amounts; when omitted with episode, resolved via entitlement charge. */
  amountsByCode?: Record<string, number>;
  source?: LabResultSource;
  resultDate?: Date;
  fasting?: boolean;
  scheduledCollectionAt?: Date;
  /** Raw (un-enriched) result lines; only used when source is EXTERNAL. */
  resultLines?: RawResultLine[];
  /** Allow repeat when a prior PUBLISHED/COMPLETED order exists on the episode. */
  confirmRepeat?: boolean;
  patientOrigin?: "WALK_IN" | "IN_HOUSE";
  /**
   * Paid diagnostic / lab extra: skip package stamp, keep settledAt null, stamp
   * inPackage=false on header and items.
   */
  forcePaid?: boolean;
  /**
   * Package auto-apply (analyses + diagnostics): force inPackage burn on this
   * quota block even when entitlement resolve has not caught up yet.
   * Ignored when forcePaid is set.
   */
  packageStamp?: { packageQuotaCode: string } | null;
  prescribedByPractitionerId?: string | null;
  reservationId?: string | null;
  roomNumber?: string | null;
  paymentReceiptRef?: string | null;
  /** Paid lab created when the episode opens. Lab sees it before pay; checkout does not cancel it. */
  autoPaidStay?: boolean;
};

/**
 * Creates a LabOrder + one LabOrderItem per code. When source is EXTERNAL and resultLines are
 * supplied, also creates LabResult rows (distributed by analyte code, else the first item) and
 * dual-writes the legacy resultJson snapshot.
 */
export async function createLabOrderWithItems(
  params: CreateLabOrderWithItemsParams,
): Promise<Prisma.LabOrderGetPayload<{ include: typeof labOrderFullInclude }>> {
  const codes = params.codes;
  if (params.clinicalEpisodeId) {
    const { freshBroughtInCodes } = await import("@/domain/lab/brought-in-result");
    const covered = await freshBroughtInCodes(params.clinicalEpisodeId);
    const blocked = codes.filter((code) => covered.has(code));
    if (blocked.length > 0) {
      const err = new Error(
        `A fresh brought-in blank already covers ${blocked.join(", ")}`,
      );
      (err as Error & { code?: string }).code = LAB_BROUGHT_IN_COVERS;
      throw err;
    }
  }
  const servicesByCode = await resolveDiagnosticServicesByCodes(codes);
  const isExternal = params.source === "EXTERNAL";
  const patientSex =
    isExternal && params.resultLines?.length
      ? (
          await prisma.patientRef.findUnique({
            where: { id: params.patientRefId },
            select: { sex: true },
          })
        )?.sex
      : undefined;
  const enrichedLines =
    isExternal && params.resultLines?.length
      ? enrichResultLines(
          mergeLinesWithCatalog(
            normalizeResultLines(params.resultLines),
            servicesByCode,
            patientSex,
          ),
        )
      : [];

  const stamps = new Map<string, { inPackage: boolean; packageQuotaCode: string | null }>();
  const amountsByCode: Record<string, number> = { ...(params.amountsByCode ?? {}) };
  let resolvedOrigin: "WALK_IN" | "IN_HOUSE" = params.patientOrigin ?? "IN_HOUSE";
  let reservationId = params.reservationId ?? null;
  let roomNumber = params.roomNumber ?? null;
  const overQuotaCodes: string[] = [];
  const forcePaid = params.forcePaid === true;

  if (params.clinicalEpisodeId) {
    const episode = await prisma.clinicalEpisode.findUnique({
      where: { id: params.clinicalEpisodeId },
      select: { patientOrigin: true, reservationId: true, roomNumber: true },
    });
    if (episode?.patientOrigin === "WALK_IN") resolvedOrigin = "WALK_IN";
    else if (params.patientOrigin) resolvedOrigin = params.patientOrigin;
    else if (episode?.patientOrigin === "IN_HOUSE") resolvedOrigin = "IN_HOUSE";
    if (reservationId == null) reservationId = episode?.reservationId ?? null;
    if (roomNumber == null) roomNumber = episode?.roomNumber ?? null;
  }

  {
    const { resolvePackageStampForEpisode } = await import(
      "@/domain/sanatorium/entitlement-usage.service"
    );
    const { applyPriceMissingFallback, resolveEntitlementCharge } = await import(
      "@/domain/sanatorium/entitlement-charge.service"
    );

    // Runs without an episode too: no package can apply, so every code must carry
    // its list price instead of the silent 0 that used to be written.
    const forcedQuota =
      !forcePaid && params.packageStamp?.packageQuotaCode?.trim()
        ? params.packageStamp.packageQuotaCode.trim()
        : null;
    for (const code of codes) {
      let stamp: { inPackage: true; packageQuotaCode: string } | null = null;
      if (forcedQuota) {
        stamp = { inPackage: true, packageQuotaCode: forcedQuota };
      } else if (!forcePaid && params.clinicalEpisodeId) {
        stamp = await resolvePackageStampForEpisode({
          episodeId: params.clinicalEpisodeId,
          serviceCode: code,
        });
      }
      if (stamp) {
        stamps.set(code, {
          inPackage: true,
          packageQuotaCode: stamp.packageQuotaCode,
        });
      } else if (forcePaid) {
        stamps.set(code, { inPackage: false, packageQuotaCode: null });
      }
      if (!Object.prototype.hasOwnProperty.call(amountsByCode, code)) {
        const charge = applyPriceMissingFallback(
          await resolveEntitlementCharge({
            episodeId: params.clinicalEpisodeId,
            patientOrigin: resolvedOrigin,
            quotaCode: stamp?.packageQuotaCode,
            serviceCode: code,
            // false = explicit paid (forcePaid); omit when unknown so charge can
            // still resolve awaiting_package / package stamp.
            inPackage: forcePaid ? false : stamp ? true : undefined,
          }),
          { serviceCode: code, where: "lab" },
        );
        amountsByCode[code] = charge.amountNet;
        if (charge.overQuota) overQuotaCodes.push(code);
      }
    }
  }

  if (forcePaid) {
    const missing = codes.filter((code) => !(Number(amountsByCode[code]) > 0));
    if (missing.length > 0) {
      const err = new Error(`Lab ${missing.join(", ")} has no price`);
      (err as Error & { code?: string }).code = "NO_PRICE";
      throw err;
    }
  }

  if (overQuotaCodes.length > 0) {
    const { getSchedulingSettings } = await import(
      "@/domain/settings/scheduling-settings"
    );
    const settings = await getSchedulingSettings();
    if (settings.procedureOverQuotaPolicy === "BLOCK") {
      const err = new Error(
        `Package quota exceeded for ${overQuotaCodes.join(", ")} — lab order blocked`,
      );
      (err as Error & { code?: string }).code = LAB_OVER_QUOTA_BLOCKED;
      throw err;
    }
    console.warn("[lab-order] over-quota codes charged at list price", overQuotaCodes);
  }

  const orderAmountNet =
    params.amountNet ??
    Object.values(amountsByCode).reduce((sum, n) => sum + Number(n || 0), 0);
  const headerInPackage = !forcePaid && [...stamps.values()].some((s) => s.inPackage);
  const releaseAfterPay =
    params.autoPaidStay === true ||
    (!headerInPackage &&
      [...servicesByCode.values()].some((service) => service.guestBlankRelease === "AFTER_PAYMENT"));
  const headerQuota =
    [...stamps.values()].find((s) => s.inPackage && s.packageQuotaCode)?.packageQuotaCode ??
    null;

  const orderId = await prisma.$transaction(async (tx) => {
    await lockPatientForLabCreate(tx, params.patientRefId);
    let conflict = await findPatientLabConflict(params.patientRefId, codes, tx);
    if (params.autoPaidStay && conflict) {
      const existing = await tx.labOrder.findUnique({ where: { id: conflict.orderId } });
      const sameEpisode =
        !params.clinicalEpisodeId || existing?.clinicalEpisodeId === params.clinicalEpisodeId;
      if (existing && existing.status !== "CANCELLED" && sameEpisode) {
        const openUnpaid =
          !existing.inPackage &&
          !existing.settledAt &&
          existing.status !== "PUBLISHED" &&
          existing.status !== "COMPLETED";
        if (openUnpaid) {
          await tx.labOrder.update({
            where: { id: existing.id },
            data: { amountNet: orderAmountNet, releaseAfterPay: true, autoPaidStay: true },
          });
        }
        return existing.id;
      }
    } else if (forcePaid && releaseAfterPay && conflict) {
      const existing = await tx.labOrder.findUnique({ where: { id: conflict.orderId } });
      if (existing && !existing.inPackage && !existing.settledAt) {
        await tx.labOrder.update({
          where: { id: existing.id },
          data: { amountNet: orderAmountNet, releaseAfterPay: true },
        });
      }
      if (existing) return existing.id;
    }
    assertLabOrderCanCreate(conflict, params.confirmRepeat);
    const created = await tx.labOrder.create({
      data: {
        organizationId: requestOrganizationId(),
        patientRefId: params.patientRefId,
        visitId: params.visitId,
        clinicalEpisodeId: params.clinicalEpisodeId,
        testCode: codes.join(","),
        amountNet: orderAmountNet,
        source: params.source ?? "IN_HOUSE",
        resultDate: params.resultDate,
        fasting: params.fasting ?? false,
        scheduledCollectionAt: params.scheduledCollectionAt,
        inPackage: headerInPackage,
        packageQuotaCode: headerQuota,
        releaseAfterPay,
        autoPaidStay: params.autoPaidStay === true,
        prescribedByPractitionerId: params.prescribedByPractitionerId ?? undefined,
        paymentReceiptRef: params.paymentReceiptRef ?? undefined,
        reservationId: reservationId ?? undefined,
        roomNumber: roomNumber ?? undefined,
        patientOrigin: resolvedOrigin,
        ...(isExternal
          ? {
              status: "RESULT_READY" as const,
              resultJson: JSON.stringify(enrichedLines),
              publishedAt: new Date(),
              collectedAt: params.resultDate,
            }
          : {}),
      },
    });

    const items = await createOrderItems(
      tx,
      created.id,
      codes,
      servicesByCode,
      stamps,
      amountsByCode,
    );
    if (isExternal && enrichedLines.length) {
      await createResultsForItems(tx, items, enrichedLines);
    }

    return created.id;
  });

  if (params.clinicalEpisodeId && stamps.size > 0) {
    const { resolveEntitlementInstance, syncEntitlementUsage } = await import(
      "@/domain/sanatorium/entitlement-usage.service"
    );
    const instance = await resolveEntitlementInstance(params.clinicalEpisodeId);
    if (instance) {
      const codesSynced = new Set<string>();
      for (const stamp of stamps.values()) {
        if (!stamp.packageQuotaCode || codesSynced.has(stamp.packageQuotaCode)) continue;
        codesSynced.add(stamp.packageQuotaCode);
        await syncEntitlementUsage({
          instanceId: instance.id,
          episodeId: params.clinicalEpisodeId,
          quotaCode: stamp.packageQuotaCode,
        });
      }
    }
  }

  const createdOrder = await prisma.labOrder.findUniqueOrThrow({
    where: { id: orderId },
    include: labOrderFullInclude,
  });

  try {
    const { fulfillOrderFromStorage } = await import(
      "@/domain/lab/lab-order-fulfill-from-storage.service"
    );
    await fulfillOrderFromStorage(createdOrder.id, {
      actorUserId: params.prescribedByPractitionerId ?? null,
    });
  } catch (err) {
    console.warn("[lab-order] fulfillOrderFromStorage after create failed", err);
  }

  try {
    const { enqueueDistribution } = await import("@/domain/lab/lab-distribution-enqueue.service");
    await enqueueDistribution(requestOrganizationId(), {
      patientRefId: params.patientRefId,
      reason: "order_created",
    });
  } catch (err) {
    console.warn("[lab-order] enqueueDistribution after create failed", err);
  }

  return (
    (await prisma.labOrder.findUnique({
      where: { id: orderId },
      include: labOrderFullInclude,
    })) ?? createdOrder
  );
}

/**
 * Writes result lines onto an existing LabOrder: enriches flags, upserts LabResult rows on the
 * matching item (or the first item), dual-writes resultJson, and marks status RESULT_READY.
 */
export async function writeLabResultsForOrder(
  orderId: string,
  rawLines: ResultLineInput[],
  options?: {
    preservePublication?: boolean;
    entrySource?: LabResultEntrySource;
    lisDeviceId?: string;
    lisResultSetId?: string;
    filterItemIds?: string[];
    enteredByUserId?: string | null;
    /** Skip lines whose code is not an analyte of any catalog-backed order item. */
    strictAnalyteMatch?: boolean;
  },
): Promise<{
  order: Prisma.LabOrderGetPayload<{ include: typeof labOrderFullInclude }>;
  enrichedLines: ResultLineInput[];
  hasCritical: boolean;
  /** Codes persisted onto an order item. */
  savedCodes: string[];
  /** Codes with no matching order position (not persisted). */
  skippedCodes: string[];
} | null> {
  const order = await prisma.labOrder.findUnique({
    where: { id: orderId },
    include: {
      patientRef: { select: { sex: true } },
      items: {
        include: {
          diagnosticService: {
            include: {
              analytes: { include: { valueOptions: { orderBy: { sortOrder: "asc" } } } },
            },
          },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
  if (!order) return null;

  const servicesByCode = new Map<string, ServiceWithAnalytes>();
  for (const item of order.items) {
    if (item.diagnosticService) {
      servicesByCode.set(item.diagnosticService.id, item.diagnosticService as ServiceWithAnalytes);
    }
  }
  const sex = order.patientRef?.sex;
  const enrichedLines = enrichResultLines(
    mergeLinesWithCatalog(rawLines, servicesByCode, sex),
  );

  let outcome: UpsertResultsOutcome = { savedCodes: [], skippedCodes: [] };
  await prisma.$transaction(async (tx) => {
    let items: ResultTargetItem[] = order.items.map((it: { id: string; diagnosticService: { analytes: { code: string }[] } | null }) => ({
      id: it.id,
      diagnosticService: it.diagnosticService
        ? { analytes: it.diagnosticService.analytes }
        : null,
    }));

    if (options?.filterItemIds?.length) {
      const allowed = new Set(options.filterItemIds);
      items = items.filter((it) => allowed.has(it.id));
    }

    if (items.length === 0) {
      const fallbackCode = order.testCode.split(",")[0]?.trim() ?? order.testCode;
      const created = await tx.labOrderItem.create({
        data: { labOrderId: order.id, serviceCode: fallbackCode },
      });
      items = [{ id: created.id, diagnosticService: null }];
    }

    outcome = await upsertResultsForItems(tx, items, enrichedLines, {
      entrySource: options?.entrySource,
      lisDeviceId: options?.lisDeviceId,
      lisResultSetId: options?.lisResultSetId,
      enteredByUserId: options?.enteredByUserId,
      strictAnalyteMatch: options?.strictAnalyteMatch,
    });

    await tx.labOrder.update({
      where: { id: order.id },
      data: options?.preservePublication
        ? { resultJson: JSON.stringify(enrichedLines) }
        : {
            status: "RESULT_READY",
            resultJson: JSON.stringify(enrichedLines),
          },
    });
  });

  const updated = await prisma.labOrder.findUniqueOrThrow({
    where: { id: orderId },
    include: labOrderFullInclude,
  });

  return {
    order: updated,
    enrichedLines,
    hasCritical: hasCriticalFlag(enrichedLines),
    savedCodes: outcome.savedCodes,
    skippedCodes: outcome.skippedCodes,
  };
}

/** Audit action used as the durable idempotency marker for staff-channel LIS result posts. */
export const LIS_RESULTS_WRITTEN_ACTION = "lis_results_written";

/**
 * Returns the recorded outcome when a results post with the same idempotency key was already
 * applied to this order (replay = no-op), else null.
 */
export async function findLabResultsIdempotencyRecord(
  orderId: string,
  idempotencyKey: string,
): Promise<{ savedCodes: string[]; skippedCodes: string[] } | null> {
  const hit = await prisma.satelliteAuditLog.findFirst({
    where: {
      entityType: "LabOrder",
      entityId: orderId,
      action: LIS_RESULTS_WRITTEN_ACTION,
      changesJson: { contains: JSON.stringify(idempotencyKey) },
    },
    select: { changesJson: true },
    orderBy: { createdAt: "desc" },
  });
  if (!hit) return null;
  try {
    const parsed = JSON.parse(hit.changesJson) as {
      idempotencyKey?: string;
      savedCodes?: string[];
      skippedCodes?: string[];
    };
    if (parsed.idempotencyKey !== idempotencyKey) return null;
    return {
      savedCodes: Array.isArray(parsed.savedCodes) ? parsed.savedCodes : [],
      skippedCodes: Array.isArray(parsed.skippedCodes) ? parsed.skippedCodes : [],
    };
  } catch {
    return null;
  }
}

export type ImportedLabResultLine = RawResultLine;

/**
 * Import-flow helper: creates a LabOrder for a single (already resolved) code together with its
 * item and result rows, dual-writing legacy resultJson. Used by CSV/LIS import routes.
 */
export async function createImportedLabOrder(params: {
  patientRefId: string;
  visitId?: string;
  code: string;
  results: RawResultLine[];
  status?: "RESULT_READY";
  publishedAt?: Date;
  source?: LabResultSource;
  resultDate?: Date;
}): Promise<Prisma.LabOrderGetPayload<{ include: typeof labOrderFullInclude }>> {
  const servicesByCode = await resolveDiagnosticServicesByCodes([params.code]);
  const patientSex = (
    await prisma.patientRef.findUnique({
      where: { id: params.patientRefId },
      select: { sex: true },
    })
  )?.sex;
  const enrichedLines = enrichResultLines(
    mergeLinesWithCatalog(normalizeResultLines(params.results), servicesByCode, patientSex),
  );

  const orderId = await prisma.$transaction(async (tx) => {
    await lockPatientForLabCreate(tx, params.patientRefId);
    const conflict = await findPatientLabConflict(params.patientRefId, [params.code], tx);
    assertLabOrderCanCreate(conflict, true);
    const created = await tx.labOrder.create({
      data: {
        organizationId: requestOrganizationId(),
        patientRefId: params.patientRefId,
        visitId: params.visitId,
        testCode: params.code,
        status: params.status ?? "RESULT_READY",
        resultJson: JSON.stringify(enrichedLines),
        publishedAt: params.publishedAt ?? new Date(),
        source: params.source,
        resultDate: params.resultDate,
        collectedAt: params.resultDate,
      },
    });

    const items = await createOrderItems(tx, created.id, [params.code], servicesByCode);
    await createResultsForItems(tx, items, enrichedLines);

    return created.id;
  });

  return prisma.labOrder.findUniqueOrThrow({
    where: { id: orderId },
    include: labOrderFullInclude,
  });
}

const labOrderListInclude = {
  patientRef: true,
  visit: { include: { practitioner: { select: { fullName: true } } } },
  episode: {
    select: {
      roomNumber: true,
      careDoctors: {
        orderBy: { assignedAt: "asc" },
        take: 1,
        select: { practitioner: { select: { fullName: true } } },
      },
    },
  },
  items: {
    include: {
      diagnosticService: { include: { modality: true } },
      results: true,
    },
  },
} satisfies Prisma.LabOrderInclude;

const labOrderDetailInclude = {
  patientRef: true,
  visit: true,
  items: {
    orderBy: { sortOrder: "asc" },
    include: {
      diagnosticService: { include: { modality: true } },
      results: true,
    },
  },
} satisfies Prisma.LabOrderInclude;

export async function countLabOrders(where?: Prisma.LabOrderWhereInput): Promise<number> {
  return prisma.labOrder.count({ where });
}

/** List include + analyte codes per diagnostic service (opt-in via `?include=analytes`). */
const labOrderListIncludeWithAnalytes = {
  ...labOrderListInclude,
  items: {
    include: {
      diagnosticService: {
        include: { modality: true, analytes: { select: { code: true }, orderBy: { sortOrder: "asc" } } },
      },
      results: true,
    },
  },
} satisfies Prisma.LabOrderInclude;

export async function findLabOrdersPage(input: {
  where?: Prisma.LabOrderWhereInput;
  orderBy: Prisma.LabOrderOrderByWithRelationInput | Prisma.LabOrderOrderByWithRelationInput[];
  skip: number;
  take: number;
  includeAnalytes?: boolean;
}) {
  if (input.includeAnalytes) {
    return prisma.labOrder.findMany({
      where: input.where,
      include: labOrderListIncludeWithAnalytes,
      orderBy: input.orderBy,
      skip: input.skip,
      take: input.take,
    });
  }
  return prisma.labOrder.findMany({
    where: input.where,
    include: labOrderListInclude,
    orderBy: input.orderBy,
    skip: input.skip,
    take: input.take,
  });
}

export async function ensurePatientRefForLabOrder(input: {
  organizationId: string;
  refCode: string;
  fullName: string;
}) {
  let patient = await prisma.patientRef.findFirst({
    where: { organizationId: input.organizationId, refCode: input.refCode },
  });
  if (!patient) {
    patient = await prisma.patientRef.create({
      data: {
        organizationId: input.organizationId,
        refCode: input.refCode,
        fullName: input.fullName,
      },
    });
  }
  if (!patient) throw new Error("Failed to ensure patient ref");
  return patient;
}

export async function findVisitById(visitId: string) {
  return prisma.visit.findUnique({ where: { id: visitId } });
}

export async function findLabOrderDetail(id: string) {
  return prisma.labOrder.findUnique({
    where: { id },
    include: labOrderDetailInclude,
  });
}

export async function findLabOrderById(id: string) {
  return prisma.labOrder.findUnique({ where: { id } });
}

export async function findLabOrderWithPatientVisit(id: string) {
  return prisma.labOrder.findUnique({
    where: { id },
    include: { patientRef: true, visit: true },
  });
}

export async function findLabOrderWithPatientVisitItems(id: string) {
  return prisma.labOrder.findUnique({
    where: { id },
    include: { patientRef: true, visit: true, items: true },
  });
}

export async function findLabOrderPayGateFields(id: string) {
  return prisma.labOrder.findUnique({
    where: { id },
    select: { amountNet: true, settledAt: true, releaseAfterPay: true },
  });
}

export async function findLabOrderFileMeta(id: string) {
  return prisma.labOrder.findUnique({
    where: { id },
    select: { id: true, resultJson: true },
  });
}

export async function findLabResultCodeValues(labOrderId: string) {
  return prisma.labResult.findMany({
    where: { labOrderItem: { labOrderId } },
    select: { code: true, value: true },
  });
}

export async function collectLabOrder(id: string) {
  return prisma.labOrder.update({
    where: { id },
    data: { status: "COLLECTED", collectedAt: new Date() },
    include: { patientRef: true, visit: true },
  });
}

export async function markLabOrderCompleted(id: string) {
  return prisma.labOrder.update({
    where: { id },
    data: { status: "COMPLETED", completedAt: new Date() },
    include: { patientRef: true, visit: true },
  });
}

export async function markLabOrderPublished(id: string, telehealthUrl: string | null) {
  return prisma.labOrder.update({
    where: { id },
    data: {
      status: "PUBLISHED",
      publishedAt: new Date(),
      telehealthUrl,
    },
    include: { patientRef: true, visit: true },
  });
}

export type PublishLabOrderOptions = {
  homeDelivery?: boolean;
  customHostname?: string;
  actorUserId?: string | null;
  autoSource?: "system" | "connector";
  reasonsChecked?: string[];
  /** Skip control-plane portal/notify side effects (auto-ingest / tests). */
  skipPortalSideEffects?: boolean;
};

export async function publishLabOrder(orderId: string, options?: PublishLabOrderOptions) {
  const order = await findLabOrderWithPatientVisit(orderId);
  if (!order) {
    throw new Error("Lab order not found");
  }
  const { labAwaitingPaymentDenied } = await import("@/domain/lab/lab-order-pay-gate");
  const unpaid = labAwaitingPaymentDenied(order);
  if (unpaid) {
    const err = new Error(unpaid.message) as Error & { code?: string; status?: number };
    err.code = unpaid.code;
    err.status = unpaid.status;
    throw err;
  }
  const { labPublishDenied } = await import("@/lib/lab-order-status-gates");
  const publishBlock = labPublishDenied(order.status, Boolean(order.resultJson));
  if (publishBlock) {
    throw new Error(publishBlock);
  }

  const organizationId = requestOrganizationId();
  const phone = order.patientRef.phone?.trim();
  let portalUrl: string | undefined;

  if (!options?.skipPortalSideEffects && organizationId && phone) {
    const {
      createPortalLink,
      createShipment,
      createPromotion,
      createCustomDomain,
    } = await import("@/integration/control-plane-platform.client");
    const { trySendPlatformNotification } = await import("@/lib/platform-notify");
    try {
      const link = (await createPortalLink(
        {
          subjectType: "lab_order",
          subjectId: order.id,
          recipientPhone: phone,
          expiresInHours: 72,
        },
        { organizationId },
      )) as { url?: string; portalUrl?: string };
      portalUrl = link.url ?? link.portalUrl;
    } catch {
      portalUrl = undefined;
    }
    if (options?.homeDelivery !== false) {
      try {
        await createShipment(
          {
            sourceEntityType: "lab_order",
            sourceEntityId: order.id,
            externalRef: phone,
            recipientPhone: phone,
          },
          { organizationId },
        );
      } catch {
        /* optional */
      }
    }
    try {
      await createPromotion(
        {
          code: `CLI-LAB-${order.id.slice(0, 8)}`,
          name: "Clinic lab promotion",
          discountType: "PERCENT",
          discountValue: 5,
          metadata: { labOrderId: order.id },
        },
        { organizationId },
      );
    } catch {
      /* optional */
    }
    if (options?.customHostname?.trim()) {
      try {
        await createCustomDomain(
          {
            hostname: options.customHostname.trim(),
            metadata: { labOrderId: order.id },
          },
          { organizationId },
        );
      } catch {
        /* optional */
      }
    }
    await trySendPlatformNotification(
      {
        templateKey: "clinic.lab.results.ready",
        channel: "WHATSAPP",
        messageClass: "TRANSACTIONAL",
        recipient: phone,
        sourceEntityType: "lab_order",
        sourceEntityId: order.id,
        body: portalUrl
          ? `Lab results ready: ${portalUrl}`
          : "Lab results are ready in the patient portal.",
        payload: { portalUrl },
      },
      { organizationId },
    );
    if (phone.includes("@")) {
      await trySendPlatformNotification(
        {
          templateKey: "clinic.lab.results.ready",
          channel: "EMAIL",
          messageClass: "TRANSACTIONAL",
          recipient: phone,
          sourceEntityType: "lab_order",
          sourceEntityId: order.id,
          subject: "Lab results ready",
          body: portalUrl
            ? `Your lab results are ready: ${portalUrl}`
            : "Your lab results are ready in the patient portal.",
          payload: { portalUrl },
        },
        { organizationId },
      );
    }
  }

  const published = await markLabOrderPublished(orderId, portalUrl ?? null);
  return { ...published, portalUrl };
}

export async function findLisFileProfileById(profileId: string) {
  return prisma.lisFileProfile.findUnique({ where: { id: profileId } });
}

export async function listActiveLabBlankProfiles() {
  return prisma.labBlankProfile.findMany({
    where: { active: true },
    select: { id: true, name: true, kind: true, serviceCode: true },
    orderBy: { name: "asc" },
  });
}
