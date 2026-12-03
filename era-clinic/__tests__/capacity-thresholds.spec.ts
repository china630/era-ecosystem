import {
  DEFAULT_CRITICAL_PCT,
  DEFAULT_PROCS_PER_GUEST_WEEK,
  DEFAULT_WARN_PCT,
  LEGACY_GUEST_CRITICAL_EQ,
  LEGACY_GUEST_WARN_EQ,
  resolveCapacityRisk,
} from "@/lib/capacity-thresholds";

describe("resolveCapacityRisk (CLI-27 tenant thresholds)", () => {
  const baseThresholds = {
    warnPct: DEFAULT_WARN_PCT,
    criticalPct: DEFAULT_CRITICAL_PCT,
    procsPerGuestWeek: DEFAULT_PROCS_PER_GUEST_WEEK,
    guestWarnEq: LEGACY_GUEST_WARN_EQ,
    guestCriticalEq: LEGACY_GUEST_CRITICAL_EQ,
    guestEqMode: "off" as const,
  };

  it("mode off ignores high guest-eq when slots remain", () => {
    const r = resolveCapacityRisk({
      remainingPct: 40,
      scheduledSlots: LEGACY_GUEST_CRITICAL_EQ * DEFAULT_PROCS_PER_GUEST_WEEK * 3,
      thresholds: baseThresholds,
    });
    expect(r.riskLevel).toBe("ok");
    expect(r.bookingAllowed).toBe(true);
    expect(r.guestEquivalent).toBeGreaterThan(LEGACY_GUEST_CRITICAL_EQ);
  });

  it("slot remainingPct ≤ criticalPct forces critical regardless of guest-eq mode", () => {
    const r = resolveCapacityRisk({
      remainingPct: 0,
      scheduledSlots: 0,
      thresholds: baseThresholds,
    });
    expect(r.riskLevel).toBe("critical");
    expect(r.bookingAllowed).toBe(false);
  });

  it("slot remainingPct ≤ warnPct is warning", () => {
    const r = resolveCapacityRisk({
      remainingPct: 10,
      scheduledSlots: 0,
      thresholds: baseThresholds,
    });
    expect(r.riskLevel).toBe("warning");
    expect(r.bookingAllowed).toBe(true);
  });

  it("mode warn soft-only at guest critical band", () => {
    const r = resolveCapacityRisk({
      remainingPct: 50,
      scheduledSlots: LEGACY_GUEST_CRITICAL_EQ * DEFAULT_PROCS_PER_GUEST_WEEK,
      thresholds: { ...baseThresholds, guestEqMode: "warn" },
    });
    expect(r.riskLevel).toBe("warning");
    expect(r.bookingAllowed).toBe(true);
  });

  it("mode block critical at guest critical band", () => {
    const r = resolveCapacityRisk({
      remainingPct: 50,
      scheduledSlots: LEGACY_GUEST_CRITICAL_EQ * DEFAULT_PROCS_PER_GUEST_WEEK,
      thresholds: { ...baseThresholds, guestEqMode: "block" },
    });
    expect(r.riskLevel).toBe("critical");
    expect(r.bookingAllowed).toBe(false);
    expect(r.riskDriver).toBe("guestEq");
  });

  it("mode block without criticalEq never critical from guest-eq alone", () => {
    const r = resolveCapacityRisk({
      remainingPct: 50,
      scheduledSlots: LEGACY_GUEST_CRITICAL_EQ * DEFAULT_PROCS_PER_GUEST_WEEK * 2,
      thresholds: {
        ...baseThresholds,
        guestEqMode: "block",
        guestCriticalEq: null,
        guestWarnEq: LEGACY_GUEST_WARN_EQ,
      },
    });
    expect(r.riskLevel).toBe("warning");
    expect(r.bookingAllowed).toBe(true);
    expect(r.riskDriver).toBe("guestEq");
  });

  it("mode block warns at guest warn band below critical", () => {
    const r = resolveCapacityRisk({
      remainingPct: 50,
      scheduledSlots: LEGACY_GUEST_WARN_EQ * DEFAULT_PROCS_PER_GUEST_WEEK,
      thresholds: { ...baseThresholds, guestEqMode: "block" },
    });
    expect(r.riskLevel).toBe("warning");
    expect(r.bookingAllowed).toBe(true);
  });

  it("keeps classic 960/1000 slot math for legacy bands", () => {
    expect(LEGACY_GUEST_WARN_EQ * DEFAULT_PROCS_PER_GUEST_WEEK).toBe(960);
    expect(LEGACY_GUEST_CRITICAL_EQ * DEFAULT_PROCS_PER_GUEST_WEEK).toBe(1000);
  });
});
