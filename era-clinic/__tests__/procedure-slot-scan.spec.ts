import { bakuDateKey, bakuHourMinute, parseBakuDateTime } from "@/lib/baku-day";
import {
  evaluateCandidateSlot,
  isDayInvariantPinMiss,
  pinSearchFrom,
  placementBlockReason,
  restGap,
  nextCabinGridTime,
  orderScarceSeriesFirst,
  scanProcedureSlots,
  unpinnedAttemptCap,
  bakuYmdSpanDays,
  type ScanOrder,
} from "@/lib/procedure-slot-scan";
import type { TenantWorkHours } from "@/domain/settings/scheduling-settings";

const hours: TenantWorkHours = {
  dayStartHour: 8,
  dayEndHour: 17,
  lunchStartHour: 13,
  lunchEndHour: 14,
  closedWeekdays: [0],
  saturdayEndHour: 13,
  shortenedDayStartHour: 9,
  shortenedDayEndHour: 13,
  peakModeEnabled: false,
  peakDayEndHour: 17,
};

function order(): ScanOrder {
  return {
    id: "order-1",
    organizationId: "org",
    procedureCode: "SVC-PARA",
    procedureName: "Parafin",
    bodyPart: null,
    inPackage: true,
    durationMin: 30,
    dayEndHour: 17,
    patientRestMinutes: 15,
    resourceGapMinutes: 5,
    afterLunchAllowed: true,
    beforeLunchAllowed: true,
    typeHours: hours,
    physicalRole: "LOCATION",
    resources: [{ id: "cabin-1", capacity: 1, role: "LOCATION" }],
    staffMode: "HARD",
    procedureTypeId: "type-1",
  };
}

describe("pinSearchFrom", () => {
  it("uses the Saxla clock on the start pin day", () => {
    const now = parseBakuDateTime("2026-10-19", "11:00");
    const from = pinSearchFrom(now, "2026-10-19", 9);
    expect(from.getTime()).toBe(now.getTime());
  });

  it("opens later pin days at the type hour", () => {
    const from = pinSearchFrom(parseBakuDateTime("2026-10-19", "11:00"), "2026-10-20", 9);
    expect(bakuDateKey(from)).toBe("2026-10-20");
    expect(bakuHourMinute(from).hour).toBe(9);
  });
});

describe("scanProcedureSlots", () => {
  const now = parseBakuDateTime("2026-10-16", "09:00");

  it("seats the first free slot without scanning the database", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(result.planned[0]?.staffId).toBe("nurse-1");
    expect(result.planned[0]?.resourceId).toBe("cabin-1");
  });

  it("reports no staff when nobody is on duty", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map(),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("no_staff");
    expect(result.failures[0]?.procedureName).toBe("Parafin");
  });

  it("reports no open day when the stay has already ended", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-16",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map(),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures[0]?.reason).toBe("no_slot");
  });

  it("starts on the next 5-minute mark, not the raw minute", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now: parseBakuDateTime("2026-10-16", "09:36"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned[0]?.slotStart.getTime()).toBe(
      parseBakuDateTime("2026-10-16", "09:40").getTime(),
    );
  });

  it("refuses a same-minute start even when rest after is zero", () => {
    const second = { ...order(), id: "order-2", procedureCode: "SVC-BATH", procedureName: "Naftalan" };
    const result = scanProcedureSlots({
      orders: [second],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-PARA",
          start: parseBakuDateTime("2026-10-16", "09:00"),
          end: parseBakuDateTime("2026-10-16", "09:20"),
          patientRestMinutes: 0,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned[0]?.slotStart.getTime()).toBe(
      parseBakuDateTime("2026-10-16", "09:20").getTime(),
    );
  });

  it("keeps a pinned order on that day behind an existing guest slot", () => {
    const bath = {
      ...order(),
      id: "bath-1",
      procedureCode: "SVC-NAFTALAN",
      procedureName: "Naftalan",
      pinYmd: "2026-10-16",
      patientRestMinutes: 40,
    };
    const result = scanProcedureSlots({
      orders: [bath],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-PARA",
          start: parseBakuDateTime("2026-10-16", "09:00"),
          end: parseBakuDateTime("2026-10-16", "09:20"),
          patientRestMinutes: 15,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned[0]?.slotStart.getTime()).toBe(
      parseBakuDateTime("2026-10-16", "09:35").getTime(),
    );
  });

  it("skips a closed Sunday and seats the next open day", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now: parseBakuDateTime("2026-10-18", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-21",
      closedYmds: new Set(["2026-10-18"]),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-10-18", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
        ["type-1|2026-10-19", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned[0]?.slotStart.getTime()).toBe(
      parseBakuDateTime("2026-10-19", "08:00").getTime(),
    );
  });
});

