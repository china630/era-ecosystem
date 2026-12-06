/**
 * CLI-57 — paid extras: prescribe → (PLAN_BEFORE_PAY: PROPOSED → seat/pin →
 * PENDING_PAY) → Pay → ticket ×3. HOLD_UNTIL_PAY stays PENDING_PAY until pay.
 */
import { catalogUnitPrice } from "@/domain/catalog/catalog-price.service";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DEFAULT_OVER_QUOTA_AZN } from "@/domain/sanatorium/entitlement-charge.service";
import { requestOrganizationId } from "@/lib/request-organization";
import { placeConfirmedProcedures } from "@/lib/treatment-planner.service";
import {
  PLACE_CONFIRMED_BUDGET_MS,
  SAXLA_SEATING_BUDGET_MS,
} from "@/lib/procedure-slot-scan";
import { ANAMNESIS_REQUIRED } from "@/domain/sanatorium/episode-gates";
import {
  CARE_TEAM_REQUIRED,
  episodeCareTeamDenied,
} from "@/domain/sanatorium/episode-care-team-gates";
import { countEpisodeCareDoctors } from "@/domain/sanatorium/episode-care-team.service";
import { PackageAssignError } from "@/domain/sanatorium/package-assign.service";
import { releaseProcedureOccupancy } from "@/domain/procedure/procedure-allocation.service";
import { allocateClinicReceiptNo } from "@/domain/cashier/receipt-seq.service";
import {
  postProcedureFolioCharge,
  resolveProcedureCharge,
} from "@/domain/procedure/procedure-charge.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { postHotelRoomCharge, revenueCodeForServiceLine, tryResolveSellableSku } from "@/lib/billing-router";
import {
  extraTicketIdForOrder,
  extraTicketPrintPath,
} from "@/domain/procedure/extra-ticket";
import {
  getClinicHotelOrganizationId,
  resolveClinicCutoverOrgId,
} from "@/domain/physio/clinic-cutover.service";
import { enterSatelliteTenant } from "@era/satellite-kit";
import { loadCatalogDisplayNameMap } from "@/domain/catalog/catalog-display-name.service";
import { procedureFitsGuestSex } from "@/domain/procedure/procedure-sex-gate";
import {
  plansExtraBeforePay,
  unpaidExtraVisibleOnPlanWhere,
} from "@/domain/sanatorium/extra-procedure-route";
import { getClinicSettings } from "@/domain/settings/settings.service";
import { bakuDateKey, todayBakuYmd } from "@/lib/baku-day";

export type ExtraPrescribeLine = {
  procedureCode: string;
  qty: number;
  note?: string | null;
  bodyPart?: string | null;
  physioFields?: Record<string, unknown> | null;
  siteIds?: string[];
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
  preferredPractitionerId?: string | null;
};

async function loadEpisode(episodeId: string) {
  const episode = await prisma.clinicalEpisode.findUnique({
    where: { id: episodeId },
    include: { patientRef: true },
  });
  if (!episode) throw new PackageAssignError("Episode not found", "NOT_FOUND", 404);
  if (episode.status !== "OPEN") {
    throw new PackageAssignError("Episode is not OPEN", "NOT_OPEN");
  }
  const { procedureLaneDenial } = await import("@/domain/sanatorium/lane-gates");
  const lane = await procedureLaneDenial(episodeId);
  if (lane) {
    throw new PackageAssignError(lane.message, lane.code);
  }
  const careDenied = episodeCareTeamDenied(await countEpisodeCareDoctors(episodeId));
  if (careDenied) {
    throw new PackageAssignError(careDenied, CARE_TEAM_REQUIRED);
  }
  return episode;
}

/** Extras are always paid, so they take the catalog price (quota does not apply). */
async function listPriceForCode(procedureCode: string): Promise<number> {
  const { applyPriceMissingFallback, resolveEntitlementCharge } = await import(
    "@/domain/sanatorium/entitlement-charge.service"
  );
  const charge = applyPriceMissingFallback(
    await resolveEntitlementCharge({
      patientOrigin: "WALK_IN",
      serviceCode: procedureCode,
    }),
    { serviceCode: procedureCode, where: "extras" },
  );
  return charge.amountNet;
}


/**
 * Balance code that still has unused package quota for this procedure
 * (the line itself, or a block that lists it). Null when it may be a paid extra.
 */
export async function remainingPackageQuotaCode(
  episodeId: string,
  procedureCode: string,
): Promise<string | null> {
  const instance = await prisma.programInstance.findFirst({
    where: { episodeId },
    select: {
      templateId: true,
      procedureLines: { select: { procedureCode: true, quotaTotal: true } },
    },
  });
  if (!instance) return null;
  const memberOf = await prisma.programTemplateBlockMember.findMany({
    where: { templateId: instance.templateId, procedureCode },
    select: { blockCode: true },
  });
  const quotaCodes = [
    procedureCode,
    `XFER-${procedureCode}`,
    ...memberOf.map((m) => m.blockCode),
  ];
  for (const code of quotaCodes) {
    const line = instance.procedureLines.find((l) => l.procedureCode === code);
    if (!line || line.quotaTotal <= 0) continue;
    const used = await prisma.procedureOrder.count({
      where: {
        clinicalEpisodeId: episodeId,
        inPackage: true,
        status: { in: ["SCHEDULED", "CHECKED_IN", "COMPLETED", "NO_SHOW"] },
        OR: [{ procedureCode: code }, { packageQuotaCode: code }],
      },
    });
    if (line.quotaTotal - used > 0) return code;
  }
  return null;
}

/** Acting doctor, otherwise the earliest care doctor on the episode. */
async function resolvePrescriberForExtra(
  episodeId: string,
  actorUserId?: string | null,
): Promise<string | null> {
  const { resolveEpisodePrescriberId } = await import(
    "@/domain/sanatorium/episode-care-team.service"
  );
  return resolveEpisodePrescriberId(episodeId, actorUserId);
}

/**
 * Doctor prescribe. PLAN_BEFORE_PAY seats each row on its own day and cabin and
 * leaves it PENDING_PAY. HOLD_UNTIL_PAY keeps a placeholder clock and no cabin.
 */
