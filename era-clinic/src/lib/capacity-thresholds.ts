/**
 * CLI-27 capacity risk resolution (pure).
 * Slot inventory is authoritative; guest-equivalent is optional per tenant mode.
 */

export type CapacityRiskLevel = "ok" | "warning" | "critical";

export type CapacityGuestEqMode = "off" | "warn" | "block";

export type CapacityThresholds = {
  warnPct: number;
  criticalPct: number;
  procsPerGuestWeek: number;
  guestWarnEq: number | null;
  guestCriticalEq: number | null;
  guestEqMode: CapacityGuestEqMode;
};

/** Classic bands kept for docs / optional SatAdmin preset — not active defaults. */
export const LEGACY_GUEST_WARN_EQ = 120;
export const LEGACY_GUEST_CRITICAL_EQ = 125;
export const DEFAULT_PROCS_PER_GUEST_WEEK = 8;
export const DEFAULT_WARN_PCT = 15;
export const DEFAULT_CRITICAL_PCT = 0;

export function parseGuestEqMode(raw: unknown): CapacityGuestEqMode {
  const s = String(raw ?? "off").trim().toLowerCase();
  if (s === "warn" || s === "block") return s;
  return "off";
}

export function clampPct(n: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, n));
}

export function clampProcsPerGuest(n: number): number {
  if (!Number.isFinite(n) || n < 1) return DEFAULT_PROCS_PER_GUEST_WEEK;
  return Math.min(40, Math.floor(n));
}

export function clampGuestEq(n: number | null | undefined): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  const v = Math.floor(n);
  if (v < 1) return null;
  return Math.min(10_000, v);
}

export type CapacityRiskDriver = "slots" | "guestEq" | "both" | "none";

export function resolveCapacityRisk(input: {
  remainingPct: number;
  scheduledSlots: number;
  thresholds: CapacityThresholds;
}): {
  riskLevel: CapacityRiskLevel;
  guestEquivalent: number;
  bookingAllowed: boolean;
  riskBandMin: number | null;
  riskBandMax: number | null;
  /** What pushed risk above ok (for honest hotel/executive messages). */
  riskDriver: CapacityRiskDriver;
} {
  const t = input.thresholds;
  const procs = clampProcsPerGuest(t.procsPerGuestWeek);
  const guestEquivalent =
    Math.round((input.scheduledSlots / procs) * 10) / 10;

  let slotLevel: CapacityRiskLevel = "ok";
  let guestLevel: CapacityRiskLevel = "ok";

  const warnPct = clampPct(t.warnPct, DEFAULT_WARN_PCT);
  const criticalPct = clampPct(t.criticalPct, DEFAULT_CRITICAL_PCT);

  if (input.remainingPct <= criticalPct) {
    slotLevel = "critical";
  } else if (input.remainingPct <= warnPct) {
    slotLevel = "warning";
  }

  const mode = parseGuestEqMode(t.guestEqMode);
  const warnEq = clampGuestEq(t.guestWarnEq);
  const critEq = clampGuestEq(t.guestCriticalEq);

  if (mode !== "off") {
    if (mode === "block" && critEq != null && guestEquivalent >= critEq) {
      guestLevel = "critical";
    } else if (warnEq != null && guestEquivalent >= warnEq) {
      guestLevel = "warning";
    } else if (mode === "warn" && critEq != null && guestEquivalent >= critEq) {
      // warn mode: treat critical band as soft warn only
      guestLevel = "warning";
    }
  }

  const rank = (l: CapacityRiskLevel) =>
    l === "critical" ? 2 : l === "warning" ? 1 : 0;
  const riskLevel: CapacityRiskLevel =
    rank(slotLevel) >= rank(guestLevel) ? slotLevel : guestLevel;

  let riskDriver: CapacityRiskDriver = "none";
  if (riskLevel !== "ok") {
    const slotHit = rank(slotLevel) >= rank(riskLevel) && slotLevel !== "ok";
    const guestHit = rank(guestLevel) >= rank(riskLevel) && guestLevel !== "ok";
    if (slotHit && guestHit) riskDriver = "both";
    else if (guestHit) riskDriver = "guestEq";
    else riskDriver = "slots";
  }

  return {
    riskLevel,
    guestEquivalent,
    bookingAllowed: riskLevel !== "critical",
    riskBandMin: mode === "off" ? null : warnEq,
    riskBandMax: mode === "off" ? null : critEq,
    riskDriver,
  };
}
