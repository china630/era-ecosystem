import type { Prisma, ProcedureOrderStatus, PractitionerStaffKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { bakuDayBounds } from "@/domain/ops/day-summary.service";
import { bakuTimeLabel } from "@/lib/baku-day";
import { yearMonthOfYmd } from "@/domain/staff/staff-kind";
import { listProcedureDeskStaff } from "@/domain/procedure/procedure-desk-staff";
import { listNurseSheetFormOptions } from "@/domain/appointment/appointment-calendar.service";
import { requestOrganizationId } from "@/lib/request-organization";
import { PRINT_PROCEDURE_STATUSES } from "@/domain/print/print-procedures.service";
import {
  compareOpenUnseatedFirst,
  isOpenUnseatedOrder,
} from "@/domain/procedure/open-attendance-order";
import { boardOccupancyDisplay } from "@/domain/procedure/board-display-time";
import {
  loadCatalogDisplayNameMap,
  resolveOrderDisplayName,
} from "@/domain/catalog/catalog-display-name.service";
import { printLabel } from "@/domain/print/print-labels";
import type { PrintLang } from "@/domain/print/print-types";

const SHEET_STATUSES: ProcedureOrderStatus[] = [...PRINT_PROCEDURE_STATUSES];

export type NurseSheetHomeCabin = {
  id: string;
  code: string;
  name: string;
};

export type NurseSheetDayStaffRow = {
  practitionerId: string;
  fullName: string;
  staffKind: PractitionerStaffKind;
  homeCabin: NurseSheetHomeCabin | null;
  sessionCount: number;
  /** Distinct procedures this person has on the day (for board column + filter). */
  procedures: Array<{ code: string; name: string }>;
};

export type NurseSheetDayBoard = {
  date: string;
  staff: NurseSheetDayStaffRow[];
  procedures: Array<{ code: string; name: string }>;
  unassignedSessionCount: number;
};

export type NurseSheetSessionRow = {
  id: string;
  time: string;
  procedureName: string;
  patient: string;
  hotelRoom: string;
  cabin: string;
  status: string;
  note: string;
};

/** Shared day filter for reception nurse sheets (aligned with print nurse-day). */
export function nurseSheetDayOrderWhere(date: string): Prisma.ProcedureOrderWhereInput {
  const { start, end } = bakuDayBounds(date);
  const openUnpaidWithStaff: Prisma.ProcedureOrderWhereInput = {
    status: "PENDING_PAY",
    schedulingMode: "OPEN",
    allocations: { some: { role: "STAFF", practitionerId: { not: null } } },
  };
  return {
    scheduledAt: { gte: start, lt: end },
    OR: [
      { status: { in: SHEET_STATUSES } },
      { status: "PENDING_PAY", resourceId: { not: null } },
      openUnpaidWithStaff,
    ],
    AND: [
      {
        OR: [
          { status: { not: "PENDING_PAY" } },
          { resourceId: { not: null } },
          openUnpaidWithStaff,
        ],
      },
      { OR: [{ clinicalEpisodeId: null }, { clinicalEpisode: { status: "OPEN" } }] },
    ],
  };
}

/**
 * Parse `ids` query: comma-separated and/or repeated values.
 * Empty / whitespace-only tokens are dropped; order is preserved (first wins for dupes).
 */
export function parsePractitionerIdsParam(
  raw: string | string[] | null | undefined,
): string[] {
  const parts = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    for (const token of String(part).split(",")) {
      const id = token.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** First home cabin per practitioner for the Baku month of `date` (sortOrder, then id). */
export async function loadHomeCabinsForDate(
  date: string,
  practitionerIds: string[],
): Promise<Map<string, NurseSheetHomeCabin>> {
  const map = new Map<string, NurseSheetHomeCabin>();
  if (practitionerIds.length === 0) return map;
  const organizationId = requestOrganizationId();
  const yearMonth = yearMonthOfYmd(date);
  const lines = await prisma.staffDutyLine.findMany({
    where: {
      organizationId,
      practitionerId: { in: practitionerIds },
      homeResourceId: { not: null },
      roster: { yearMonth },
    },
    select: {
      practitionerId: true,
      sortOrder: true,
      id: true,
      homeResource: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
  for (const line of lines) {
    if (!line.practitionerId || !line.homeResource) continue;
    if (map.has(line.practitionerId)) continue;
    map.set(line.practitionerId, {
      id: line.homeResource.id,
      code: line.homeResource.code,
      name: line.homeResource.name,
    });
  }
  return map;
}

export async function listNurseSheetsDayBoard(
  date: string,
  lang?: string,
): Promise<NurseSheetDayBoard> {
  const organizationId = requestOrganizationId();
  const [deskStaff, procedures, orders] = await Promise.all([
    listProcedureDeskStaff(),
    listNurseSheetFormOptions(organizationId),
    prisma.procedureOrder.findMany({
      where: nurseSheetDayOrderWhere(date),
      select: {
        procedureCode: true,
        procedureName: true,
        procedureTypeId: true,
        allocations: {
          where: { role: "STAFF", practitionerId: { not: null } },
          select: { practitionerId: true },
        },
      },
    }),
  ]);

  const printLang: PrintLang =
    lang === "az" || lang === "ru" ? lang : "en";
  const catalogNames = await loadCatalogDisplayNameMap(
    orders.map((order) => order.procedureCode),
    printLang,
  );

  const sessionCount = new Map<string, number>();
  const proceduresByStaff = new Map<string, Map<string, string>>();
  let unassignedSessionCount = 0;
  for (const order of orders) {
    const staffIds = [
      ...new Set(
        order.allocations
          .map((row) => row.practitionerId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (staffIds.length === 0) {
      unassignedSessionCount += 1;
      continue;
    }
    const code = order.procedureCode;
    const name = resolveOrderDisplayName(order, catalogNames);
    for (const id of staffIds) {
      sessionCount.set(id, (sessionCount.get(id) ?? 0) + 1);
      const bag = proceduresByStaff.get(id) ?? new Map<string, string>();
      if (!bag.has(code)) bag.set(code, name);
      proceduresByStaff.set(id, bag);
    }
  }

  const deskIds = deskStaff.map((row) => row.id);
  const homeByPerson = await loadHomeCabinsForDate(date, deskIds);
  const staff: NurseSheetDayStaffRow[] = deskStaff
    .map((row) => {
      const bag = proceduresByStaff.get(row.id);
      const procedures = bag
        ? [...bag.entries()]
            .map(([code, name]) => ({ code, name }))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
        : [];
      return {
        practitionerId: row.id,
        fullName: row.fullName?.trim() || row.id,
        staffKind: row.staffKind,
        homeCabin: homeByPerson.get(row.id) ?? null,
        sessionCount: sessionCount.get(row.id) ?? 0,
        procedures,
      };
    })
    .filter((row) => row.sessionCount > 0 || row.homeCabin)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, undefined, { sensitivity: "base" }));

  return {
    date,
    staff,
    procedures,
    unassignedSessionCount,
  };
}

export async function listNurseSheetSessions(input: {
  date: string;
  practitionerId: string;
  lang?: string;
}): Promise<{ date: string; practitionerId: string; fullName: string; sessions: NurseSheetSessionRow[] }> {
  const practitionerId = input.practitionerId.trim();
  const staff = await prisma.practitioner.findFirst({
    where: { id: practitionerId },
    select: { fullName: true },
  });
  const lang: PrintLang =
    input.lang === "az" || input.lang === "ru" ? input.lang : "en";
  const orders = await prisma.procedureOrder.findMany({
    where: {
      ...nurseSheetDayOrderWhere(input.date),
      allocations: { some: { role: "STAFF", practitionerId } },
    },
    include: {
      patientRef: { select: { fullName: true } },
      clinicalEpisode: { select: { roomNumber: true } },
      resource: { select: { id: true, code: true, name: true } },
    },
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
  });
  orders.sort((a, b) =>
    compareOpenUnseatedFirst(
      { openUnseated: isOpenUnseatedOrder(a), atMs: a.scheduledAt.getTime() },
      { openUnseated: isOpenUnseatedOrder(b), atMs: b.scheduledAt.getTime() },
    ),
  );
  const catalogNames = await loadCatalogDisplayNameMap(
    orders.map((order) => order.procedureCode),
    lang,
  );
  const sessions: NurseSheetSessionRow[] = orders.map((order) => {
    const openUnseated = isOpenUnseatedOrder(order);
    const clock = boardOccupancyDisplay({
      status: order.status,
      schedulingMode: order.schedulingMode,
      resourceId: order.resourceId,
      hasResource: Boolean(order.resourceId),
      scheduledAt: order.scheduledAt.toISOString(),
      endsAt: order.endsAt?.toISOString() ?? null,
      actualStartsAt: order.actualStartsAt?.toISOString() ?? null,
      actualEndsAt: order.actualEndsAt?.toISOString() ?? null,
    });
    const time =
      clock.kind === "open" || openUnseated
        ? printLabel(lang, "openAttendance")
        : clock.endIso
          ? `${bakuTimeLabel(clock.startIso)}-${bakuTimeLabel(clock.endIso)}`
          : bakuTimeLabel(clock.startIso);
    return {
      id: order.id,
      time,
      procedureName: resolveOrderDisplayName(order, catalogNames),
      patient: order.patientRef.fullName?.trim() || "—",
      hotelRoom: order.clinicalEpisode?.roomNumber?.trim() || "—",
      cabin: openUnseated
        ? "—"
        : order.resource?.name?.trim() || order.resource?.code?.trim() || "—",
      status: order.status,
      note: order.note?.trim() || "",
    };
  });
  return {
    date: input.date,
    practitionerId,
    fullName: staff?.fullName?.trim() || practitionerId,
    sessions,
  };
}