export async function prescribeExtras(
  episodeId: string,
  lines: ExtraPrescribeLine[],
  actorUserId?: string | null,
): Promise<{
  orderIds: string[];
  labOrderIds: string[];
  visitIds: string[];
  misses: Array<{
    orderId: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    ymd?: string;
  }>;
}> {
  const episode = await loadEpisode(episodeId);
  const planFirst = plansExtraBeforePay((await getClinicSettings()).extraProcedureRoute);
  await purgeAbandonedExtraProposals(episodeId);
  const types = await prisma.procedureType.findMany();
  const typeByCode = new Map(types.map((t) => [t.code, t]));
  const orgId = requestOrganizationId();
  const ids: string[] = [];
  const labOrderIds: string[] = [];
  const visitIds: string[] = [];
  let misses: Array<{
    orderId: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    ymd?: string;
    schedulingMode?: "OPEN" | "FIXED";
  }> = [];
  const now = new Date();
  const prescribedByPractitionerId = await resolvePrescriberForExtra(episodeId, actorUserId);
  let seq = 0;

  // Preflight stay/quota before any creates — multi-line same code must not partial-write.
  {
    const { remainingUnifiedStayQty } = await import("@/domain/sanatorium/stay-seat-cap");
    const stayUsedInRequest = new Map<string, number>();
    for (const line of lines) {
      if (line.qty < 1) continue;
      const openQuota = await remainingPackageQuotaCode(episodeId, line.procedureCode);
      if (openQuota) {
        throw new PackageAssignError(
          "Use package remaining before a paid extra",
          "QUOTA_REMAINING",
          409,
        );
      }
      const pt = typeByCode.get(line.procedureCode);
      if (!pt) continue;
      const already = stayUsedInRequest.get(line.procedureCode) ?? 0;
      const stayMax = Math.max(
        0,
        (await remainingUnifiedStayQty(
          episodeId,
          line.procedureCode,
          pt.openAttendance === true,
          { includeCheckoutMorning: true },
        )) - already,
      );
      if (stayMax < 1 || line.qty > stayMax) {
        throw new PackageAssignError(
          `Quantity exceeds remaining stay days (${stayMax})`,
          "STAY_QTY_EXCEEDED",
          409,
        );
      }
      stayUsedInRequest.set(line.procedureCode, already + line.qty);
    }
  }

  for (const line of lines) {
    if (line.qty < 1) continue;
    const pt = typeByCode.get(line.procedureCode);
    if (!pt) {
      const { prescribeDiagnosticsExtras } = await import(
        "@/domain/sanatorium/diagnostics-extras.service"
      );
      const diag = await prescribeDiagnosticsExtras(
        episodeId,
        [{ serviceCode: line.procedureCode, qty: line.qty, note: line.note }],
        actorUserId,
      );
      labOrderIds.push(...diag.labOrderIds);
      visitIds.push(...diag.visitIds);
      continue;
    }
    if (!(await procedureFitsGuestSex(line.procedureCode, episode.patientRef?.sex))) {
      throw new PackageAssignError(
        "Cabin sex does not match the guest",
        "CABIN_SEX",
        409,
      );
    }
    const { resolveMasseurId } = await import("@/domain/sanatorium/package-assign.service");
    const preferredPractitionerId = await resolveMasseurId(pt.id, line.preferredPractitionerId);
    const unitPrice = await listPriceForCode(line.procedureCode);
    const duration = pt.durationMin ?? 30;
    // PLAN_BEFORE_PAY: create as PROPOSED so Plan does not show today's placeholder
    // until seat/pin succeeds. HOLD_UNTIL_PAY stays PENDING_PAY without a cabin.
    const createStatus = planFirst ? "PROPOSED" : "PENDING_PAY";
    for (let i = 0; i < line.qty; i++) {
      const scheduledAt = new Date(now.getTime() + seq * 60_000);
      const order = await prisma.procedureOrder.create({
        data: {
          organizationId: orgId,
          patientRefId: episode.patientRefId,
          clinicalEpisodeId: episodeId,
          procedureTypeId: pt.id,
          procedureCode: line.procedureCode,
          procedureName: pt.name,
          scheduledAt,
          endsAt: new Date(scheduledAt.getTime() + duration * 60_000),
          sequenceIndex: seq++,
          bodyPart: line.bodyPart ?? pt.bodyPart ?? undefined,
          status: createStatus,
          note: line.note ?? undefined,
          physioFields: line.physioFields ?? undefined,
          siteApplyMode: line.siteApplyMode ?? undefined,
          patientOrigin: episode.patientOrigin,
          reservationId: episode.reservationId ?? undefined,
          amountNet: unitPrice,
          bonusEligible: true,
          inPackage: false,
          preferredPractitionerId,
          prescribedByPractitionerId,
          schedulingMode: pt.openAttendance === true ? "OPEN" : "FIXED",
        },
      });
      if (line.siteIds?.length) {
        await prisma.procedureOrderSite.createMany({
          data: line.siteIds.map((siteId, sortOrder) => ({
            organizationId: orgId,
            procedureOrderId: order.id,
            siteId,
            sortOrder,
            laterality: line.siteLaterality?.[siteId] ?? undefined,
          })),
        });
      }
      ids.push(order.id);
    }
  }
  if (planFirst && ids.length > 0) {
    const created = await prisma.procedureOrder.findMany({
      where: { id: { in: ids } },
      select: { id: true, schedulingMode: true },
    });
    const fixedIds = created
      .filter((row) => row.schedulingMode !== "OPEN")
      .map((row) => row.id);
    const openIds = created
      .filter((row) => row.schedulingMode === "OPEN")
      .map((row) => row.id);
    if (fixedIds.length > 0) {
      const held = await seatUnpaidExtras(fixedIds);
      misses.push(
        ...held.map((row) => ({ ...row, schedulingMode: "FIXED" as const })),
      );
    }
    // OPEN = day-bucket across stay (no cabin). Pay keeps the pin; nurse seats on arrival.
    if (openIds.length > 0) {
      misses.push(
        ...(await pinUnpaidOpenExtras(openIds, episodeId)).map((row) => ({
          ...row,
          schedulingMode: "OPEN" as const,
        })),
      );
    }
  }
  const missedIds = new Set(misses.map((row) => row.orderId));
  if (ids.length > 0 || misses.length > 0) {
    try {
      const { invalidateProcedureLoadCache } = await import(
        "@/domain/planning/procedure-load.service"
      );
      invalidateProcedureLoadCache();
    } catch {
      /* optional cache */
    }
  }
  return {
    orderIds: ids.filter((id) => !missedIds.has(id)),
    labOrderIds,
    visitIds,
    misses,
  };
}

