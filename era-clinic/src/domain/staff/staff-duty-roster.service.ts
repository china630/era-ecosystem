import type { PractitionerStaffKind, StaffAbsenceKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { bakuYmd } from "@/domain/appointment/practitioner-schedule.service";
import { bakuDayBounds } from "@era/satellite-kit/time";
import { recordClinicAudit } from "@/lib/satellite-audit";
import {
  emptyRosterReassignSummary,
  isAbsentOnYmd,
  isYearMonth,
  planRosterStaffReassignment,
  previousYearMonth,
  resolveDutyCandidates,
  rosterStaffKinds,
  StaffDutyError,
  yearMonthOfYmd,
  yearMonthYmdBounds,
  type DutyCandidate,
  type RosterReassignSummary,
} from "@/domain/staff/staff-kind";

const BAKU_OFFSET = "+04:00";

function bakuMidnight(ymd: string): Date {
  return new Date(`${ymd}T00:00:00${BAKU_OFFSET}`);
}

export function assertYearMonth(yearMonth: string): string {
  if (!isYearMonth(yearMonth)) {
    throw new StaffDutyError("yearMonth must be YYYY-MM");
  }
  return yearMonth;
}

import { isWoProcedureCode } from "@/lib/import/seed-catalog-match";
import { loadCatalogDisplayNameMap } from "@/domain/catalog/catalog-display-name.service";

async function listProcedureTypesOrdered() {
  const rows = await prisma.procedureType.findMany({
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true },
  });
  return rows.filter((row) => !isWoProcedureCode(row.code));
}

async function listStaff(staffKind: PractitionerStaffKind) {
  return prisma.practitioner.findMany({
    where: { active: true, staffKind: { in: rosterStaffKinds(staffKind) } },
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      code: true,
      fullName: true,
      specialty: true,
      staffKind: true,
      skills: {
        where: { active: true },
        select: { procedureTypeId: true },
      },
    },
  });
}

export async function listAbsencesOverlappingMonth(
  yearMonth: string,
  practitionerIds: string[],
) {
  if (practitionerIds.length === 0) return [];
  const { fromYmd, toYmd } = yearMonthYmdBounds(yearMonth);
  const from = bakuMidnight(fromYmd);
  const to = bakuMidnight(toYmd);
  return prisma.staffAbsence.findMany({
    where: {
      practitionerId: { in: practitionerIds },
      startsOn: { lte: to },
      endsOn: { gte: from },
    },
    orderBy: { startsOn: "asc" },
  });
}

export async function listDayOffsInMonth(yearMonth: string, practitionerIds: string[]) {
  if (practitionerIds.length === 0) return [];
  const { fromYmd, toYmd } = yearMonthYmdBounds(yearMonth);
  const from = bakuMidnight(fromYmd);
  const to = bakuMidnight(toYmd);
  return prisma.practitionerScheduleException.findMany({
    where: {
      practitionerId: { in: practitionerIds },
      kind: "DAY_OFF",
      date: { gte: from, lte: to },
    },
    select: { practitionerId: true, date: true, note: true },
    orderBy: { date: "asc" },
  });
}

function absenceWarningsForPractitioner(
  practitionerId: string,
  absences: Array<{
    practitionerId: string;
    kind: StaffAbsenceKind;
    startsOn: Date;
    endsOn: Date;
    note: string | null;
  }>,
  dayOffs: Array<{ practitionerId: string; date: Date; note: string | null }>,
) {
  const ranges = absences
    .filter((a) => a.practitionerId === practitionerId)
    .map((a) => ({
      kind: a.kind,
      from: a.startsOn.toISOString().slice(0, 10),
      to: a.endsOn.toISOString().slice(0, 10),
      note: a.note,
    }));
  const offs = dayOffs
    .filter((d) => d.practitionerId === practitionerId)
    .map((d) => ({
      kind: "DAY_OFF" as const,
      from: bakuYmd(d.date),
      to: bakuYmd(d.date),
      note: d.note,
    }));
  return [...ranges, ...offs];
}

async function seedLinesFromPrevious(
  rosterId: string,
  yearMonth: string,
  staffKind: PractitionerStaffKind,
): Promise<string | null> {
  type PrevDutyLine = {
    procedureTypeId: string;
    practitionerId: string | null;
    homeResourceId?: string | null;
    stable: boolean;
    note: string | null;
  };
  const types = await listProcedureTypesOrdered();
  const prev = await prisma.staffDutyRoster.findUnique({
    where: {
      organizationId_yearMonth_staffKind: {
        organizationId: requestOrganizationId(),
        yearMonth: previousYearMonth(yearMonth),
        staffKind,
      },
    },
    include: { lines: true },
  });
  const prevLines = (prev?.lines ?? []) as PrevDutyLine[];
  const data: Array<{
    rosterId: string;
    procedureTypeId: string;
    practitionerId: string | null;
    homeResourceId: string | null;
    stable: boolean;
    sortOrder: number;
    note: string | null;
  }> = [];
  let sortOrder = 0;
  for (const pt of types) {
    const copies = prevLines.filter(
      (line) => line.procedureTypeId === pt.id && line.practitionerId,
    );
    if (copies.length === 0) {
      const blank = prevLines.find((line) => line.procedureTypeId === pt.id);
      data.push({
        rosterId,
        procedureTypeId: pt.id,
        practitionerId: null,
        homeResourceId: null,
        stable: blank?.stable ?? false,
        sortOrder: sortOrder++,
        note: blank?.note ?? null,
      });
      continue;
    }
    for (const copied of copies) {
      data.push({
        rosterId,
        procedureTypeId: pt.id,
        practitionerId: copied.practitionerId,
        homeResourceId: copied.homeResourceId ?? null,
        stable: copied.stable,
        sortOrder: sortOrder++,
        note: copied.note,
      });
    }
  }
  await prisma.staffDutyLine.createMany({ data });
  return prev?.yearMonth ?? null;
}

