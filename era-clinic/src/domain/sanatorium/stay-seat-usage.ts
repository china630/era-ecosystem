/**
 * Unified stay-day headcount for one procedure code on the assign card.
 * Package (blue) + unpaid/paid extras (red/amber) share one stay-tail ceiling.
 *
 * Cap is the free day-buckets in the stay tail (today…checkout−1), not
 * “total live seats ever ≤ remaining calendar days”. Past seats outside the
 * tail do not burn future capacity. Checkout morning is a separate soft bucket
 * (guest must agree via ask).
 */

export type StaySeatParts = {
  packageFact?: number;
  /** Package draft delta still awaiting Saxla (goal − fact hole). */
  packageDraft?: number;
  unpaidExtra?: number;
  paidExtra?: number;
};

function nonNegInt(v?: number): number {
  if (v == null || !Number.isFinite(v)) return 0;
  return Math.max(0, Math.floor(v));
}

/** Total seats counting toward staySeatMax for one procedure code. */
export function staySeatHeadcount(parts: StaySeatParts): number {
  return (
    nonNegInt(parts.packageFact) +
    nonNegInt(parts.packageDraft) +
    nonNegInt(parts.unpaidExtra) +
    nonNegInt(parts.paidExtra)
  );
}

export function exceedsStaySeatMax(headcount: number, staySeatMax: number): boolean {
  return staySeatHeadcount({ packageFact: headcount }) > nonNegInt(staySeatMax);
}

/** True when current headcount already at/over the stay ceiling (no further +). */
export function atStaySeatCap(headcount: number, staySeatMax: number): boolean {
  return staySeatHeadcount({ packageFact: headcount }) >= nonNegInt(staySeatMax);
}

/** True when adding `add` seats would stay within staySeatMax. */
export function canAddStaySeats(
  headcountBefore: number,
  add: number,
  staySeatMax: number,
): boolean {
  const addN = nonNegInt(add);
  if (addN < 1) return true;
  return !exceedsStaySeatMax(headcountBefore + addN, staySeatMax);
}

/**
 * Max hard package/extra goal for a code: seats already outside the tail keep
 * their count, plus one seat per working day in the tail.
 *
 * Soft checkout-morning is **not** part of this hard ceiling — see
 * `maxEditableStayGoalQty` for the card stepper. Baking soft into this helper
 * inflated steppers (e.g. outside+tail+soft looking like 7→9 with no ask gate).
 */
export function maxStayGoalQty(opts: {
  assignedQty: number;
  seatsInHorizon: number;
  stayWorkingDays: number;
  /** Ignored on hard ceiling — kept for call-site compatibility. */
  checkoutMorningFree?: boolean;
}): number {
  const assigned = nonNegInt(opts.assignedQty);
  const inHorizon = Math.min(assigned, nonNegInt(opts.seatsInHorizon));
  const outside = Math.max(0, assigned - inHorizon);
  const tail = nonNegInt(opts.stayWorkingDays);
  return outside + tail;
}

/**
 * Card stepper goal ceiling: hard `maxStayGoalQty` plus at most one soft
 * checkout-morning seat when calendar-eligible **and** marks have not already
 * overflowed the hard tail (`seatsInHorizon ≤ stay`).
 *
 * Draft overflow anti-sticky (unsaved past soft) still lives in
 * `remainingStayAdds` / `canAddOneStaySeat` — do not bake soft into hard
 * `maxStayGoalQty`.
 */
export function maxEditableStayGoalQty(opts: {
  assignedQty: number;
  seatsInHorizon: number;
  stayWorkingDays: number;
  checkoutMorningFree?: boolean;
}): number {
  const hard = maxStayGoalQty(opts);
  const stay = nonNegInt(opts.stayWorkingDays);
  const seats = nonNegInt(opts.seatsInHorizon);
  const soft =
    opts.checkoutMorningFree && stay > 0 && seats <= stay ? 1 : 0;
  return hard + soft;
}

/**
 * How many more seats may be added into the tail (+ optional checkout).
 * Checkout soft +1 only while occupied ≤ stayWorkingDays (tail full → one
 * morning ask). Once draft/marks already overflow the tail, do **not** keep
 * returning 1 forever (Naftalan extras spam: stepper 17 while toast “ən çox 1”).
 */
export function remainingStayAdds(opts: {
  seatsInHorizon: number;
  stayWorkingDays: number;
  checkoutMorningFree?: boolean;
}): number {
  const seats = nonNegInt(opts.seatsInHorizon);
  const stay = nonNegInt(opts.stayWorkingDays);
  const freeTail = Math.max(0, stay - seats);
  const over = Math.max(0, seats - stay);
  // Soft checkout only after a real tail. stay=0 (pre-load / unknown) must not
  // unlock a fake “ən çox 1” morning slot.
  const checkout = opts.checkoutMorningFree && stay > 0 && over < 1 ? 1 : 0;
  return freeTail + checkout;
}

/**
 * Free buckets after marks **and** unsaved package/extra draft.
 * Package goal above fact and unpaid extras share the same tail — do not
 * let extras re-use days already claimed by an unsaved package bump.
 */
export function remainingStayAddsWithDraft(opts: {
  seatsInHorizon: number;
  unsavedAdds: number;
  stayWorkingDays: number;
  checkoutMorningFree?: boolean;
}): number {
  return remainingStayAdds({
    seatsInHorizon: nonNegInt(opts.seatsInHorizon) + nonNegInt(opts.unsavedAdds),
    stayWorkingDays: opts.stayWorkingDays,
    checkoutMorningFree: opts.checkoutMorningFree,
  });
}

/** Single +1 gate for package / leftover / extras / form / fill-all / replace. */
export function canAddOneStaySeat(opts: {
  seatsInHorizon: number;
  unsavedAdds: number;
  stayWorkingDays: number;
  checkoutMorningFree?: boolean;
}): boolean {
  return remainingStayAddsWithDraft(opts) >= 1;
}

/**
 * Board `staySeatMax` from API. Unknown / missing → 0 (never invent a fake
 * stay length such as 40 — that unlocked infinite + before load).
 */
export function resolveStaySeatMax(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return Math.max(0, Math.floor(raw));
  }
  return 0;
}