const CHECKOUT_HOLD = "await_checkout_morning";

/** Mid-seat PROPOSED extras older than this are abandoned (crash / aborted HTTP). */
const ABANDONED_EXTRA_PROPOSAL_MS = 90_000;

function isCheckoutHoldReason(reason: string, hitAttemptCap?: boolean): boolean {
  // Cap/budget stop can look like no_slot with empty blocks — not a stay-horizon miss.
  if (hitAttemptCap) return false;
  return (
    reason === "no_slot" ||
    reason === "no_day" ||
    reason === "same_day" ||
    reason === "day_full"
  );
}

/**
 * Hard-delete unpaid PLAN_BEFORE_PAY extras stuck as PROPOSED without a cabin
 * (not checkout-morning hold). They burn stay headcount and same_day while
 * staying off Plan and the cheque desk.
 */
export async function hardDeleteAbandonedExtraProposals(opts?: {
  episodeId?: string;
  /** Absolute createdAt upper bound (day-end / checkout). */
  createdBefore?: Date;
  /** Relative age gate; ignored when createdBefore is set. Default: 90s. */
  olderThanMs?: number;
}): Promise<number> {
  const createdAt =
    opts?.createdBefore != null
      ? { lt: opts.createdBefore }
      : {
          lt: new Date(
            Date.now() - (opts?.olderThanMs ?? ABANDONED_EXTRA_PROPOSAL_MS),
          ),
        };
  const rows = await prisma.procedureOrder.findMany({
    where: {
      ...(opts?.episodeId ? { clinicalEpisodeId: opts.episodeId } : {}),
      inPackage: false,
      status: "PROPOSED",
      resourceId: null,
      createdAt,
      OR: [{ cancelReason: null }, { cancelReason: { not: CHECKOUT_HOLD } }],
    },
    select: { id: true },
  });
  if (rows.length === 0) return 0;
  const ids = rows.map((row) => row.id);
  await releaseProcedureOccupancy(ids);
  await prisma.procedureOrderSite.deleteMany({ where: { procedureOrderId: { in: ids } } });
  const result = await prisma.procedureOrder.deleteMany({ where: { id: { in: ids } } });
  return result.count;
}

/** Age-gated mid-seat crash leftovers (prescribe / pending list / cheque desk). */
export async function purgeAbandonedExtraProposals(episodeId?: string): Promise<number> {
  return hardDeleteAbandonedExtraProposals({ episodeId });
}

/** Earliest course end among these orders. Cabin extras must not walk past it. */
async function stayEndForOrders(ids: string[]): Promise<Date | undefined> {
  const rows = await prisma.procedureOrder.findMany({
    where: { id: { in: ids } },
    select: {
      clinicalEpisode: {
        select: {
          plannedEndsOn: true,
          programInstance: { select: { endsOn: true } },
        },
      },
    },
  });
  const ends = rows
    .map(
      (row) =>
        row.clinicalEpisode?.programInstance?.endsOn ??
        row.clinicalEpisode?.plannedEndsOn ??
        null,
    )
    .filter((value): value is Date => value instanceof Date && !Number.isNaN(value.getTime()));
  if (ends.length === 0) return undefined;
  return ends.reduce((earliest, value) => (value < earliest ? value : earliest));
}

/** Place as PROPOSED, then return seated rows to PENDING_PAY. Every miss is returned. A stay-horizon miss is also held for the checkout question. */
async function seatUnpaidExtras(
  ids: string[],
): Promise<
  Array<{
    orderId: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    ymd?: string;
    hitAttemptCap?: boolean;
  }>
> {
  await prisma.procedureOrder.updateMany({
    where: { id: { in: ids }, status: { in: ["PENDING_PAY", "PROPOSED"] } },
    data: { status: "PROPOSED" },
  });
  let failedIds: string[] = [];
  let heldIds: string[] = [];
  let reported: Array<{
    orderId: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    ymd?: string;
    hitAttemptCap?: boolean;
  }> = [];
  try {
    const placement = await placeConfirmedProcedures(ids, {
      scheduleBefore: await stayEndForOrders(ids),
      deadlineMs: Date.now() + SAXLA_SEATING_BUDGET_MS,
    });
    reported = placement.failures.map((row) => ({
      orderId: row.orderId,
      procedureCode: row.procedureCode,
      procedureName: row.procedureName,
      reason: row.reason,
      ymd: row.ymd,
      ...(row.hitAttemptCap ? { hitAttemptCap: true as const } : {}),
    }));
    heldIds = reported
      .filter((row) => isCheckoutHoldReason(row.reason, row.hitAttemptCap))
      .map((row) => row.orderId);
    failedIds = reported.map((row) => row.orderId).filter((id) => !heldIds.includes(id));
    if (heldIds.length > 0) {
      await prisma.procedureOrder.updateMany({
        where: { id: { in: heldIds } },
        data: { cancelReason: CHECKOUT_HOLD, resourceId: null },
      });
    }
  } catch (err) {
    failedIds = ids;
    throw err;
  } finally {
    if (failedIds.length > 0) {
      await releaseProcedureOccupancy(failedIds);
      await prisma.procedureOrder.deleteMany({
        where: { id: { in: failedIds }, status: "PROPOSED", resourceId: null },
      });
    }
    await prisma.procedureOrder.updateMany({
      where: {
        id: { in: ids.filter((id) => !heldIds.includes(id)) },
        status: { in: ["PROPOSED", "SCHEDULED"] },
        resourceId: { not: null },
      },
      data: { status: "PENDING_PAY" },
    });
    // Sweep: anything still without a cabin (not a checkout-morning hold) must not
    // linger as today's placeholder on Plan — same discipline as package Saxla.
    const leftovers = await prisma.procedureOrder.findMany({
      where: {
        id: { in: ids },
        inPackage: false,
        resourceId: null,
        status: { in: ["PROPOSED", "PENDING_PAY"] },
        OR: [{ cancelReason: null }, { cancelReason: { not: CHECKOUT_HOLD } }],
      },
      select: { id: true, procedureCode: true, procedureName: true },
    });
    if (leftovers.length > 0) {
      const leftoverIds = leftovers.map((row) => row.id);
      await releaseProcedureOccupancy(leftoverIds);
      await prisma.procedureOrderSite.deleteMany({
        where: { procedureOrderId: { in: leftoverIds } },
      });
      await prisma.procedureOrder.deleteMany({ where: { id: { in: leftoverIds } } });
      for (const row of leftovers) {
        if (!reported.some((r) => r.orderId === row.id)) {
          reported.push({
            orderId: row.id,
            procedureCode: row.procedureCode,
            procedureName: row.procedureName,
            reason: "no_slot",
          });
        }
      }
    }
  }
  return reported;
}