async function withCatalogProcedureNames<T extends { procedureCode: string; procedureName: string }>(
  rows: T[],
  locale: string | undefined,
): Promise<T[]> {
  if (!locale || rows.length === 0) return rows;
  const names = await loadCatalogDisplayNameMap(
    rows.map((row) => row.procedureCode),
    locale,
  );
  return rows.map((row) => {
    const name = names.get(row.procedureCode)?.trim();
    return name ? { ...row, procedureName: name } : row;
  });
}

export async function getOrCreateDutyRoster(input: {
  yearMonth: string;
  staffKind?: PractitionerStaffKind;
  locale?: string;
}) {
  const yearMonth = assertYearMonth(input.yearMonth);
  const staffKind = input.staffKind ?? "NURSE";
  const organizationId = requestOrganizationId();

  let roster = await prisma.staffDutyRoster.findUnique({
    where: {
      organizationId_yearMonth_staffKind: { organizationId, yearMonth, staffKind },
    },
  });

  if (!roster) {
    roster = await prisma.staffDutyRoster.create({
      data: { yearMonth, staffKind, status: "DRAFT" },
    });
    if (!roster) throw new Error("Failed to ensure staff duty roster");
    const copiedFrom = await seedLinesFromPrevious(roster.id, yearMonth, staffKind);
    if (copiedFrom) {
      roster = await prisma.staffDutyRoster.update({
        where: { id: roster.id },
        data: { copiedFromYearMonth: copiedFrom },
      });
    }
  } else {
    await syncMissingProcedureLines(roster.id);
  }
  if (!roster) throw new Error("Failed to ensure staff duty roster");

  return loadRosterView(roster.id, yearMonth, staffKind, input.locale);
}

async function syncMissingProcedureLines(rosterId: string) {
  const types = await listProcedureTypesOrdered();
  const existing = await prisma.staffDutyLine.findMany({
    where: { rosterId },
    select: { procedureTypeId: true },
  });
  const have = new Set(existing.map((l) => l.procedureTypeId));
  const missing = types.filter((pt) => !have.has(pt.id));
  if (missing.length === 0) return;
  await prisma.staffDutyLine.createMany({
    data: missing.map((pt, idx) => ({
      rosterId,
      procedureTypeId: pt.id,
      sortOrder: existing.length + idx,
    })),
  });
}