describe("evaluateCandidateSlot", () => {
  const slot = {
    order: order(),
    slotStart: parseBakuDateTime("2026-10-16", "10:00"),
    slotEnd: parseBakuDateTime("2026-10-16", "10:30"),
    packageCap: 3,
    closedYmds: new Set<string>(),
    staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
    rules: [],
    rotationRules: [],
    compatibilityRules: [],
    patientSlots: [],
    rotationContext: [],
    allocations: [],
  };

  it("accepts a free open-day minute", () => {
    const verdict = evaluateCandidateSlot(slot);
    expect(verdict.ok).toBe(true);
    if (verdict.ok) expect(verdict.staff.id).toBe("nurse-1");
  });

  it("refuses a closed day without snapping", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      slotStart: parseBakuDateTime("2026-10-18", "10:00"),
      slotEnd: parseBakuDateTime("2026-10-18", "10:30"),
      closedYmds: new Set(["2026-10-18"]),
      staffByTypeAndYmd: new Map([["type-1|2026-10-18", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("closed");
  });

  it("refuses a fourth distinct package SKU", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      patientSlots: [
        { code: "A", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "B", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "C", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
      ],
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("day_full");
  });

  it("does not apply the package cap to a paid extra", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: { ...order(), inPackage: false },
      patientSlots: [
        { code: "A", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "B", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "C", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
      ],
    });
    expect(verdict.ok).toBe(true);
  });

  it("seats only the duty home cabin for a posted person", () => {
    const dual = {
      ...order(),
      resources: [
        { id: "cabin-1", capacity: 1, role: "LOCATION" as const },
        { id: "cabin-2", capacity: 1, role: "LOCATION" as const },
      ],
    };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: dual,
      staffByTypeAndYmd: new Map([
        [
          "type-1|2026-10-16",
          [{ id: "nurse-1", fullName: "A", code: "N1", homeResourceId: "cabin-2" }],
        ],
      ]),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: slot.slotStart,
          endsAt: slot.slotEnd,
          procedureOrderId: "other",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.staff.id).toBe("nurse-1");
      expect(verdict.resource.id).toBe("cabin-2");
    }
  });

  it("skips a person whose home cabin is busy and takes the next free pair", () => {
    const dual = {
      ...order(),
      resources: [
        { id: "cabin-1", capacity: 1, role: "LOCATION" as const },
        { id: "cabin-2", capacity: 1, role: "LOCATION" as const },
      ],
    };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: dual,
      staffByTypeAndYmd: new Map([
        [
          "type-1|2026-10-16",
          [
            { id: "nurse-1", fullName: "A", code: "N1", homeResourceId: "cabin-1" },
            { id: "nurse-2", fullName: "B", code: "N2", homeResourceId: "cabin-2" },
          ],
        ],
      ]),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: slot.slotStart,
          endsAt: slot.slotEnd,
          procedureOrderId: "other",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.staff.id).toBe("nurse-2");
      expect(verdict.resource.id).toBe("cabin-2");
    }
  });

  it("preferred staff with a home never seats on a foreign cabin", () => {
    const dual = {
      ...order(),
      preferredStaffId: "nurse-1",
      resources: [
        { id: "cabin-1", capacity: 1, role: "LOCATION" as const },
        { id: "cabin-2", capacity: 1, role: "LOCATION" as const },
      ],
    };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: dual,
      staffByTypeAndYmd: new Map([
        [
          "type-1|2026-10-16",
          [
            { id: "nurse-1", fullName: "A", code: "N1", homeResourceId: "cabin-1" },
            { id: "nurse-2", fullName: "B", code: "N2", homeResourceId: "cabin-2" },
          ],
        ],
      ]),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: slot.slotStart,
          endsAt: slot.slotEnd,
          procedureOrderId: "other",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("cabin_busy");
  });

  it("does not seat a person without home onto another post's exclusive cabin", () => {
    const dual = {
      ...order(),
      resources: [
        { id: "cabin-1", capacity: 1, role: "LOCATION" as const },
        { id: "cabin-2", capacity: 1, role: "LOCATION" as const },
      ],
    };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: dual,
      staffByTypeAndYmd: new Map([
        [
          "type-1|2026-10-16",
          [
            { id: "nurse-1", fullName: "A", code: "N1", homeResourceId: "cabin-1" },
            { id: "float", fullName: "F", code: "F1" },
          ],
        ],
      ]),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: slot.slotStart,
          endsAt: slot.slotEnd,
          procedureOrderId: "other",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.staff.id).toBe("float");
      expect(verdict.resource.id).toBe("cabin-2");
    }
  });

  it("reports day_full, not no_staff, when the package day is already full", () => {
    const bath = {
      ...order(),
      id: "bath-cap",
      procedureCode: "SVC-NAFTALAN",
      procedureName: "Naftalan",
      pinYmd: "2026-10-16",
    };
    const dayStart = parseBakuDateTime("2026-10-16", "09:00");
    const dayEnd = parseBakuDateTime("2026-10-16", "09:20");
    const result = scanProcedureSlots({
      orders: [bath],
      now: dayStart,
      slotMinutes: 5,
      packageCap: 3,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        { code: "A", start: dayStart, end: dayEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "B", start: dayStart, end: dayEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "C", start: dayStart, end: dayEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("day_full");
    expect(result.failures[0]?.ymd).toBe("2026-10-16");
    expect(result.failures[0]?.counts?.day_full).toBe(1);
    expect(result.failures[0]?.attempts).toBe(1);
  });

  it("pin same_day fails in one attempt without walking the grid", () => {
    const bath = {
      ...order(),
      id: "bath-same",
      procedureCode: "SVC-NAFTALAN",
      procedureName: "Naftalan",
      pinYmd: "2026-10-16",
    };
    const dayStart = parseBakuDateTime("2026-10-16", "09:00");
    const dayEnd = parseBakuDateTime("2026-10-16", "09:20");
    const result = scanProcedureSlots({
      orders: [bath],
      now: dayStart,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-NAFTALAN",
          start: dayStart,
          end: dayEnd,
          patientRestMinutes: 0,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("same_day");
    expect(result.failures[0]?.counts?.same_day).toBe(1);
    expect(result.failures[0]?.attempts).toBe(1);
  });

  it("pin cabin_busy jumps then misses without a full 5-minute walk", () => {
    const bath = {
      ...order(),
      id: "bath-cabin",
      procedureCode: "SVC-NAFTALAN",
      procedureName: "Naftalan",
      pinYmd: "2026-10-16",
      durationMin: 20,
    };
    const dayStart = parseBakuDateTime("2026-10-16", "09:00");
    const result = scanProcedureSlots({
      orders: [bath],
      now: dayStart,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-10-16", "08:00"),
          endsAt: parseBakuDateTime("2026-10-16", "18:00"),
          procedureOrderId: "other-all-day",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("cabin_busy");
    expect(result.failures[0]?.ymd).toBe("2026-10-16");
    expect(result.failures[0]?.attempts ?? 99).toBeLessThan(20);
  });

  it("pin rest/rule still steps; day-invariant abort does not fire", () => {
    const bath = {
      ...order(),
      id: "bath-rest",
      procedureCode: "SVC-OTHER",
      procedureName: "Other",
      pinYmd: "2026-10-16",
      patientRestMinutes: 30,
      durationMin: 20,
    };
    const result = scanProcedureSlots({
      orders: [bath],
      now: parseBakuDateTime("2026-10-16", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-PARA",
          start: parseBakuDateTime("2026-10-16", "09:00"),
          end: parseBakuDateTime("2026-10-16", "09:20"),
          patientRestMinutes: 40,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(result.planned[0]!.slotStart.getTime()).toBeGreaterThanOrEqual(
      parseBakuDateTime("2026-10-16", "10:00").getTime(),
    );
  });

  it("reports no staff when the duty line is empty", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      staffByTypeAndYmd: new Map(),
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("no_staff");
  });
});

describe("placementBlockReason", () => {
  const empty = { day_full: 0, same_day: 0, no_staff: 0, closed: 0, staff_busy: 0, cabin_busy: 0, rule: 0 };

  it("prefers day_full when the package cap rejected every slot", () => {
    expect(placementBlockReason(true, false, { ...empty, day_full: 12 })).toBe("day_full");
  });

  it("still reports no_staff when the duty pool was empty", () => {
    expect(placementBlockReason(true, false, empty)).toBe("no_staff");
  });
});

describe("isDayInvariantPinMiss", () => {
  it("flags same_day, day_full, and closed only", () => {
    expect(isDayInvariantPinMiss("same_day")).toBe(true);
    expect(isDayInvariantPinMiss("day_full")).toBe(true);
    expect(isDayInvariantPinMiss("closed")).toBe(true);
    expect(isDayInvariantPinMiss("rule")).toBe(false);
    expect(isDayInvariantPinMiss("cabin_busy")).toBe(false);
    expect(isDayInvariantPinMiss("staff_busy")).toBe(false);
  });
});

describe("unpinnedAttemptCap", () => {
  it("stays at or below 4000 and grows with horizon", () => {
    expect(bakuYmdSpanDays("2026-10-16", "2026-10-16")).toBe(0);
    expect(bakuYmdSpanDays("2026-10-16", "2026-10-18")).toBe(2);
    const short = unpinnedAttemptCap(8, 5, "2026-10-16", "2026-10-18");
    const long = unpinnedAttemptCap(8, 5, "2026-10-16", "2026-11-16");
    expect(short).toBeGreaterThanOrEqual(64);
    expect(short).toBeLessThanOrEqual(4000);
    expect(long).toBeGreaterThan(short);
    expect(long).toBeLessThanOrEqual(4000);
  });

  it("keeps an always-busy unpinned hunt under the old 4000 ceiling", () => {
    const probe = order();
    probe.id = "busy-1";
    probe.staffMode = "HARD";
    const cap = unpinnedAttemptCap(8, 5, "2026-10-16", "2026-10-18");
    const result = scanProcedureSlots({
      orders: [probe],
      now: parseBakuDateTime("2026-10-16", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
        ["type-1|2026-10-17", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
        ["type-1|2026-10-18", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [
        {
          role: "STAFF",
          resourceId: null,
          practitionerId: "nurse-1",
          startsAt: parseBakuDateTime("2026-10-16", "00:00"),
          endsAt: parseBakuDateTime("2026-10-19", "00:00"),
          procedureOrderId: "nurse-block",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("staff_busy");
    expect(result.failures[0]?.attempts ?? 0).toBeLessThanOrEqual(cap);
    expect(result.failures[0]?.attempts ?? 0).toBeLessThan(4000);
  });

  it("marks remaining orders when the wall deadline is already past", () => {
    const first = { ...order(), id: "a" };
    const second = { ...order(), id: "b", procedureCode: "SVC-B" };
    const result = scanProcedureSlots({
      orders: [first, second],
      now: parseBakuDateTime("2026-10-16", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
      deadlineMs: Date.now() - 1,
    });
    expect(result.budgetHit).toBe(true);
    expect(result.failures).toHaveLength(2);
    expect(result.failures.every((row) => row.hitAttemptCap)).toBe(true);
    expect(result.planned).toEqual([]);
  });
});

describe("restGap / OPEN day-bucket", () => {
  it("does not let an OPEN day-start stamp (countsForRest false) block a FIXED seat", () => {
    const bathStart = parseBakuDateTime("2026-11-02", "09:00");
    const bathEnd = parseBakuDateTime("2026-11-02", "09:20");
    const openStamp = parseBakuDateTime("2026-11-02", "09:00");
    const openEnd = parseBakuDateTime("2026-11-02", "09:10");
    const extraStart = parseBakuDateTime("2026-11-02", "14:00");
    const extraEnd = parseBakuDateTime("2026-11-02", "14:15");
    expect(
      restGap(
        [
          {
            code: "SVC-NAFTALAN",
            start: bathStart,
            end: bathEnd,
            patientRestMinutes: 30,
            inPackage: true,
            countsForRest: true,
          },
          {
            code: "SVC-ZERBE",
            start: openStamp,
            end: openEnd,
            patientRestMinutes: 15,
            inPackage: true,
            countsForRest: false,
          },
        ],
        extraStart,
        extraEnd,
        15,
      ),
    ).toBe(false);
  });

  it("still enforces rest against a real FIXED neighbour", () => {
    const bathEnd = parseBakuDateTime("2026-11-02", "09:20");
    expect(
      restGap(
        [
          {
            code: "SVC-NAFTALAN",
            start: parseBakuDateTime("2026-11-02", "09:00"),
            end: bathEnd,
            patientRestMinutes: 30,
            inPackage: true,
            countsForRest: true,
          },
        ],
        parseBakuDateTime("2026-11-02", "09:30"),
        parseBakuDateTime("2026-11-02", "09:45"),
        15,
      ),
    ).toBe(true);
  });

  it("ignores OPEN day-anchor (countsForRest false) for compatibility overlap", () => {
    const result = scanProcedureSlots({
      orders: [
        {
          ...order(),
          id: "bath-1",
          procedureCode: "SVC-NAFTALAN",
          procedureName: "Naftalan",
          durationMin: 20,
          patientRestMinutes: 0,
          inPackage: true,
        },
      ],
      now: parseBakuDateTime("2026-11-02", "09:00"),
      slotMinutes: 5,
      packageCap: 12,
      horizonEndYmd: "2026-11-03",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-11-02", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [
        {
          procedureCodeA: "SVC-ZERBE",
          procedureCodeB: "SVC-NAFTALAN",
          ruleType: "FORBID_SAME_DAY",
          minHours: null,
        },
      ],
      patientSlots: [
        {
          code: "SVC-ZERBE",
          start: parseBakuDateTime("2026-11-02", "09:00"),
          end: parseBakuDateTime("2026-11-02", "09:10"),
          patientRestMinutes: 15,
          inPackage: true,
          countsForRest: false,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe("2026-11-02");
  });

  it("does not poison the day when two existing slots already overlap", () => {
    const result = scanProcedureSlots({
      orders: [
        {
          ...order(),
          id: "extra-si",
          procedureCode: "SVC-SUPER",
          procedureName: "Super Inductive",
          durationMin: 15,
          patientRestMinutes: 15,
          inPackage: false,
        },
      ],
      now: parseBakuDateTime("2026-11-02", "09:00"),
      slotMinutes: 5,
      packageCap: 12,
      horizonEndYmd: "2026-11-03",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-11-02", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-NAFTALAN",
          start: parseBakuDateTime("2026-11-02", "09:00"),
          end: parseBakuDateTime("2026-11-02", "09:20"),
          patientRestMinutes: 30,
          inPackage: true,
          countsForRest: true,
        },
        {
          code: "SVC-ZERBE",
          start: parseBakuDateTime("2026-11-02", "09:00"),
          end: parseBakuDateTime("2026-11-02", "09:10"),
          patientRestMinutes: 15,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe("2026-11-02");
    expect(result.planned[0]!.slotStart.getTime()).toBeGreaterThanOrEqual(
      parseBakuDateTime("2026-11-02", "09:50").getTime(),
    );
  });

  it("jumps to the earlier cabin on the 5-minute grid, using that session's gap", () => {
    const probe = order();
    probe.durationMin = 10;
    probe.resources = [
      { id: "cab-a", capacity: 1, role: "LOCATION" },
      { id: "cab-b", capacity: 1, role: "LOCATION" },
    ];
    const at = nextCabinGridTime(
      probe,
      parseBakuDateTime("2026-11-02", "10:00"),
      [
        {
          role: "LOCATION",
          resourceId: "cab-a",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-11-02", "09:30"),
          endsAt: parseBakuDateTime("2026-11-02", "10:33"),
          procedureOrderId: "other-a",
          resourceGapMinutes: 0,
        },
        {
          role: "LOCATION",
          resourceId: "cab-b",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-11-02", "09:30"),
          endsAt: parseBakuDateTime("2026-11-02", "10:33"),
          procedureOrderId: "other-b",
          resourceGapMinutes: 5,
        },
      ],
      5,
    );
    expect(bakuHourMinute(at!).hour).toBe(10);
    expect(bakuHourMinute(at!).minute).toBe(35);
  });
});

describe("orderScarceSeriesFirst", () => {
  it("seats the tighter cabin series first and leaves a pinned day in place", () => {
    const tight = order();
    tight.id = "tight-1";
    tight.procedureCode = "PHONO";
    tight.resources = [{ id: "cab-tight", capacity: 1, role: "LOCATION" }];
    const tightLater = { ...tight, id: "tight-2" };
    const loose = order();
    loose.id = "loose-1";
    loose.procedureCode = "MUD";
    loose.resources = [{ id: "cab-loose", capacity: 1, role: "LOCATION" }];
    const pinned = order();
    pinned.id = "pinned-1";
    pinned.procedureCode = "MUD";
    pinned.pinYmd = "2026-11-12";
    pinned.resources = [{ id: "cab-loose", capacity: 1, role: "LOCATION" }];

    const ordered = orderScarceSeriesFirst([loose, pinned, tight, tightLater], {
      now: parseBakuDateTime("2026-11-11", "08:00"),
      slotMinutes: 30,
      horizonEndYmd: "2026-11-13",
      closedYmds: new Set(),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cab-tight",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-11-11", "08:00"),
          endsAt: parseBakuDateTime("2026-11-11", "16:00"),
          procedureOrderId: "busy",
          resourceGapMinutes: 0,
        },
        {
          role: "LOCATION",
          resourceId: "cab-tight",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-11-12", "08:00"),
          endsAt: parseBakuDateTime("2026-11-12", "16:00"),
          procedureOrderId: "busy-2",
          resourceGapMinutes: 0,
        },
      ],
    });

    expect(ordered.map((row) => row.id)).toEqual(["tight-1", "pinned-1", "tight-2", "loose-1"]);
  });
});