/**
 * Pin OPEN unpaid extras onto working days until stay endsOn.
 * Different codes share a day; the same code takes the next working day.
 * Any miss is deleted (same as FIXED unseated) — no checkout-morning hold for OPEN.
 * Successful pins return to PENDING_PAY (Pay sets SCHEDULED + paidAt).
 */
async function pinUnpaidOpenExtras(
  ids: string[],
  episodeId: string,
): Promise<
  Array<{ orderId: string; procedureCode: string; procedureName: string; reason: string; ymd?: string }>
> {
  await prisma.procedureOrder.updateMany({
    where: { id: { in: ids }, status: { in: ["PENDING_PAY", "PROPOSED"] } },
    data: { status: "PROPOSED" },
  });
  const episode = await prisma.clinicalEpisode.findUnique({
    where: { id: episodeId },
    select: {
      plannedEndsOn: true,
      programInstance: { select: { endsOn: true } },
    },
  });
  const scheduleBefore =
    episode?.programInstance?.endsOn ?? episode?.plannedEndsOn ?? undefined;
  let failures: Array<{
    orderId: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    ymd?: string;
  }> = [];
  let pinThrew = false;
  try {
    const { pinOpenAttendanceOrders } = await import(
      "@/domain/procedure/open-attendance"
    );
    const pinned = await pinOpenAttendanceOrders(ids, {
      scheduleBefore,
      startAt: new Date(),
    });
    failures = pinned.failures;
  } catch (err) {
    pinThrew = true;
    failures = ids.map((orderId) => ({
      orderId,
      procedureCode: "",
      procedureName: "",
      reason: "no_slot",
    }));
    throw err;
  } finally {
    // All successes → PENDING_PAY (never leave unpaid SCHEDULED).
    await prisma.procedureOrder.updateMany({
      where: {
        id: { in: ids },
        status: { in: ["PROPOSED", "SCHEDULED"] },
      },
      data: { status: "PENDING_PAY" },
    });
    if (pinThrew) {
      await prisma.procedureOrder.deleteMany({
        where: {
          id: { in: ids },
          status: { in: ["PENDING_PAY", "PROPOSED"] },
          resourceId: null,
          inPackage: false,
        },
      });
    }
  }
  const dropIds = failures.map((row) => row.orderId);
  if (dropIds.length > 0) {
    await releaseProcedureOccupancy(dropIds);
    await prisma.procedureOrder.deleteMany({
      where: {
        id: { in: dropIds },
        status: { in: ["PENDING_PAY", "PROPOSED"] },
        inPackage: false,
      },
    });
  }
  // Money invariant: unpaid extras must not sit as SCHEDULED without paidAt.
  const leaked = await prisma.procedureOrder.count({
    where: {
      id: { in: ids },
      inPackage: false,
      status: "SCHEDULED",
      paidAt: null,
    },
  });
  if (leaked > 0) {
    await prisma.procedureOrder.updateMany({
      where: {
        id: { in: ids },
        inPackage: false,
        status: "SCHEDULED",
        paidAt: null,
      },
      data: { status: "PENDING_PAY" },
    });
  }
  return failures;
}

const heldExtraWhere = {
  inPackage: false,
  status: "PROPOSED" as const,
  cancelReason: CHECKOUT_HOLD,
};

/** Seat paid rows held for the checkout-morning question. */
export async function placeHeldExtrasOnCheckoutMorning(
  episodeId: string,
  confirmedByUserId?: string,
): Promise<{
  placed: number;
  misses: Array<{ ymd: string; procedureCode: string; procedureName: string; reason: string }>;
}> {
  const episode = await prisma.clinicalEpisode.findUnique({
    where: { id: episodeId },
    select: {
      plannedEndsOn: true,
      programInstance: { select: { endsOn: true } },
    },
  });
  const endsOn =
    episode?.programInstance?.endsOn ?? episode?.plannedEndsOn ?? null;
  const orders = await prisma.procedureOrder.findMany({
    where: { clinicalEpisodeId: episodeId, ...heldExtraWhere },
    select: {
      id: true,
      procedureCode: true,
      procedureName: true,
      procedureType: { select: { openAttendance: true } },
    },
  });
  if (!endsOn || orders.length === 0) return { placed: 0, misses: [] };
  const checkoutYmd = bakuDateKey(endsOn);
  const { listClinicDays } = await import("@/domain/planning/clinic-day");
  const { isCheckoutMorningSoftEligible } = await import(
    "@/domain/sanatorium/checkout-morning"
  );
  const clinicDays = await listClinicDays(checkoutYmd, checkoutYmd);
  const closedDays = clinicDays.filter((day) => !day.working).map((day) => day.ymd);
  if (
    !isCheckoutMorningSoftEligible({
      checkoutYmd,
      todayYmd: todayBakuYmd(),
      closedDays,
    })
  ) {
    return {
      placed: 0,
      misses: orders.map((row) => ({
        ymd: checkoutYmd,
        procedureCode: row.procedureCode,
        procedureName: row.procedureName,
        reason: "closed",
      })),
    };
  }
  const openIds = orders.filter((row) => row.procedureType?.openAttendance === true).map((row) => row.id);
  const cabinOrders = orders.filter((row) => row.procedureType?.openAttendance !== true);
  const cabinIds = cabinOrders.map((row) => row.id);
  const misses: Array<{
    ymd: string;
    procedureCode: string;
    procedureName: string;
    reason: string;
    hitAttemptCap?: boolean;
  }> = [];
  let placed = 0;
  if (openIds.length > 0) {
    const { pinOpenAttendanceOrders } = await import("@/domain/procedure/open-attendance");
    const pinned = await pinOpenAttendanceOrders(openIds, {
      confirmedByUserId,
      scheduleBefore: endsOn,
      startAt: new Date(),
      checkoutMorning: true,
    });
    placed += pinned.placed;
    misses.push(
      ...pinned.failures.map((row) => ({
        ymd: row.ymd ?? "",
        procedureCode: row.procedureCode,
        procedureName: row.procedureName,
        reason: row.reason,
      })),
    );
  }
  if (cabinIds.length > 0) {
    // Same ask-only bucket as package Place: pin endsOn, do not bump off checkout day.
    const pinYmdByOrderId: Record<string, string> = {};
    for (const row of cabinOrders) pinYmdByOrderId[row.id] = checkoutYmd;
    const placement = await placeConfirmedProcedures(cabinIds, {
      confirmedByUserId,
      scheduleBefore: endsOn,
      checkoutMorning: true,
      pinYmdByOrderId,
      pinStrict: true,
      deadlineMs: Date.now() + PLACE_CONFIRMED_BUDGET_MS,
    });
    placed += placement.placed;
    misses.push(
      ...placement.failures.map((row) => ({
        ymd: row.ymd ?? checkoutYmd,
        procedureCode: row.procedureCode,
        procedureName: row.procedureName,
        reason: row.reason,
        ...(row.hitAttemptCap ? { hitAttemptCap: true } : {}),
      })),
    );
  }
  const stillHeld = await prisma.procedureOrder.findMany({
    where: { id: { in: orders.map((row) => row.id) }, ...heldExtraWhere },
    select: { id: true },
  });
  const stillHeldIds = stillHeld.map((row) => row.id);
  const seatedIds = orders.map((row) => row.id).filter((id) => !stillHeldIds.includes(id));
  if (seatedIds.length > 0) {
    await prisma.procedureOrder.updateMany({
      where: { id: { in: seatedIds } },
      data: { status: "PENDING_PAY", cancelReason: null },
    });
  }
  if (stillHeldIds.length > 0) {
    await releaseProcedureOccupancy(stillHeldIds);
    await prisma.procedureOrder.deleteMany({ where: { id: { in: stillHeldIds } } });
  }
  if (placed > 0 || misses.length > 0) {
    try {
      const { invalidateProcedureLoadCache } = await import(
        "@/domain/planning/procedure-load.service"
      );
      invalidateProcedureLoadCache();
    } catch {
      /* optional cache */
    }
  }
  return { placed, misses };
}

