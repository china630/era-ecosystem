import { prisma } from "@/lib/prisma";
import { getSchedulingSettings } from "@/domain/settings/scheduling-settings";
import { validateProcedureCompatibility } from "@/lib/procedure-compatibility.service";
import {
  hasProcedureSameDay,
  validatePatientConsecutiveGap,
} from "@/lib/treatment-planner.service";
import { getResourceCalendar } from "@/lib/procedure-scheduling.service";
import { clinicDayIsClosed } from "@/domain/planning/slot-decision";
import { countResourceAllocations } from "@/domain/procedure/procedure-allocation.service";
import { cabinMatchesGuest } from "@/domain/procedure/resource-sex";
import { resourceMatrixSlotGone } from "@/domain/procedure/resource-matrix-slot";
import { addBakuDays, bakuDateKey, bakuDayBounds } from "@/lib/baku-day";

function addMinutes(d: Date, mins: number): Date {
  return new Date(d.getTime() + mins * 60_000);
}

/**
 * Free slots for a resource (hotel inventory style).
 * Exhausted / conflicted slots are omitted — never offered in pickers.
 */
export async function listAvailableResourceSlots(input: {
  date: Date;
  resourceId?: string;
  procedureCode?: string;
  patientRefId?: string;
  excludeOrderId?: string;
  durationMin?: number;
}) {
  const { schedulingSlotMinutes } = await getSchedulingSettings();
  const dayYmd = bakuDateKey(input.date);
  if (await clinicDayIsClosed(dayYmd)) return [];
  const { start: dayStart } = bakuDayBounds(dayYmd);

  const calendar = await getResourceCalendar(dayStart, {
    procedureCode: input.procedureCode,
  });
  let resources = input.resourceId
    ? calendar.filter((r) => r.resourceId === input.resourceId)
    : calendar;
  if (input.patientRefId && resources.length > 0) {
    const patient = await prisma.patientRef.findUnique({
      where: { id: input.patientRefId },
      select: { sex: true },
    });
    const rows = await prisma.resource.findMany({
      where: { id: { in: resources.map((row) => row.resourceId) } },
      select: { id: true, sexAudience: true },
    });
    const audience = new Map(rows.map((row) => [row.id, row.sexAudience]));
    resources = resources.filter((row) => cabinMatchesGuest(audience.get(row.resourceId), patient?.sex));
  }

  const procedureType = input.procedureCode
    ? await prisma.procedureType.findFirst({ where: { code: input.procedureCode } })
    : null;
  if (procedureType) {
    const { loadStaffByDayForScan } = await import("@/lib/treatment-planner.service");
    const staff = await loadStaffByDayForScan([procedureType.id], dayYmd, addBakuDays(dayYmd, 1));
    if ((staff.get(`${procedureType.id}|${dayYmd}`) ?? []).length === 0) return [];
  }
  const duration = input.durationMin ?? procedureType?.durationMin ?? schedulingSlotMinutes;

  const out: Array<{
    resourceId: string;
    resourceCode: string;
    resourceName: string;
    startsAt: string;
    endsAt: string;
  }> = [];

  for (const row of resources) {
    const capacity =
      (await prisma.resource.findUnique({ where: { id: row.resourceId } }))?.capacity ?? 1;

    for (const slot of row.slots) {
      if (slot.occupied || slot.lunch) continue;
      const slotStart = new Date(slot.time);
      if (bakuDateKey(slotStart) !== dayYmd) continue;
      const adjusted = slotStart;
      const slotEnd = addMinutes(adjusted, duration);

      const overlapping = await countResourceAllocations(
        row.resourceId,
        adjusted,
        slotEnd,
        input.excludeOrderId,
      );
      if (overlapping >= capacity) continue;

      if (input.patientRefId && input.procedureCode) {
        if (
          await hasProcedureSameDay(
            input.patientRefId,
            input.procedureCode,
            adjusted,
            input.excludeOrderId,
          )
        ) {
          continue;
        }
        const { start: sameDayStart, end: sameDayEnd } = bakuDayBounds(bakuDateKey(adjusted));
        const sameDayOrders = await prisma.procedureOrder.findMany({
          where: {
            patientRefId: input.patientRefId,
            scheduledAt: { gte: sameDayStart, lt: sameDayEnd },
            AND: [
              { status: { notIn: ["CANCELLED", "NO_SHOW", "UNPAID_MISSED"] } },
              {
                OR: [{ status: { not: "PENDING_PAY" } }, { resourceId: { not: null } }],
              },
            ],
            id: input.excludeOrderId ? { not: input.excludeOrderId } : undefined,
          },
        });
        const violations = await validateProcedureCompatibility({
          candidateCode: input.procedureCode,
          startAt: adjusted,
          endAt: slotEnd,
          existing: sameDayOrders.map((o) => ({
            procedureCode: o.procedureCode,
            startAt: o.scheduledAt,
            endAt: o.endsAt ?? addMinutes(o.scheduledAt, duration),
          })),
        });
        if (violations.length > 0) continue;

        const gapErr = await validatePatientConsecutiveGap({
          patientRefId: input.patientRefId,
          startAt: adjusted,
          endAt: slotEnd,
          excludeOrderId: input.excludeOrderId,
          candidatePatientRestMinutes: procedureType?.patientRestMinutes ?? 15,
        });
        if (gapErr) continue;
      }

      out.push({
        resourceId: row.resourceId,
        resourceCode: row.code,
        resourceName: row.name,
        startsAt: adjusted.toISOString(),
        endsAt: slotEnd.toISOString(),
      });
    }
  }

  return out;
}

