import type { PractitionerStaffKind } from "@prisma/client";

export class StaffDutyError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "StaffDutyError";
    this.status = status;
  }
}

const YEAR_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isYearMonth(value: string): boolean {
  return YEAR_MONTH_RE.test(value);
}

export function yearMonthOfYmd(ymd: string): string {
  return ymd.slice(0, 7);
}

export function previousYearMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 2, 1));
  return `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Inclusive Asia/Baku month as YYYY-MM-DD bounds. */
export function yearMonthYmdBounds(yearMonth: string): { fromYmd: string; toYmd: string } {
  const [y, m] = yearMonth.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    fromYmd: `${yearMonth}-01`,
    toYmd: `${yearMonth}-${String(last).padStart(2, "0")}`,
  };
}

export function inferStaffKind(input: {
  specialty?: string | null;
  code?: string | null;
  role?: string | null;
}): PractitionerStaffKind {
  const role = (input.role ?? "").toUpperCase();
  if (role === "NURSE") return "NURSE";
  // FLOOR is an attendance controller; for storage it uses the existing NURSE staffKind
  // so it doesn't appear in doctor matrix / scheduling where staffKind=DOCTOR is required.
  if (role === "FLOOR") return "NURSE";
  if (role === "LAB_TECH" || role === "LAB") return "LAB";
  if (role === "DOCTOR") return "DOCTOR";
  if (role === "BATH" || role === "BATH_ATTENDANT") return "BATH";
  if (role === "MASSAGE" || role === "MASSEUR") return "MASSAGE";

  const blob = `${input.specialty ?? ""} ${input.code ?? ""}`.toLowerCase();
  if (
    blob.includes("nurse") ||
    blob.includes("медсестр") ||
    blob.includes("bacı") ||
    blob.includes("baci") ||
    blob.startsWith("nr-") ||
    blob.includes("nurse-")
  ) {
    return "NURSE";
  }
  if (blob.includes("lab") || blob.includes("лаборант") || blob.startsWith("lab")) {
    return "LAB";
  }
  if (blob.includes("банщик") || blob.includes("bansh") || blob.includes("vanna")) return "BATH";
  if (blob.includes("массаж") || blob.includes("masaj") || blob.includes("massage")) return "MASSAGE";
  return "DOCTOR";
}

/** People who can be posted on the procedure duty chart. Lab stays on its own roster. */
export function rosterStaffKinds(staffKind: PractitionerStaffKind): PractitionerStaffKind[] {
  if (staffKind === "LAB") return ["LAB"];
  return ["DOCTOR", "NURSE", "BATH", "MASSAGE"];
}

export function staffKindFromSatelliteRole(role: string | undefined | null): PractitionerStaffKind {
  return inferStaffKind({ role: role ?? undefined });
}

export type AbsenceWindow = { startsOn: Date; endsOn: Date };

/** Date-only compare using UTC calendar day of stored timestamps. */
export function ymdFromDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isAbsentOnYmd(windows: AbsenceWindow[], ymd: string): boolean {
  return windows.some((w) => {
    const from = ymdFromDateOnly(w.startsOn);
    const to = ymdFromDateOnly(w.endsOn);
    return ymd >= from && ymd <= to;
  });
}

export type DutyCandidate = {
  id: string;
  fullName: string;
  code: string;
  /** Duty-line home LOCATION when the monthly post (or override) carries one. */
  homeResourceId?: string | null;
};

/**
 * Duty resolution for STAFF slots (CLI-38b):
 * 1. Explicit day override → that practitioner
 * 2. APPROVED + posted present → posted only
 * 3. APPROVED + (absent | unassigned) + no override → empty (no silent pool)
 * 4. Draft / missing roster → skilled pool unchanged
 */
export function resolveDutyCandidates(input: {
  rosterStatus: "DRAFT" | "APPROVED" | null;
  postedPractitionerId: string | null;
  posted?: DutyCandidate | null;
  /** Several people posted on one procedure. Absent ids are dropped. */
  postedStaff?: DutyCandidate[];
  /** Ids inside postedStaff who are absent that day. */
  absentIds?: string[];
  postedAbsent: boolean;
  skilled: DutyCandidate[];
  /** Head-doctor day substitute; wins over the posted list when set. */
  dayOverridePractitionerId?: string | null;
  dayOverride?: DutyCandidate | null;
}): DutyCandidate[] {
  const overrideId = input.dayOverridePractitionerId ?? null;
  if (overrideId) {
    const override =
      input.dayOverride ??
      input.skilled.find((p) => p.id === overrideId) ??
      input.postedStaff?.find((p) => p.id === overrideId) ??
      null;
    if (override) return [override];
    return [{ id: overrideId, fullName: "", code: "" }];
  }

  if (input.rosterStatus !== "APPROVED") {
    return input.skilled;
  }

  const postedStaff =
    input.postedStaff ??
    (input.posted
      ? [input.posted]
      : input.postedPractitionerId
        ? [{ id: input.postedPractitionerId, fullName: "", code: "" }]
        : []);
  if (postedStaff.length === 0 || (input.postedAbsent && !input.postedStaff)) {
    return [];
  }
  const absent = new Set(input.absentIds ?? []);
  if (input.postedAbsent && input.postedPractitionerId && !input.postedStaff) {
    absent.add(input.postedPractitionerId);
  }
  return postedStaff.filter((person) => !absent.has(person.id));
}

/**
 * Bath seating: an approved roster line with nobody on it does not discard people
 * who have the skill. A posted person still wins. Absent posted people stay empty.
 */
export function staffWhenUnposted(input: {
  dutyFiltered: DutyCandidate[];
  postedCount: number;
  skilled: DutyCandidate[];
}): DutyCandidate[] {
  if (input.dutyFiltered.length > 0) return input.dutyFiltered;
  if (input.postedCount === 0) return input.skilled;
  return [];
}

export type RosterReassignSlot = {
  allocationId: string;
  procedureTypeId: string;
  startsAt: Date;
  endsAt: Date;
  /** HARD: one nurse cannot cover two overlapping slots. */
  staffMode: "HARD" | "SOFT";
  /** Asia/Baku civil day of the slot. */
  ymd: string;
  /** Current LOCATION / order resource — released in-pass when moving home. */
  currentResourceId?: string | null;
  /** Current STAFF on this slot — pass-1 home keep must not steal another person's seat. */
  currentPractitionerId?: string | null;
  /** Stable id for cabin occupancy (defaults to allocationId). */
  orderId?: string | null;
};

export type RosterReassignOccupation = {
  practitionerId: string;
  startsAt: Date;
  endsAt: Date;
  staffMode: "HARD" | "SOFT";
};

export type RosterCabinOccupation = {
  resourceId: string;
  startsAt: Date;
  endsAt: Date;
  orderId: string;
};

export type RosterPost = {
  procedureTypeId: string;
  practitionerId: string | null;
  homeResourceId?: string | null;
  /** Lower first when walking candidates. */
  sortOrder?: number;
};

export type RosterOverridePost = {
  procedureTypeId: string;
  ymd: string;
  practitionerId: string;
  homeResourceId?: string | null;
};

export type RosterReassignMissReason =
  | "no_post"
  | "all_busy"
  | "absent"
  | "cabin_busy";

export type RosterReassignPlanRow = {
  allocationId: string;
  practitionerId: string | null;
  homeResourceId: string | null;
  miss: boolean;
  missReason: RosterReassignMissReason | null;
};

export type RosterReassignSummary = {
  reassignedStaff: number;
  reassignedCabin: number;
  staffMisses: number;
  clearedToEmpty: number;
  samples: Array<{
    allocationId: string;
    orderId: string | null;
    ymd: string;
    procedureTypeId: string;
    reason: RosterReassignMissReason;
  }>;
};

function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date,
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

/**
 * On roster approve: future not-started staff slots take a free person from
 * the monthly posts for that procedure (or that day's override). Time stays.
 * When the chosen post has a home cabin, the result includes that cabin so
 * Approve can move LOCATION too (if free). A claimed home cabin is exclusive
 * to its posted owner — never keep or seat another person there. HARD skips a
 * person who already overlaps; a busy home cabin skips that person the same way
 * (try the next posted pair — never the same person on a foreign cabin).
 * SOFT allows overlap but picks least concurrent load, then least same-ymd load
 * (ADR clinic-multi-resource-scheduling) — never "first posted wins".
 * Cabin and staff busy sets update in-pass so later slots see planned moves.
 * Miss → STAFF null, home not moved (orphan cabin is an explicit miss).
 */
export function planRosterStaffReassignment(input: {
  slots: RosterReassignSlot[];
  occupations: RosterReassignOccupation[];
  posts: RosterPost[];
  overrides: RosterOverridePost[];
  absent: (practitionerId: string, ymd: string) => boolean;
  /** Seed LOCATION occupancy (mutable copy used in-pass). */
  cabinOccupations?: RosterCabinOccupation[];
  /**
   * Legacy seed: true when home is busy excluding this staff allocation.
   * Prefer cabinOccupations; when both set, occupations win and this is ignored.
   */
  cabinBusy?: (
    resourceId: string,
    startsAt: Date,
    endsAt: Date,
    staffAllocationId: string,
  ) => boolean;
}): RosterReassignPlanRow[] {
  const postByType = new Map<string, RosterPost[]>();
  for (const post of input.posts) {
    if (!post.practitionerId) continue;
    const list = postByType.get(post.procedureTypeId) ?? [];
    if (!list.some((row) => row.practitionerId === post.practitionerId)) list.push(post);
    postByType.set(post.procedureTypeId, list);
  }
  for (const [typeId, list] of postByType) {
    list.sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        String(a.practitionerId).localeCompare(String(b.practitionerId)),
    );
    postByType.set(typeId, list);
  }
  const overrideByKey = new Map(
    input.overrides.map((row) => [`${row.procedureTypeId}|${row.ymd}`, row]),
  );
  const homeByPersonType = new Map<string, string | null>();
  /** LOCATION → owner practitioner (duty home exclusivity). */
  const homeOwnerByCabin = new Map<string, string>();
  for (const post of input.posts) {
    if (!post.practitionerId) continue;
    homeByPersonType.set(
      `${post.procedureTypeId}|${post.practitionerId}`,
      post.homeResourceId ?? null,
    );
    if (post.homeResourceId) {
      homeOwnerByCabin.set(post.homeResourceId, post.practitionerId);
    }
  }
  for (const ov of input.overrides) {
    if (ov.homeResourceId) homeOwnerByCabin.set(ov.homeResourceId, ov.practitionerId);
  }
  const busy = input.occupations.map((row) => ({
    practitionerId: row.practitionerId,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
  }));
  /**
   * Pass load per procedure type (not per ymd): sparse SKUs like 4-chamber
   * otherwise always hit sortOrder=0 on days with only 1–2 sessions.
   */
  const typeLoad = new Map<string, number>();
  const cabinOcc: RosterCabinOccupation[] = (input.cabinOccupations ?? []).map((row) => ({
    ...row,
  }));
  const useCabinOcc = Boolean(input.cabinOccupations);
  const orderIdOf = (slot: RosterReassignSlot) =>
    slot.orderId ?? slot.allocationId;

  const overlapCount = (
    practitionerId: string,
    startsAt: Date,
    endsAt: Date,
  ): number => {
    let n = 0;
    for (const row of busy) {
      if (row.practitionerId !== practitionerId) continue;
      if (intervalsOverlap(row.startsAt, row.endsAt, startsAt, endsAt)) n += 1;
    }
    return n;
  };

  const typeCount = (practitionerId: string, procedureTypeId: string): number =>
    typeLoad.get(`${practitionerId}|${procedureTypeId}`) ?? 0;

  const offHomeScore = (slot: RosterReassignSlot): number => {
    const staffId = slot.currentPractitionerId ?? null;
    if (!staffId) return 1;
    const home = homeByPersonType.get(`${slot.procedureTypeId}|${staffId}`) ?? null;
    if (home && slot.currentResourceId && home !== slot.currentResourceId) return 0;
    const owner = slot.currentResourceId
      ? homeOwnerByCabin.get(slot.currentResourceId)
      : undefined;
    if (owner && owner !== staffId) return 0;
    return 1;
  };

  const slots = [...input.slots].sort(
    (a, b) =>
      offHomeScore(a) - offHomeScore(b) ||
      a.startsAt.getTime() - b.startsAt.getTime() ||
      a.allocationId.localeCompare(b.allocationId),
  );

  const resolveCandidates = (slot: RosterReassignSlot): RosterPost[] => {
    const override = overrideByKey.get(`${slot.procedureTypeId}|${slot.ymd}`);
    if (override) {
      return [
        {
          procedureTypeId: slot.procedureTypeId,
          practitionerId: override.practitionerId,
          homeResourceId:
            override.homeResourceId ??
            homeByPersonType.get(
              `${slot.procedureTypeId}|${override.practitionerId}`,
            ) ??
            null,
          sortOrder: 0,
        },
      ];
    }
    const list = [...(postByType.get(slot.procedureTypeId) ?? [])];
    // Keep current staff when still posted; then home-cabin affinity; then sortOrder.
    list.sort((a, b) => {
      const aCur =
        slot.currentPractitionerId && a.practitionerId === slot.currentPractitionerId
          ? 0
          : 1;
      const bCur =
        slot.currentPractitionerId && b.practitionerId === slot.currentPractitionerId
          ? 0
          : 1;
      const aHome =
        slot.currentResourceId && a.homeResourceId === slot.currentResourceId ? 0 : 1;
      const bHome =
        slot.currentResourceId && b.homeResourceId === slot.currentResourceId ? 0 : 1;
      return (
        aCur - bCur ||
        aHome - bHome ||
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        String(a.practitionerId).localeCompare(String(b.practitionerId))
      );
    });
    return list;
  };

  const cabinIsBusyFor = (slot: RosterReassignSlot, resourceId: string): boolean => {
    const orderId = orderIdOf(slot);
    if (useCabinOcc) {
      return cabinOcc.some(
        (row) =>
          row.resourceId === resourceId &&
          row.orderId !== orderId &&
          intervalsOverlap(row.startsAt, row.endsAt, slot.startsAt, slot.endsAt),
      );
    }
    return Boolean(
      input.cabinBusy?.(resourceId, slot.startsAt, slot.endsAt, slot.allocationId),
    );
  };

  const trySeat = (
    slot: RosterReassignSlot,
    candidates: RosterPost[],
    homeOnly: boolean,
  ): RosterReassignPlanRow => {
    let target: string | null = null;
    let homeResourceId: string | null = null;
    let missReason: RosterReassignMissReason | null = null;
    let sawAbsent = false;
    let sawStaffBusy = false;
    let sawCabinBusy = false;

    type SoftEligible = {
      personId: string;
      home: string | null;
      overlap: number;
      day: number;
      sortOrder: number;
    };
    const softEligible: SoftEligible[] = [];

    if (candidates.length === 0) {
      missReason = "no_post";
    } else {
      for (const candidate of candidates) {
        const personId = candidate.practitionerId;
        if (!personId) continue;
        const home = candidate.homeResourceId ?? null;
        if (homeOnly) {
          if (!slot.currentResourceId || home !== slot.currentResourceId) continue;
          // Keep pair only — do not steal a seat already held by another person.
          if (
            slot.currentPractitionerId &&
            slot.currentPractitionerId !== personId
          ) {
            continue;
          }
        }
        if (input.absent(personId, slot.ymd)) {
          sawAbsent = true;
          continue;
        }
        if (
          slot.staffMode === "HARD" &&
          overlapCount(personId, slot.startsAt, slot.endsAt) > 0
        ) {
          sawStaffBusy = true;
          continue;
        }
        if (home && cabinIsBusyFor(slot, home)) {
          sawCabinBusy = true;
          continue;
        }
        // No home → never stay on another post's exclusive cabin.
        if (!home && slot.currentResourceId) {
          const owner = homeOwnerByCabin.get(slot.currentResourceId);
          if (owner && owner !== personId) {
            sawCabinBusy = true;
            continue;
          }
        }
        if (slot.staffMode === "SOFT") {
          softEligible.push({
            personId,
            home,
            overlap: overlapCount(personId, slot.startsAt, slot.endsAt),
            day: typeCount(personId, slot.procedureTypeId),
            sortOrder: candidate.sortOrder ?? 0,
          });
          continue;
        }
        target = personId;
        homeResourceId = home;
        break;
      }
      if (slot.staffMode === "SOFT" && softEligible.length > 0) {
        // Type-load first so shared pools (4-chamber) stay even across people
        // who are also busy on other SOFT SKUs; overlap is secondary.
        softEligible.sort(
          (a, b) =>
            a.day - b.day ||
            a.overlap - b.overlap ||
            a.sortOrder - b.sortOrder ||
            a.personId.localeCompare(b.personId),
        );
        const best = softEligible[0]!;
        // Equal load → keep current assignee (anti-thrash on Approve).
        const current = softEligible.find(
          (row) => row.personId === slot.currentPractitionerId,
        );
        const keepCurrent =
          current &&
          current.day === best.day &&
          current.overlap === best.overlap;
        const chosen = keepCurrent ? current : best;
        target = chosen.personId;
        homeResourceId = chosen.home;
      } else if (!target) {
        if (sawCabinBusy && !sawStaffBusy && !sawAbsent) missReason = "cabin_busy";
        else if (sawAbsent && !sawStaffBusy && !sawCabinBusy) missReason = "absent";
        else if (candidates.length === 0) missReason = "no_post";
        else missReason = "all_busy";
      }
    }

    const miss = target == null;
    return {
      allocationId: slot.allocationId,
      practitionerId: target,
      homeResourceId: miss ? null : homeResourceId,
      miss,
      missReason: miss ? missReason : null,
    };
  };

  const commitSeat = (slot: RosterReassignSlot, row: RosterReassignPlanRow) => {
    if (!row.practitionerId) return;
    const orderId = orderIdOf(slot);
    busy.push({
      practitionerId: row.practitionerId,
      startsAt: slot.startsAt,
      endsAt: slot.endsAt,
    });
    const typeKey = `${row.practitionerId}|${slot.procedureTypeId}`;
    typeLoad.set(typeKey, (typeLoad.get(typeKey) ?? 0) + 1);
    if (!useCabinOcc) return;
    for (let i = cabinOcc.length - 1; i >= 0; i--) {
      if (cabinOcc[i]?.orderId === orderId) cabinOcc.splice(i, 1);
    }
    if (row.homeResourceId) {
      cabinOcc.push({
        resourceId: row.homeResourceId,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        orderId,
      });
    } else if (slot.currentResourceId) {
      cabinOcc.push({
        resourceId: slot.currentResourceId,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        orderId,
      });
    }
  };

  // Pass 1: keep home pairs (cabin already on posted home) before cross-cabin moves.
  const byAlloc = new Map<string, RosterReassignPlanRow>();
  for (const slot of slots) {
    const candidates = resolveCandidates(slot);
    const hasHomePair = candidates.some(
      (c) =>
        c.practitionerId &&
        c.homeResourceId &&
        slot.currentResourceId &&
        c.homeResourceId === slot.currentResourceId,
    );
    if (!hasHomePair) continue;
    const row = trySeat(slot, candidates, true);
    if (!row.miss) {
      byAlloc.set(slot.allocationId, row);
      commitSeat(slot, row);
    }
  }

  // Pass 2: remaining slots — full candidate walk (may move cabin).
  for (const slot of slots) {
    if (byAlloc.has(slot.allocationId)) continue;
    const row = trySeat(slot, resolveCandidates(slot), false);
    byAlloc.set(slot.allocationId, row);
    commitSeat(slot, row);
  }

  return slots.map(
    (slot) =>
      byAlloc.get(slot.allocationId) ?? {
        allocationId: slot.allocationId,
        practitionerId: null,
        homeResourceId: null,
        miss: true,
        missReason: "no_post" as const,
      },
  );
}

export function emptyRosterReassignSummary(): RosterReassignSummary {
  return {
    reassignedStaff: 0,
    reassignedCabin: 0,
    staffMisses: 0,
    clearedToEmpty: 0,
    samples: [],
  };
}