/** Drop paid rows the guest refused to put on checkout morning. */
export async function releaseHeldExtras(episodeId: string): Promise<number> {
  const rows = await prisma.procedureOrder.findMany({
    where: { clinicalEpisodeId: episodeId, ...heldExtraWhere },
    select: { id: true },
  });
  if (rows.length === 0) return 0;
  const ids = rows.map((row) => row.id);
  await releaseProcedureOccupancy(ids);
  const result = await prisma.procedureOrder.deleteMany({ where: { id: { in: ids } } });
  return result.count;
}

const extraRegimeInclude = {
  sites: { select: { siteId: true, laterality: true } },
} as const;

/**
 * Money invariant: unpaid extras must not sit as SCHEDULED without paidAt.
 * Repairs legacy/leaked rows so the package modal and pay basket see them.
 */
export async function repairUnpaidScheduledExtras(episodeId?: string): Promise<number> {
  const result = await prisma.procedureOrder.updateMany({
    where: {
      ...(episodeId ? { clinicalEpisodeId: episodeId } : {}),
      inPackage: false,
      status: "SCHEDULED",
      paidAt: null,
    },
    data: { status: "PENDING_PAY" },
  });
  return result.count;
}

export async function listPendingExtras(episodeId: string) {
  await repairUnpaidScheduledExtras(episodeId);
  await purgeAbandonedExtraProposals(episodeId);
  const planFirst = plansExtraBeforePay((await getClinicSettings()).extraProcedureRoute);
  return prisma.procedureOrder.findMany({
    where: {
      clinicalEpisodeId: episodeId,
      ...(planFirst
        ? unpaidExtraVisibleOnPlanWhere()
        : { status: "PENDING_PAY" as const, inPackage: false }),
    },
    orderBy: { createdAt: "asc" },
    include: extraRegimeInclude,
  });
}

/** List prices for extras catalog UI (code → AZN). */
export async function listExtraUnitPrices(): Promise<Record<string, number>> {
  const rows = await prisma.serviceCatalogCache.findMany({
    select: { code: true, amount: true, listAmount: true },
    take: 5000,
  });
  const out: Record<string, number> = {};
  for (const r of rows) {
    const n = catalogUnitPrice(r);
    if (!r.code) continue;
    if (n > 0) out[r.code] = n;
    else if (!(out[r.code] > 0)) out[r.code] = DEFAULT_OVER_QUOTA_AZN;
  }
  return out;
}

const PAID_EXTRA_STATUSES = ["SCHEDULED", "CHECKED_IN", "COMPLETED", "NO_SHOW"] as const;

/** Paid extras already on the schedule. Not editable from the package modal. Requires paidAt. */
export async function listPaidExtras(episodeId: string) {
  return prisma.procedureOrder.findMany({
    where: {
      clinicalEpisodeId: episodeId,
      inPackage: false,
      paidAt: { not: null },
      status: { in: [...PAID_EXTRA_STATUSES] },
    },
    orderBy: { createdAt: "asc" },
    include: extraRegimeInclude,
  });
}

export async function deletePendingExtra(orderId: string): Promise<void> {
  const order = await prisma.procedureOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new PackageAssignError("Not found", "NOT_FOUND", 404);
  const abandonedProposed = order.status === "PROPOSED" && order.inPackage === false;
  if (order.status !== "PENDING_PAY" && !abandonedProposed) {
    throw new PackageAssignError(
      "Only PENDING_PAY or abandoned unpaid PROPOSED can be deleted here",
      "INVALID_STATUS",
      400,
    );
  }
  await releaseProcedureOccupancy([orderId]);
  await prisma.procedureOrderSite.deleteMany({ where: { procedureOrderId: orderId } });
  await prisma.procedureOrder.delete({ where: { id: orderId } });
}

/** Drop unpaid sessions from the latest stay day backward. Started rows stay. */
export async function dropPendingExtrasFromTail(
  episodeId: string,
  procedureCode: string,
  qty: number,
): Promise<number> {
  if (qty < 1) return 0;
  const rows = await prisma.procedureOrder.findMany({
    where: {
      clinicalEpisodeId: episodeId,
      procedureCode,
      inPackage: false,
      status: "PENDING_PAY",
      checkedInAt: null,
    },
    orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }],
    take: qty,
    select: { id: true },
  });
  if (rows.length === 0) return 0;
  await releaseProcedureOccupancy(rows.map((row) => row.id));
  await prisma.procedureOrder.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
  return rows.length;
}