export async function getResourceDayMatrix(date: Date, locale = "az") {
  const dayYmd = bakuDateKey(date);
  const closed = await clinicDayIsClosed(dayYmd);
  if (closed) {
    return {
      date: dayYmd,
      closed: true,
      resources: [] as Awaited<ReturnType<typeof getResourceCalendar>>,
      openAttendance: {
        waiting: 0,
        inCabin: 0,
        capacity: 0,
        bands: [] as [],
        rows: [] as [],
      },
    };
  }
  const calendar = await getResourceCalendar(date);
  const orderIds = calendar
    .flatMap((r) => r.slots.map((s) => s.procedureOrderId))
    .filter(Boolean) as string[];
  const orders =
    orderIds.length > 0
      ? await prisma.procedureOrder.findMany({
          where: { id: { in: [...new Set(orderIds)] } },
          select: {
            id: true,
            status: true,
            patientRefId: true,
            procedureCode: true,
            procedureName: true,
            manuallyAdjusted: true,
            schedulingMode: true,
            patientRef: { select: { refCode: true } },
            clinicalEpisode: { select: { roomNumber: true, status: true } },
          },
        })
      : [];
  const byId = new Map(orders.map((o) => [o.id, o]));
  const { loadOpenAttendanceForesight } = await import(
    "@/domain/procedure/open-attendance"
  );
  const openAttendance = await loadOpenAttendanceForesight(date);

  const { loadCatalogDisplayNameMap, resolveOrderDisplayName } = await import(
    "@/domain/catalog/catalog-display-name.service"
  );
  const catalogCodes = [
    ...orders.map((o) => o.procedureCode),
    ...openAttendance.rows.map((r) => r.procedureCode),
    ...openAttendance.bands.map((b) => b.procedureCode),
  ];
  const catalogNames = await loadCatalogDisplayNameMap(catalogCodes, locale);
  // Cache miss: Prefer ProcedureType.name when Latin (avoids Cyrillic order snapshots on az).
  const missing = [...new Set(catalogCodes)].filter(
    (c) => c && !catalogNames.has(c),
  );
  if (missing.length > 0) {
    const types = await prisma.procedureType.findMany({
      where: { code: { in: missing } },
      select: { code: true, name: true },
    });
    for (const pt of types) {
      const name = pt.name?.trim() || "";
      if (name && /^[\x20-\x7E]+$/.test(name) && /[A-Za-z]/.test(name)) {
        catalogNames.set(pt.code, name);
      }
    }
  }

  return {
    date: bakuDateKey(date),
    closed: false,
    openAttendance: {
      ...openAttendance,
      bands: openAttendance.bands.map((band) => ({
        ...band,
        procedureName: resolveOrderDisplayName(
          { procedureCode: band.procedureCode, procedureName: band.procedureName },
          catalogNames,
        ),
      })),
      rows: openAttendance.rows.map((row) => ({
        ...row,
        procedureName: resolveOrderDisplayName(
          { procedureCode: row.procedureCode, procedureName: row.procedureName },
          catalogNames,
        ),
      })),
    },
    resources: calendar.map((r) => ({
      ...r,
      slots: r.slots.map((s) => {
        const ord = s.procedureOrderId ? byId.get(s.procedureOrderId) : undefined;
        const gone = resourceMatrixSlotGone({
          orderStatus: ord?.status,
          episodeStatus: ord?.clinicalEpisode?.status,
        });
        const procedureName = gone
          ? undefined
          : ord
            ? resolveOrderDisplayName(
                { procedureCode: ord.procedureCode, procedureName: ord.procedureName },
                catalogNames,
              )
            : s.procedureName;
        const cabinRest =
          !gone && "cabinRest" in s ? Boolean((s as { cabinRest?: boolean }).cabinRest) : false;
        return {
          ...s,
          procedureName: cabinRest ? undefined : procedureName,
          status: gone || cabinRest ? undefined : ord?.status,
          patientRefId: gone || cabinRest ? undefined : ord?.patientRefId,
          patientRefCode: gone || cabinRest ? undefined : ord?.patientRef?.refCode ?? undefined,
          // Episode may stay CLOSED after checkout; keep room when still stored.
          roomNumber: gone || cabinRest ? undefined : ord?.clinicalEpisode?.roomNumber ?? undefined,
          procedureCode: gone || cabinRest ? undefined : ord?.procedureCode,
          manuallyAdjusted: cabinRest ? undefined : ord?.manuallyAdjusted,
          schedulingMode: cabinRest ? undefined : ord?.schedulingMode,
          occupied: gone ? false : s.occupied,
          blocked: gone ? false : s.occupied,
          cabinRest,
          lunch: s.lunch,
          outside: "outside" in s ? Boolean((s as { outside?: boolean }).outside) : false,
          resourceGapMinutes:
            "resourceGapMinutes" in s
              ? (s as { resourceGapMinutes?: number }).resourceGapMinutes
              : undefined,
        };
      }),
    })),
  };
}