async function loadRosterView(
  rosterId: string,
  yearMonth: string,
  staffKind: PractitionerStaffKind,
  locale?: string,
) {
  const roster = await prisma.staffDutyRoster.findUniqueOrThrow({
    where: { id: rosterId },
    include: {
      lines: {
        include: {
          procedureType: {
            select: {
              id: true,
              code: true,
              name: true,
              resourceCode: true,
              requirements: {
                where: { role: "LOCATION" },
                select: { resourceCode: true, role: true },
              },
            },
          },
          practitioner: {
            select: { id: true, code: true, fullName: true, staffKind: true },
          },
          homeResource: { select: { id: true, code: true, name: true } },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
  const staff = await listStaff(staffKind);
  const staffIds = staff.map((s) => s.id);
  const organizationId = requestOrganizationId();
  const [absences, dayOffs] = await Promise.all([
    listAbsencesOverlappingMonth(yearMonth, staffIds),
    listDayOffsInMonth(yearMonth, staffIds),
  ]);

  const cabinCodes = new Set<string>();
  for (const line of roster.lines) {
    for (const req of line.procedureType.requirements) {
      const code = req.resourceCode?.trim();
      if (code) cabinCodes.add(code);
    }
    const fallback = line.procedureType.resourceCode?.trim();
    if (fallback) cabinCodes.add(fallback);
  }
  const cabinRows =
    cabinCodes.size > 0
      ? await prisma.resource.findMany({
          where: { organizationId, code: { in: [...cabinCodes] } },
          select: { id: true, code: true, name: true },
          orderBy: { code: "asc" },
        })
      : [];
  const cabinByCode = new Map(cabinRows.map((row) => [row.code, row]));
  const cabinsByProcedureTypeId: Record<
    string,
    Array<{ id: string; code: string; name: string }>
  > = {};
  for (const line of roster.lines) {
    if (cabinsByProcedureTypeId[line.procedureTypeId]) continue;
    const codes = new Set<string>();
    for (const req of line.procedureType.requirements) {
      const code = req.resourceCode?.trim();
      if (code) codes.add(code);
    }
    if (codes.size === 0 && line.procedureType.resourceCode?.trim()) {
      codes.add(line.procedureType.resourceCode.trim());
    }
    cabinsByProcedureTypeId[line.procedureTypeId] = [...codes]
      .sort()
      .map((code) => cabinByCode.get(code))
      .filter((row): row is { id: string; code: string; name: string } => Boolean(row));
  }

  const lines = roster.lines.map((line) => ({
    id: line.id,
    procedureTypeId: line.procedureTypeId,
    procedureCode: line.procedureType.code,
    procedureName: line.procedureType.name,
    practitionerId: line.practitionerId,
    practitionerName: line.practitioner?.fullName ?? null,
    homeResourceId: line.homeResourceId,
    homeResourceCode: line.homeResource?.code ?? null,
    homeResourceName: line.homeResource?.name ?? null,
    stable: line.stable,
    note: line.note,
    warnings: line.practitionerId
      ? absenceWarningsForPractitioner(line.practitionerId, absences, dayOffs)
      : [],
  }));

  return {
    roster: {
      id: roster.id,
      yearMonth: roster.yearMonth,
      staffKind: roster.staffKind,
      status: roster.status,
      approvedAt: roster.approvedAt,
      approvedByUserId: roster.approvedByUserId,
      copiedFromYearMonth: roster.copiedFromYearMonth,
      note: roster.note,
    },
    lines: await withCatalogProcedureNames(lines, locale),
    cabinsByProcedureTypeId,
    staff: staff.map((s) => ({
      id: s.id,
      code: s.code,
      fullName: s.fullName,
      specialty: s.specialty,
      staffKind: s.staffKind,
      skillProcedureTypeIds: s.skills.map((sk) => sk.procedureTypeId),
      warnings: absenceWarningsForPractitioner(s.id, absences, dayOffs),
    })),
    absences: absences.map((a) => ({
      id: a.id,
      practitionerId: a.practitionerId,
      kind: a.kind,
      startsOn: a.startsOn.toISOString().slice(0, 10),
      endsOn: a.endsOn.toISOString().slice(0, 10),
      note: a.note,
    })),
    dayOverrides: await withCatalogProcedureNames(
      await listDayOverridesForRoster(rosterId, yearMonth),
      locale,
    ),
  };
}

export type DutyLineWrite = {
  procedureTypeId: string;
  practitionerId?: string | null;
  homeResourceId?: string | null;
  stable?: boolean;
  note?: string | null;
};

export async function saveDutyRoster(input: {
  yearMonth: string;
  staffKind?: PractitionerStaffKind;
  locale?: string;
  lines: DutyLineWrite[];
  note?: string | null;
  /** When reseating an already-APPROVED month (Saxla), stamp roster_reseat audits. */
  actorUserId?: string | null;
}) {
  const yearMonth = assertYearMonth(input.yearMonth);
  const staffKind = input.staffKind ?? "NURSE";
  const view = await getOrCreateDutyRoster({ yearMonth, staffKind });
  const staffIds = new Set(view.staff.map((s) => s.id));

  for (const line of input.lines) {
    if (line.practitionerId && !staffIds.has(line.practitionerId)) {
      throw new StaffDutyError("Assigned staff must match roster staffKind");
    }
  }

  const byProcedure = new Map<string, DutyLineWrite[]>();
  for (const line of input.lines) {
    const group = byProcedure.get(line.procedureTypeId) ?? [];
    group.push(line);
    byProcedure.set(line.procedureTypeId, group);
  }

  const cabinPoolByType = view.cabinsByProcedureTypeId ?? {};
  const normalizeHome = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  };
  for (const [procedureTypeId, group] of byProcedure) {
    const poolIds = new Set((cabinPoolByType[procedureTypeId] ?? []).map((row) => row.id));
    const homes = new Set<string>();
    for (const line of group) {
      const home = normalizeHome(line.homeResourceId);
      if (!home) continue;
      if (!poolIds.has(home)) {
        throw new StaffDutyError("Home cabin must be a LOCATION for this procedure");
      }
      if (homes.has(home)) {
        throw new StaffDutyError("Two people cannot share the same home cabin on one procedure");
      }
      homes.add(home);
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const [procedureTypeId, group] of byProcedure) {
      const people = [
        ...new Set(
          group
            .map((line) => line.practitionerId)
            .filter((id): id is string => Boolean(id)),
        ),
      ];
      const homeByPerson = new Map<string, string | null>();
      for (const line of group) {
        if (!line.practitionerId) continue;
        homeByPerson.set(line.practitionerId, normalizeHome(line.homeResourceId));
      }
      const stable = group.some((line) => line.stable);
      const note = group.find((line) => line.note)?.note ?? null;
      await tx.staffDutyLine.deleteMany({
        where: { rosterId: view.roster.id, procedureTypeId },
      });
      if (people.length === 0) {
        await tx.staffDutyLine.create({
          data: {
            rosterId: view.roster.id,
            procedureTypeId,
            practitionerId: null,
            homeResourceId: null,
            stable,
            note,
          },
        });
      } else {
        await tx.staffDutyLine.createMany({
          data: people.map((practitionerId) => ({
            rosterId: view.roster.id,
            procedureTypeId,
            practitionerId,
            homeResourceId: homeByPerson.get(practitionerId) ?? null,
            stable,
            note,
          })),
        });
      }
    }
    if (input.note !== undefined) {
      await tx.staffDutyRoster.update({
        where: { id: view.roster.id },
        data: { note: input.note },
      });
    }
  });

  let reassignSummary = emptyRosterReassignSummary();
  if (view.roster.status === "APPROVED") {
    reassignSummary = await reassignFutureStaffToApprovedRoster(yearMonth, staffKind, {
      approvedByUserId: input.actorUserId ?? null,
    });
  }
  const loaded = await loadRosterView(view.roster.id, yearMonth, staffKind, input.locale);
  return { ...loaded, reassignSummary };
}

/** Nurse chart only: move not-yet-started STAFF allocations onto the approved post. */
export async function reassignFutureStaffToApprovedRoster(
  yearMonth: string,
  staffKind: PractitionerStaffKind,
  opts?: { approvedByUserId?: string | null },
): Promise<RosterReassignSummary> {
  const empty = emptyRosterReassignSummary();
  if (staffKind !== "NURSE") return empty;
  const organizationId = requestOrganizationId();
  const roster = await prisma.staffDutyRoster.findUnique({
    where: {
      organizationId_yearMonth_staffKind: { organizationId, yearMonth, staffKind },
    },
    include: {
      lines: {
        select: {
          procedureTypeId: true,
          practitionerId: true,
          homeResourceId: true,
          sortOrder: true,
        },
        orderBy: { sortOrder: "asc" },
      },
      dayOverrides: {
        select: { procedureTypeId: true, dutyDate: true, practitionerId: true },
      },
    },
  });
  if (!roster || roster.status !== "APPROVED") return empty;

  const { fromYmd, toYmd } = yearMonthYmdBounds(yearMonth);
  const monthStart = bakuMidnight(fromYmd);
  const monthEnd = bakuDayBounds(toYmd).end;
  const now = new Date();
  const from = now > monthStart ? now : monthStart;
  if (from >= monthEnd) return empty;

  const movable = await prisma.procedureAllocation.findMany({
    where: {
      organizationId,
      role: "STAFF",
      startsAt: { gte: from, lt: monthEnd },
      procedureOrder: { status: "SCHEDULED", procedureTypeId: { not: null } },
    },
    select: {
      id: true,
      practitionerId: true,
      startsAt: true,
      endsAt: true,
      procedureOrderId: true,
      procedureOrder: {
        select: {
          id: true,
          resourceId: true,
          procedureTypeId: true,
          procedureType: {
            select: {
              requirements: {
                where: { role: "STAFF" },
                select: { staffMode: true },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  const summary: RosterReassignSummary = emptyRosterReassignSummary();

  if (movable.length > 0) {
    const movableIds = movable.map((row) => row.id);
    const orderIds = [...new Set(movable.map((row) => row.procedureOrderId))];
    const [occupations, cabinAllocs, locationAllocs] = await Promise.all([
      prisma.procedureAllocation.findMany({
        where: {
          organizationId,
          role: "STAFF",
          practitionerId: { not: null },
          id: { notIn: movableIds },
          startsAt: { lt: monthEnd },
          endsAt: { gt: from },
          procedureOrder: {
            // PENDING_PAY / CHECKED_IN / IN_PROGRESS stay as HARD blockers (not reseated).
            status: { notIn: ["CANCELLED", "NO_SHOW", "PROPOSED", "UNPAID_MISSED"] },
          },
        },
        select: {
          practitionerId: true,
          startsAt: true,
          endsAt: true,
          procedureOrder: {
            select: {
              status: true,
              procedureType: {
                select: {
                  requirements: {
                    where: { role: "STAFF" },
                    select: { staffMode: true },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      }),
      prisma.procedureAllocation.findMany({
        where: {
          organizationId,
          role: "LOCATION",
          resourceId: { not: null },
          startsAt: { lt: monthEnd },
          endsAt: { gt: from },
          procedureOrder: {
            status: { notIn: ["CANCELLED", "NO_SHOW", "PROPOSED", "UNPAID_MISSED"] },
          },
        },
        select: {
          id: true,
          resourceId: true,
          procedureOrderId: true,
          startsAt: true,
          endsAt: true,
        },
      }),
      prisma.procedureAllocation.findMany({
        where: {
          procedureOrderId: { in: orderIds },
          role: "LOCATION",
        },
        select: { id: true, procedureOrderId: true, resourceId: true },
      }),
    ]);

    const locationByOrder = new Map(
      locationAllocs.map((row) => [row.procedureOrderId, row] as const),
    );

    const practitionerIds = [
      ...new Set(
        [
          ...roster.lines.map((line) => line.practitionerId),
          ...roster.dayOverrides.map((row) => row.practitionerId),
        ].filter((id): id is string => Boolean(id)),
      ),
    ];
    const [absences, dayOffs] = await Promise.all([
      listAbsencesOverlappingMonth(yearMonth, practitionerIds),
      listDayOffsInMonth(yearMonth, practitionerIds),
    ]);
    const dayOffKey = new Set(
      dayOffs.map((row) => `${row.practitionerId}|${bakuYmd(row.date)}`),
    );

    const updates = planRosterStaffReassignment({
      slots: movable.flatMap((row) => {
        const procedureTypeId = row.procedureOrder.procedureTypeId;
        if (!procedureTypeId) return [];
        const loc = locationByOrder.get(row.procedureOrderId);
        return [
          {
            allocationId: row.id,
            procedureTypeId,
            startsAt: row.startsAt,
            endsAt: row.endsAt,
            staffMode:
              row.procedureOrder.procedureType?.requirements[0]?.staffMode ?? "HARD",
            ymd: bakuYmd(row.startsAt),
            orderId: row.procedureOrderId,
            currentResourceId: loc?.resourceId ?? row.procedureOrder.resourceId ?? null,
            currentPractitionerId: row.practitionerId ?? null,
          },
        ];
      }),
      occupations: occupations.flatMap((row) => {
        if (!row.practitionerId) return [];
        return [
          {
            practitionerId: row.practitionerId,
            startsAt: row.startsAt,
            endsAt: row.endsAt,
            staffMode:
              row.procedureOrder.procedureType?.requirements[0]?.staffMode ?? "HARD",
          },
        ];
      }),
      posts: roster.lines.map((line) => ({
        procedureTypeId: line.procedureTypeId,
        practitionerId: line.practitionerId,
        homeResourceId: line.homeResourceId,
        sortOrder: line.sortOrder,
      })),
      overrides: roster.dayOverrides.map((row) => ({
        procedureTypeId: row.procedureTypeId,
        ymd: bakuYmd(row.dutyDate),
        practitionerId: row.practitionerId,
      })),
      absent: (practitionerId, ymd) =>
        dayOffKey.has(`${practitionerId}|${ymd}`) ||
        absences.some(
          (row) =>
            row.practitionerId === practitionerId &&
            ymd >= bakuYmd(row.startsOn) &&
            ymd <= bakuYmd(row.endsOn),
        ),
      cabinOccupations: cabinAllocs.flatMap((row) => {
        if (!row.resourceId) return [];
        return [
          {
            resourceId: row.resourceId,
            startsAt: row.startsAt,
            endsAt: row.endsAt,
            orderId: row.procedureOrderId,
          },
        ];
      }),
    });

    const movableById = new Map(movable.map((row) => [row.id, row]));
    for (const row of updates) {
      const cur = movableById.get(row.allocationId);
      if (!cur) continue;
      if (row.miss) {
        summary.staffMisses += 1;
        if (cur.practitionerId != null) summary.clearedToEmpty += 1;
        if (summary.samples.length < 20 && row.missReason) {
          summary.samples.push({
            allocationId: row.allocationId,
            orderId: cur.procedureOrderId,
            ymd: bakuYmd(cur.startsAt),
            procedureTypeId: cur.procedureOrder.procedureTypeId ?? "",
            reason: row.missReason,
          });
        }
      }
      const staffChanged = (cur.practitionerId ?? null) !== row.practitionerId;
      const cabinChanged =
        Boolean(row.homeResourceId) &&
        (cur.procedureOrder.resourceId ?? null) !== row.homeResourceId;
      if (staffChanged) summary.reassignedStaff += 1;
      if (cabinChanged) summary.reassignedCabin += 1;
    }

    const changed = updates.filter((row) => {
      const cur = movableById.get(row.allocationId);
      if (!cur) return false;
      const staffChanged = (cur.practitionerId ?? null) !== row.practitionerId;
      const cabinChanged =
        Boolean(row.homeResourceId) &&
        (cur.procedureOrder.resourceId ?? null) !== row.homeResourceId;
      return staffChanged || cabinChanged;
    });
    if (changed.length > 0) {
      await prisma.$transaction(async (tx) => {
        for (const row of changed) {
          await tx.procedureAllocation.update({
            where: { id: row.allocationId },
            data: { practitionerId: row.practitionerId },
          });
          if (!row.homeResourceId) continue;
          const cur = movableById.get(row.allocationId);
          if (!cur) continue;
          const loc = locationByOrder.get(cur.procedureOrderId);
          if (loc) {
            await tx.procedureAllocation.update({
              where: { id: loc.id },
              data: { resourceId: row.homeResourceId },
            });
          }
          await tx.procedureOrder.update({
            where: { id: cur.procedureOrderId },
            data: { resourceId: row.homeResourceId },
          });
          await tx.resourceBooking.updateMany({
            where: { procedureOrderId: cur.procedureOrderId },
            data: { resourceId: row.homeResourceId },
          });
        }
      });
    }

    const actorId = opts?.approvedByUserId ?? null;
    const auditRows = updates.filter((row) => {
      const cur = movableById.get(row.allocationId);
      if (!cur) return false;
      if (row.miss) return true;
      const staffChanged = (cur.practitionerId ?? null) !== row.practitionerId;
      const cabinChanged =
        Boolean(row.homeResourceId) &&
        (cur.procedureOrder.resourceId ?? null) !== row.homeResourceId;
      return staffChanged || cabinChanged;
    });
    for (const row of auditRows.slice(0, 200)) {
      const cur = movableById.get(row.allocationId);
      if (!cur) continue;
      await recordClinicAudit(
        { userId: actorId },
        "ProcedureOrder",
        cur.procedureOrderId,
        "roster_reseat",
        {
          yearMonth,
          allocationId: row.allocationId,
          beforeStaffId: cur.practitionerId,
          afterStaffId: row.practitionerId,
          beforeResourceId: cur.procedureOrder.resourceId,
          afterResourceId: row.homeResourceId ?? cur.procedureOrder.resourceId,
          miss: row.miss,
          missReason: row.missReason,
        },
      );
    }
  }

  const openPinned = await assignStaffToOpenAttendanceWithoutAllocation({
    organizationId,
    from,
    monthEnd,
    yearMonth,
    approvedByUserId: opts?.approvedByUserId ?? null,
  });
  summary.reassignedStaff += openPinned.created;
  summary.staffMisses += openPinned.misses;
  for (const sample of openPinned.samples) {
    if (summary.samples.length >= 20) break;
    summary.samples.push(sample);
  }

  return summary;
}

/** OPEN day-buckets with no STAFF get the approved nurse post (cabin stays null). */
async function assignStaffToOpenAttendanceWithoutAllocation(input: {
  organizationId: string;
  from: Date;
  monthEnd: Date;
  yearMonth: string;
  approvedByUserId?: string | null;
}): Promise<{
  created: number;
  misses: number;
  samples: RosterReassignSummary["samples"];
}> {
  const { resolveStaffForOpenAttendancePin } = await import(
    "@/domain/procedure/open-attendance"
  );
  const { replaceProcedureAllocations } = await import(
    "@/domain/procedure/procedure-allocation.service"
  );

  const orphans = await prisma.procedureOrder.findMany({
    where: {
      organizationId: input.organizationId,
      schedulingMode: "OPEN",
      status: { in: ["SCHEDULED", "PENDING_PAY"] },
      procedureTypeId: { not: null },
      scheduledAt: { gte: input.from, lt: input.monthEnd },
      allocations: { none: { role: "STAFF" } },
    },
    select: {
      id: true,
      procedureTypeId: true,
      scheduledAt: true,
      endsAt: true,
      preferredPractitionerId: true,
    },
    orderBy: { scheduledAt: "asc" },
    take: 500,
  });

  let created = 0;
  let misses = 0;
  const samples: RosterReassignSummary["samples"] = [];

  for (const order of orphans) {
    const procedureTypeId = order.procedureTypeId;
    if (!procedureTypeId) continue;
    const startsAt = order.scheduledAt;
    const endsAt =
      order.endsAt && order.endsAt > startsAt
        ? order.endsAt
        : new Date(startsAt.getTime() + 30 * 60_000);
    const staffId = await resolveStaffForOpenAttendancePin({
      procedureTypeId,
      startsAt,
      endsAt,
      preferredPractitionerId: order.preferredPractitionerId,
      excludeOrderId: order.id,
    });
    if (!staffId) {
      misses += 1;
      if (samples.length < 20) {
        samples.push({
          allocationId: "",
          orderId: order.id,
          ymd: bakuYmd(startsAt),
          procedureTypeId,
          reason: "no_post",
        });
      }
      continue;
    }
    await replaceProcedureAllocations(order.id, [
      {
        role: "STAFF",
        practitionerId: staffId,
        startsAt,
        endsAt,
      },
    ]);
    created += 1;
    await recordClinicAudit(
      { userId: input.approvedByUserId ?? null },
      "ProcedureOrder",
      order.id,
      "roster_reseat",
      {
        yearMonth: input.yearMonth,
        openAttendanceStaffCreate: true,
        afterStaffId: staffId,
        beforeStaffId: null,
      },
    );
  }

  return { created, misses, samples };
}

export async function approveDutyRoster(input: {
  yearMonth: string;
  staffKind?: PractitionerStaffKind;
  locale?: string;
  approvedByUserId: string;
}) {
  const yearMonth = assertYearMonth(input.yearMonth);
  const staffKind = input.staffKind ?? "NURSE";
  const view = await getOrCreateDutyRoster({ yearMonth, staffKind });
  await prisma.staffDutyRoster.update({
    where: { id: view.roster.id },
    data: {
      status: "APPROVED",
      approvedAt: new Date(),
      approvedByUserId: input.approvedByUserId,
    },
  });
  const reassignSummary = await reassignFutureStaffToApprovedRoster(yearMonth, staffKind, {
    approvedByUserId: input.approvedByUserId,
  });
  const loaded = await loadRosterView(view.roster.id, yearMonth, staffKind, input.locale);
  return { ...loaded, reassignSummary };
}

export async function copyDutyRosterFromPrevious(input: {
  yearMonth: string;
  staffKind?: PractitionerStaffKind;
  locale?: string;
}) {
  const yearMonth = assertYearMonth(input.yearMonth);
  const staffKind = input.staffKind ?? "NURSE";
  const view = await getOrCreateDutyRoster({ yearMonth, staffKind });
  const prev = await prisma.staffDutyRoster.findUnique({
    where: {
      organizationId_yearMonth_staffKind: {
        organizationId: requestOrganizationId(),
        yearMonth: previousYearMonth(yearMonth),
        staffKind,
      },
    },
    include: { lines: true },
  });
  if (!prev) {
    throw new StaffDutyError("No previous month roster to copy");
  }
  await prisma.$transaction(async (tx) => {
    await tx.staffDutyLine.deleteMany({ where: { rosterId: view.roster.id } });
    await tx.staffDutyLine.createMany({
      data: prev.lines.map((l) => ({
        rosterId: view.roster.id,
        procedureTypeId: l.procedureTypeId,
        practitionerId: l.practitionerId,
        homeResourceId: l.homeResourceId,
        stable: l.stable,
        sortOrder: l.sortOrder,
        note: l.note,
      })),
    });
    await tx.staffDutyRoster.update({
      where: { id: view.roster.id },
      data: { copiedFromYearMonth: prev.yearMonth, status: "DRAFT" },
    });
  });
  return loadRosterView(view.roster.id, yearMonth, staffKind, input.locale);
}

export async function createStaffAbsence(input: {
  practitionerId: string;
  kind: StaffAbsenceKind;
  startsOn: string;
  endsOn: string;
  note?: string | null;
}) {
  if (input.endsOn < input.startsOn) {
    throw new StaffDutyError("endsOn must be on or after startsOn");
  }
  return prisma.staffAbsence.create({
    data: {
      practitionerId: input.practitionerId,
      kind: input.kind,
      startsOn: bakuMidnight(input.startsOn),
      endsOn: bakuMidnight(input.endsOn),
      note: input.note ?? null,
    },
  });
}

export async function deleteStaffAbsence(id: string) {
  await prisma.staffAbsence.delete({ where: { id } });
}

export async function listDayOverridesForRoster(rosterId: string, yearMonth: string) {
  const { fromYmd, toYmd } = yearMonthYmdBounds(yearMonth);
  const from = bakuMidnight(fromYmd);
  const to = bakuMidnight(toYmd);
  const rows = await prisma.staffDutyDayOverride.findMany({
    where: {
      rosterId,
      dutyDate: { gte: from, lte: to },
    },
    include: {
      procedureType: { select: { id: true, code: true, name: true } },
      practitioner: { select: { id: true, code: true, fullName: true } },
    },
    orderBy: [{ dutyDate: "asc" }, { procedureTypeId: "asc" }],
  });
  return rows.map((r) => ({
    id: r.id,
    dutyDate: r.dutyDate.toISOString().slice(0, 10),
    procedureTypeId: r.procedureTypeId,
    procedureCode: r.procedureType.code,
    procedureName: r.procedureType.name,
    practitionerId: r.practitionerId,
    practitionerName: r.practitioner.fullName,
    practitionerCode: r.practitioner.code,
    note: r.note,
    createdByUserId: r.createdByUserId,
  }));
}

export async function listDayOverrides(input: {
  yearMonth: string;
  staffKind?: PractitionerStaffKind;
  locale?: string;
  dutyDate?: string;
}) {
  const yearMonth = assertYearMonth(input.yearMonth);
  const staffKind = input.staffKind ?? "NURSE";
  const view = await getOrCreateDutyRoster({ yearMonth, staffKind, locale: input.locale });
  let overrides = view.dayOverrides;
  if (input.dutyDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dutyDate)) {
      throw new StaffDutyError("dutyDate must be YYYY-MM-DD");
    }
    overrides = overrides.filter((o) => o.dutyDate === input.dutyDate);
  }
  return { rosterId: view.roster.id, yearMonth, staffKind, overrides };
}

export async function upsertDayOverride(input: {
  yearMonth: string;
  staffKind?: PractitionerStaffKind;
  dutyDate: string;
  procedureTypeId: string;
  practitionerId: string;
  note?: string | null;
  createdByUserId?: string | null;
}) {
  const yearMonth = assertYearMonth(input.yearMonth);
  const staffKind = input.staffKind ?? "NURSE";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dutyDate)) {
    throw new StaffDutyError("dutyDate must be YYYY-MM-DD");
  }
  if (yearMonthOfYmd(input.dutyDate) !== yearMonth) {
    throw new StaffDutyError("dutyDate must fall in yearMonth");
  }
  const view = await getOrCreateDutyRoster({ yearMonth, staffKind });
  const staffIds = new Set(view.staff.map((s) => s.id));
  if (!staffIds.has(input.practitionerId)) {
    throw new StaffDutyError("Substitute must match roster staffKind");
  }
  const lineOk = view.lines.some((l) => l.procedureTypeId === input.procedureTypeId);
  if (!lineOk) {
    throw new StaffDutyError("Unknown procedureTypeId for this roster");
  }

  const dutyDate = bakuMidnight(input.dutyDate);
  const row = await prisma.staffDutyDayOverride.upsert({
    where: {
      rosterId_dutyDate_procedureTypeId: {
        rosterId: view.roster.id,
        dutyDate,
        procedureTypeId: input.procedureTypeId,
      },
    },
                create: {
                  organizationId: requestOrganizationId(),
                  rosterId: view.roster.id,
                  dutyDate,
                  procedureTypeId: input.procedureTypeId,
                  practitionerId: input.practitionerId,
                  note: input.note ?? null,
                  createdByUserId: input.createdByUserId ?? null,
                },
    update: {
      practitionerId: input.practitionerId,
      note: input.note ?? null,
      createdByUserId: input.createdByUserId ?? null,
    },
  });
  return {
    id: row.id,
    dutyDate: input.dutyDate,
    procedureTypeId: row.procedureTypeId,
    practitionerId: row.practitionerId,
    note: row.note,
  };
}

export async function deleteDayOverride(id: string) {
  const existing = await prisma.staffDutyDayOverride.findUnique({ where: { id } });
  if (!existing) {
    throw new StaffDutyError("Day override not found", 404);
  }
  await prisma.staffDutyDayOverride.delete({ where: { id } });
}

export async function isPractitionerAbsentOn(practitionerId: string, at: Date): Promise<boolean> {
  const ymd = bakuYmd(at);
  const day = bakuMidnight(ymd);
  const [absences, dayOff] = await Promise.all([
    prisma.staffAbsence.findMany({
      where: {
        practitionerId,
        startsOn: { lte: day },
        endsOn: { gte: day },
      },
      select: { startsOn: true, endsOn: true },
    }),
    prisma.practitionerScheduleException.findFirst({
      where: { practitionerId, kind: "DAY_OFF", date: day },
      select: { id: true },
    }),
  ]);
  if (dayOff) return true;
  return isAbsentOnYmd(absences, ymd);
}

/** Posted nurse + optional day override for an allocation slot. */
export async function resolvePostedStaffForSlot(input: {
  procedureTypeId: string;
  at: Date;
  staffKind?: PractitionerStaffKind;
}): Promise<{
  rosterStatus: "DRAFT" | "APPROVED" | null;
  posted: DutyCandidate | null;
  postedList: DutyCandidate[];
  absentIds: string[];
  postedAbsent: boolean;
  dayOverride: DutyCandidate | null;
}> {
  const staffKind = input.staffKind ?? "NURSE";
  const ymd = bakuYmd(input.at);
  const yearMonth = yearMonthOfYmd(ymd);
  const roster = await prisma.staffDutyRoster.findUnique({
    where: {
      organizationId_yearMonth_staffKind: {
        organizationId: requestOrganizationId(),
        yearMonth,
        staffKind,
      },
    },
    include: {
      lines: {
        where: { procedureTypeId: input.procedureTypeId },
        include: {
          practitioner: { select: { id: true, code: true, fullName: true, active: true } },
        },
      },
      dayOverrides: {
        where: {
          procedureTypeId: input.procedureTypeId,
          dutyDate: bakuMidnight(ymd),
        },
        include: {
          practitioner: { select: { id: true, code: true, fullName: true, active: true } },
        },
        take: 1,
      },
    },
  });
  if (!roster) {
    return {
      rosterStatus: null,
      posted: null,
      postedList: [],
      absentIds: [],
      postedAbsent: false,
      dayOverride: null,
    };
  }
  const postedList: DutyCandidate[] = [];
  const absentIds: string[] = [];
  for (const line of roster.lines) {
    if (!line.practitioner?.active) continue;
    const person = {
      id: line.practitioner.id,
      code: line.practitioner.code,
      fullName: line.practitioner.fullName,
    };
    postedList.push(person);
    if (await isPractitionerAbsentOn(person.id, input.at)) absentIds.push(person.id);
  }
  const posted = postedList[0] ?? null;
  const postedAbsent = postedList.length > 0 && absentIds.length === postedList.length;
  const ov = roster.dayOverrides[0];
  const dayOverride =
    ov?.practitioner && ov.practitioner.active
      ? {
          id: ov.practitioner.id,
          code: ov.practitioner.code,
          fullName: ov.practitioner.fullName,
        }
      : null;
  return {
    rosterStatus: roster.status,
    posted,
    postedList,
    absentIds,
    postedAbsent,
    dayOverride,
  };
}

export function applyDutyFilter(
  skilled: DutyCandidate[],
  duty: Awaited<ReturnType<typeof resolvePostedStaffForSlot>>,
): DutyCandidate[] {
  return resolveDutyCandidates({
    rosterStatus: duty.rosterStatus,
    postedPractitionerId: duty.posted?.id ?? null,
    posted: duty.posted,
    postedStaff: duty.postedList,
    absentIds: duty.absentIds,
    postedAbsent: duty.postedAbsent,
    skilled,
    dayOverridePractitionerId: duty.dayOverride?.id ?? null,
    dayOverride: duty.dayOverride,
  });
}