/**
 * Seat every unpaid OPEN extra of these codes from today forward.
 * One code per working day; different codes share a day. Completed rows stay put.
 */
export async function repackPendingOpenExtras(
  episodeId: string,
  procedureCodes: string[],
): Promise<
  Array<{ orderId: string; procedureCode: string; procedureName: string; reason: string; ymd?: string }>
> {
  const codes = [...new Set(procedureCodes.map((code) => code.trim()).filter(Boolean))];
  if (codes.length === 0) return [];
  const rows = await prisma.procedureOrder.findMany({
    where: {
      clinicalEpisodeId: episodeId,
      procedureCode: { in: codes },
      inPackage: false,
      status: "PENDING_PAY",
      schedulingMode: "OPEN",
      checkedInAt: null,
    },
    orderBy: [{ procedureCode: "asc" }, { scheduledAt: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  if (rows.length === 0) return [];
  return pinUnpaidOpenExtras(
    rows.map((row) => row.id),
    episodeId,
  );
}

/**
 * Reception Pay: all-or-nothing — one system receipt for the batch, then charge all → place all.
 * The receipt number is yyyymmdd-xxx (Baku day, per organization). It is written on every order
 * and appended to the folio / Elektraweb description.
 * On any charge failure: leave all as PENDING_PAY (rollback status flips).
 */
export type ExtraBatchLine = { id: string; name: string; reason?: string };

export async function payAndScheduleExtras(
  orderIds: string[],
  actorUserId: string,
  organizationId?: string | null,
  opts?: { paymentReceiptRef?: string | null; locale?: string | null },
): Promise<{
  printPaths: string[];
  placed: number;
  orders: unknown[];
  paymentReceiptRef: string;
  accepted: ExtraBatchLine[];
  rejected: ExtraBatchLine[];
}> {
  if (!orderIds.length) {
    throw new PackageAssignError("No procedures selected", "INVALID", 400);
  }

  const orgId = resolveClinicCutoverOrgId(organizationId);
  const receipt = await allocateClinicReceiptNo(orgId);
  enterSatelliteTenant({ organizationId: orgId });

  const requested = await prisma.procedureOrder.findMany({
    where: { id: { in: orderIds } },
    include: { patientRef: true },
  });
  const byId = new Map(requested.map((row) => [row.id, row]));
  const accepted: ExtraBatchLine[] = [];
  const rejected: ExtraBatchLine[] = [];
  const chargedMeta: Array<{ orderId: string; amount: number; ticketId: string }> = [];

  const hotelOrganizationId = await getClinicHotelOrganizationId(orgId);
  const catalogNames = await loadCatalogDisplayNameMap(
    requested.map((row) => row.procedureCode),
    opts?.locale || "az",
  );
  const displayName = (order: { procedureCode: string; procedureName: string }) =>
    catalogNames.get(order.procedureCode) || order.procedureName;

  for (const id of orderIds) {
    const order = byId.get(id);
    if (!order || order.status !== "PENDING_PAY") {
      rejected.push({
        id,
        name: order ? displayName(order) : id,
        reason: "status is not PENDING_PAY",
      });
      continue;
    }
    try {
      const charge = await resolveProcedureCharge(order, { burnQuota: false });
      const amount = charge.amountNet > 0 ? charge.amountNet : Number(order.amountNet);
      if (!(amount > 0)) {
        rejected.push({ id: order.id, name: displayName(order), reason: "amount is 0" });
        continue;
      }
      const ticketId = extraTicketIdForOrder(order.id);
      const description = `${displayName(order)} · çek ${receipt}`;
      if (order.patientOrigin === "IN_HOUSE") {
        if (!order.reservationId) {
          rejected.push({
            id: order.id,
            name: displayName(order),
            reason: "no hotel reservation",
          });
          continue;
        }
        await postProcedureFolioCharge({
          hotelOrganizationId: hotelOrganizationId ?? undefined,
          reservationId: order.reservationId,
          amount,
          description,
          externalTicketId: ticketId,
          procedureCode: order.procedureCode,
          qty: order.quantity,
        });
        chargedMeta.push({ orderId: order.id, amount, ticketId });
        accepted.push({ id: order.id, name: displayName(order) });
        continue;
      }
      const { postHotelSettlementPending } = await import("@/lib/settlement-hub-client");
      const sku = await tryResolveSellableSku(order.procedureCode);
      if (!sku) {
        rejected.push({ id: order.id, name: displayName(order), reason: "no SKU" });
        continue;
      }
      await postHotelSettlementPending({
        sourceRef: order.id,
        amount,
        description,
        payerLabel: order.patientRef.fullName,
        idempotencyKey: ticketId,
        sku,
        qty: order.quantity,
        revenueCode: await revenueCodeForServiceLine(order.procedureCode),
      });
      rejected.push({
        id: order.id,
        name: displayName(order),
        reason: "waiting for hotel payment",
      });
    } catch (err) {
      rejected.push({
        id: order.id,
        name: displayName(order),
        reason: err instanceof Error ? err.message : "hotel rejected the line",
      });
    }
  }

  if (chargedMeta.length === 0) {
    return {
      printPaths: [],
      placed: 0,
      orders: [],
      paymentReceiptRef: receipt,
      accepted,
      rejected,
    };
  }

  const receiptRef = opts?.paymentReceiptRef?.trim() || receipt;
  const planFirst = plansExtraBeforePay((await getClinicSettings()).extraProcedureRoute);
  const seatedIds = chargedMeta
    .filter((c) => byId.get(c.orderId)?.resourceId)
    .map((c) => c.orderId);
  const looseIds = chargedMeta
    .filter((c) => !byId.get(c.orderId)?.resourceId)
    .map((c) => c.orderId);
  const looseRows =
    looseIds.length > 0
      ? await prisma.procedureOrder.findMany({
          where: { id: { in: looseIds } },
          select: { id: true, schedulingMode: true },
        })
      : [];
  const openLoose = looseRows
    .filter((r) => r.schedulingMode === "OPEN")
    .map((r) => r.id);
  const fixedLoose = looseRows
    .filter((r) => r.schedulingMode !== "OPEN")
    .map((r) => r.id);
  // PLAN_BEFORE_PAY OPEN already has stay day-buckets — Pay must keep those clocks.
  const openKeepPin = planFirst ? openLoose : [];
  const openNeedPin = planFirst ? [] : openLoose;
  const keepScheduledIds = [...seatedIds, ...openKeepPin];
  const needPlaceIds = [...fixedLoose, ...openNeedPin];

  if (keepScheduledIds.length > 0) {
    await prisma.procedureOrder.updateMany({
      where: { id: { in: keepScheduledIds } },
      data: {
        status: "SCHEDULED",
        paymentReceiptRef: receiptRef,
        paidAt: new Date(),
        paidByUserId: actorUserId,
        inPackage: false,
      },
    });
  }
  if (needPlaceIds.length > 0) {
    await prisma.procedureOrder.updateMany({
      where: { id: { in: needPlaceIds } },
      data: {
        status: "PROPOSED",
        paymentReceiptRef: receiptRef,
        paidAt: new Date(),
        paidByUserId: actorUserId,
        inPackage: false,
      },
    });
  }
  for (const c of chargedMeta) {
    await prisma.procedureOrder.update({
      where: { id: c.orderId },
      data: { amountNet: c.amount },
    });
  }

  let placed = keepScheduledIds.length;
  if (needPlaceIds.length > 0) {
    try {
      if (openNeedPin.length > 0) {
        const { pinOpenAttendanceOrders } = await import(
          "@/domain/procedure/open-attendance"
        );
        placed += (
          await pinOpenAttendanceOrders(openNeedPin, { confirmedByUserId: actorUserId })
        ).placed;
      }
      if (fixedLoose.length > 0) {
        placed += (
          await placeConfirmedProcedures(fixedLoose, {
            confirmedByUserId: actorUserId,
            scheduleBefore: await stayEndForOrders(fixedLoose),
            deadlineMs: Date.now() + PLACE_CONFIRMED_BUDGET_MS,
          })
        ).placed;
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : "schedule failed";
      for (const line of accepted) {
        if (needPlaceIds.includes(line.id)) line.reason = reason;
      }
    }
  }

  const issuedOrders = [];
  for (const c of chargedMeta) {
    const updated = await prisma.procedureOrder.update({
      where: { id: c.orderId },
      data: {
        extraTicketIssuedAt: new Date(),
        extraTicketId: c.ticketId,
      },
      include: { patientRef: true },
    });
    issuedOrders.push(updated);
  }
  // One paper cheque lists every line on this receipt. Folio keys stay per order.
  const printPaths = chargedMeta.length
    ? [extraTicketPrintPath(chargedMeta[0]!.ticketId, orgId)]
    : [];

  await recordClinicAudit(
    { userId: actorUserId },
    "ProcedureOrder",
    chargedMeta[0]!.orderId,
    "EXTRA_PAY_AND_SCHEDULE",
    { orderIds, placed, printPaths, paymentReceiptRef: receipt, accepted, rejected },
  );

  try {
    const { invalidateProcedureLoadCache } = await import(
      "@/domain/planning/procedure-load.service"
    );
    invalidateProcedureLoadCache();
  } catch {
    /* optional cache */
  }

  return { printPaths, placed, orders: issuedOrders, paymentReceiptRef: receipt, accepted, rejected };
}

/** Walk-in extra becomes a plan and a ticket only after the hotel cashier confirms payment. */
export async function scheduleWalkInExtraAfterSettlement(orderId: string): Promise<boolean> {
  const order = await prisma.procedureOrder.findUnique({ where: { id: orderId } });
  if (!order || order.status !== "PENDING_PAY" || order.patientOrigin === "IN_HOUSE") {
    return false;
  }
  const ticketId = extraTicketIdForOrder(order.id);
  if (order.resourceId) {
    await prisma.procedureOrder.update({
      where: { id: order.id },
      data: { status: "SCHEDULED", inPackage: false, paidAt: order.paidAt ?? new Date() },
    });
  } else if (
    order.schedulingMode === "OPEN" &&
    plansExtraBeforePay((await getClinicSettings()).extraProcedureRoute)
  ) {
    // PLAN_BEFORE_PAY already day-bucketed this OPEN row — keep the pin.
    await prisma.procedureOrder.update({
      where: { id: order.id },
      data: { status: "SCHEDULED", inPackage: false, paidAt: order.paidAt ?? new Date() },
    });
  } else {
    // Money is confirmed at hotel first. Placement may wait on anamnesis / care team —
    // do not reject settlement-confirmed for those gates (hotel already PAID).
    await prisma.procedureOrder.update({
      where: { id: order.id },
      data: { status: "PROPOSED", inPackage: false, paidAt: order.paidAt ?? new Date() },
    });
    try {
      if (order.schedulingMode === "OPEN") {
        const { pinOpenAttendanceOrders } = await import(
          "@/domain/procedure/open-attendance"
        );
        await pinOpenAttendanceOrders([order.id], {});
      } else {
        await placeConfirmedProcedures([order.id], {
          scheduleBefore: await stayEndForOrders([order.id]),
          deadlineMs: Date.now() + PLACE_CONFIRMED_BUDGET_MS,
        });
      }
    } catch (err) {
      const code = err instanceof Error ? (err as Error & { code?: string }).code : undefined;
      if (code === ANAMNESIS_REQUIRED || code === "COMPLAINT_REQUIRED" || code === "DIAGNOSIS_REQUIRED" || code === CARE_TEAM_REQUIRED) {
        console.warn("Walk-in settlement: left PROPOSED until clinical gates pass", {
          orderId: order.id,
          code,
        });
      } else {
        throw err;
      }
    }
  }
  await prisma.procedureOrder.update({
    where: { id: order.id },
    data: { extraTicketIssuedAt: new Date(), extraTicketId: ticketId },
  });
  return true;
}

/**
 * Cancel paid not-COMPLETED extra and post folio reversal (clinic-initiated).
 */
export async function cancelPaidExtraWithFolioReverse(
  orderId: string,
  actorUserId: string,
): Promise<{ stornoPrintPath: string }> {
  const order = await prisma.procedureOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new PackageAssignError("Not found", "NOT_FOUND", 404);
  if (!["SCHEDULED", "PROPOSED"].includes(order.status)) {
    throw new PackageAssignError(
      "Only SCHEDULED extras can be reversed from clinic",
      "INVALID_STATUS",
      400,
    );
  }
  if (Number(order.amountNet) <= 0) {
    throw new PackageAssignError("Not a paid extra", "NOT_PAID", 400);
  }

  const amount = Number(order.amountNet);
  if (order.reservationId) {
    try {
      const productSku = await tryResolveSellableSku(order.procedureCode);
      const revenueCode = await revenueCodeForServiceLine(order.procedureCode);
      await postHotelRoomCharge({
        reservationId: order.reservationId,
        amount: -amount,
        description: `Reverse: ${order.procedureName}`,
        externalTicketId: `rev-${order.extraTicketId ?? order.id}`,
        productSku: productSku ?? undefined,
        qty: order.quantity,
        revenueCode,
      });
    } catch (err) {
      console.error("[extras] folio reverse failed", orderId, err);
      throw new PackageAssignError("Folio reverse failed", "FOLIO_REVERSE_FAILED", 502);
    }
  }

  await prisma.procedureOrder.update({
    where: { id: orderId },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelReason: "clinic_extra_reverse",
    },
  });
  await releaseProcedureOccupancy([orderId]);
  await recordClinicAudit(
    { userId: actorUserId },
    "ProcedureOrder",
    orderId,
    "EXTRA_FOLIO_REVERSE",
    { amount },
  );
  const { extraStornoPrintPath } = await import("@/domain/procedure/extra-ticket");
  return { stornoPrintPath: extraStornoPrintPath(orderId, order.organizationId) };
}

/**
 * Hotel void inbound: cancel matching order + clear ticket.
 */
export async function applyHotelVoidToExtra(input: {
  externalTicketId?: string;
  orderId?: string;
}): Promise<{ cancelled: boolean; reason?: string }> {
  const order = input.orderId
    ? await prisma.procedureOrder.findUnique({ where: { id: input.orderId } })
    : input.externalTicketId
      ? await prisma.procedureOrder.findFirst({
          where: { extraTicketId: input.externalTicketId },
        })
      : null;
  if (!order) return { cancelled: false, reason: "not_found" };
  // Idempotent retry after hotel already cancelled in clinic but failed to drop the charge.
  if (order.status === "CANCELLED" && order.cancelReason === "hotel_folio_void") {
    return { cancelled: true };
  }
  if (["COMPLETED", "CHECKED_IN"].includes(order.status)) {
    return { cancelled: false, reason: "received" };
  }
  if (order.status === "CANCELLED") {
    return { cancelled: false, reason: "received" };
  }
  if (order.status === "NO_SHOW") {
    const { getClinicSettings } = await import("@/domain/settings/settings.service");
    const settings = await getClinicSettings();
    if (settings.noShowKeepsCharge) return { cancelled: false, reason: "received" };
  }
  if (order.status === "SCHEDULED" || order.status === "PROPOSED") {
    await releaseProcedureOccupancy([order.id]);
  }
  await prisma.procedureOrder.update({
    where: { id: order.id },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelReason: "hotel_folio_void",
      extraTicketId: null,
      extraTicketIssuedAt: null,
    },
  });
  return { cancelled: true };
}

/**
 * Close unpaid extras without a folio charge. Seated rows release the cabin.
 * Day-end may pass today's seated, overdue scheduledAt, or unseated created
 * before today. Checkout passes every remaining unpaid row on the episode.
 */
export async function closeUnpaidExtras(
  where: Prisma.ProcedureOrderWhereInput,
  reason: string,
): Promise<number> {
  const rows = await prisma.procedureOrder.findMany({
    where: { ...where, status: "PENDING_PAY", inPackage: false },
    select: { id: true },
  });
  if (rows.length === 0) return 0;
  const ids = rows.map((row) => row.id);
  await releaseProcedureOccupancy(ids);
  await prisma.procedureOrder.updateMany({
    where: { id: { in: ids }, status: "PENDING_PAY" },
    data: {
      status: "UNPAID_MISSED",
      resourceId: null,
      cancelledAt: new Date(),
      cancelReason: reason,
    },
  });
  return ids.length;
}

/** Reception drops one unpaid row. It does not return to the pay basket. */
export async function cancelUnpaidExtra(orderId: string, actorUserId: string): Promise<void> {
  const order = await prisma.procedureOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new PackageAssignError("Not found", "NOT_FOUND", 404);
  if (order.status !== "PENDING_PAY" || order.inPackage) {
    throw new PackageAssignError("Only an unpaid extra can be cancelled here", "INVALID_STATUS", 400);
  }
  await releaseProcedureOccupancy([order.id]);
  // Never-seated FIXED (no cabin): hard delete — no CANCELLED ghost on the episode.
  // OPEN day-pins also have no cabin; hard delete the unpaid pin the same way.
  if (!order.resourceId) {
    await recordClinicAudit(
      { userId: actorUserId },
      "ProcedureOrder",
      order.id,
      "EXTRA_UNPAID_CANCEL",
      { before: { status: "PENDING_PAY", resourceId: null }, after: { deleted: true } },
    );
    await prisma.procedureOrderSite.deleteMany({ where: { procedureOrderId: order.id } });
    await prisma.procedureOrder.delete({ where: { id: order.id } });
    return;
  }
  await prisma.procedureOrder.update({
    where: { id: order.id },
    data: {
      status: "CANCELLED",
      resourceId: null,
      cancelledAt: new Date(),
      cancelledByUserId: actorUserId,
      cancelReason: "reception_unpaid_cancel",
    },
  });
  await recordClinicAudit(
    { userId: actorUserId },
    "ProcedureOrder",
    order.id,
    "EXTRA_UNPAID_CANCEL",
    { before: { status: "PENDING_PAY" }, after: { status: "CANCELLED" } },
  );
}

/** Checkout: remaining unpaid extras become missed-unpaid and free their cabins. */
export async function purgePendingExtrasForEpisode(episodeId: string): Promise<number> {
  // Mid-seat PROPOSED leftovers are not PENDING_PAY — hard-delete before soft-close.
  const abandoned = await hardDeleteAbandonedExtraProposals({
    episodeId,
    createdBefore: new Date(),
  });
  const closed = await closeUnpaidExtras(
    { clinicalEpisodeId: episodeId },
    "unpaid_checkout",
  );
  return abandoned + closed;
}
