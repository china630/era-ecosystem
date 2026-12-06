import {
  atStaySeatCap,
  canAddOneStaySeat,
  canAddStaySeats,
  exceedsStaySeatMax,
  maxEditableStayGoalQty,
  maxStayGoalQty,
  remainingStayAdds,
  remainingStayAddsWithDraft,
  resolveStaySeatMax,
  staySeatHeadcount,
} from "../src/domain/sanatorium/stay-seat-usage";

describe("staySeatHeadcount (package + extras share stay days)", () => {
  it("sums blue fact, package draft, unpaid and paid extras", () => {
    expect(
      staySeatHeadcount({
        packageFact: 7,
        packageDraft: 0,
        unpaidExtra: 5,
        paidExtra: 0,
      }),
    ).toBe(12);
  });

  it("treats missing parts as 0 and floors", () => {
    expect(staySeatHeadcount({ packageFact: 3.9, unpaidExtra: -1 })).toBe(3);
  });
});

describe("stay seat cap gates", () => {
  it("blocks + when package already fills stayMax (Viorica 7+extras hole)", () => {
    const head = staySeatHeadcount({ packageFact: 7, unpaidExtra: 0 });
    expect(atStaySeatCap(head, 7)).toBe(true);
    expect(canAddStaySeats(head, 1, 7)).toBe(false);
  });

  it("allows extras only while total stays under stayMax", () => {
    const head = staySeatHeadcount({ packageFact: 5, unpaidExtra: 1 });
    expect(canAddStaySeats(head, 1, 7)).toBe(true);
    expect(canAddStaySeats(head, 2, 7)).toBe(false);
  });

  it("exceedsStaySeatMax is strict >", () => {
    expect(exceedsStaySeatMax(7, 7)).toBe(false);
    expect(exceedsStaySeatMax(8, 7)).toBe(true);
  });
});

describe("tail-based stay goal (past seats outside horizon do not burn)", () => {
  it("Aziza: 5 total, 3 in tail, 6 working days → max hard goal 8 (soft checkout ignored)", () => {
    expect(
      maxStayGoalQty({
        assignedQty: 5,
        seatsInHorizon: 3,
        stayWorkingDays: 6,
      }),
    ).toBe(8);
    // Soft must not bake into hard maxStayGoalQty (card uses maxEditableStayGoalQty).
    expect(
      maxStayGoalQty({
        assignedQty: 5,
        seatsInHorizon: 3,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(8);
  });

  it("Akhmedova-class: 7 seated in full 7-day tail → hard max stays 7 (not 9)", () => {
    expect(
      maxStayGoalQty({
        assignedQty: 7,
        seatsInHorizon: 7,
        stayWorkingDays: 7,
        checkoutMorningFree: true,
      }),
    ).toBe(7);
    expect(
      maxStayGoalQty({
        assignedQty: 7,
        seatsInHorizon: 5,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(8); // outside 2 + tail 6 — still no soft +1
  });

  it("remainingStayAdds is free tail buckets (+ optional checkout)", () => {
    expect(
      remainingStayAdds({ seatsInHorizon: 3, stayWorkingDays: 6 }),
    ).toBe(3);
    expect(
      remainingStayAdds({
        seatsInHorizon: 3,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(4);
    expect(
      remainingStayAdds({ seatsInHorizon: 6, stayWorkingDays: 6 }),
    ).toBe(0);
    // Tail exactly full → one soft checkout morning.
    expect(
      remainingStayAdds({
        seatsInHorizon: 6,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(1);
    // Already past the tail (draft overflow) → checkout must not stay sticky at 1.
    expect(
      remainingStayAdds({
        seatsInHorizon: 7,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(0);
    expect(
      remainingStayAdds({
        seatsInHorizon: 17,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(0);
  });

  it("unsaved package/extra draft shares the same free buckets (no double-dip to 12)", () => {
    // Board: 3 marks; package goal +4 and extras +5 claimed without Saxla → 12 total.
    // Only 6 working days in tail → 0 free left (must not allow another +).
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 4 + 5,
        stayWorkingDays: 6,
      }),
    ).toBe(0);
    // 2 free days left after 3 marks: package draft of 2 fills them; extras get 0.
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 2,
        stayWorkingDays: 5,
      }),
    ).toBe(0);
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 0,
        stayWorkingDays: 5,
      }),
    ).toBe(2);
  });

  it("Naftalan-class: checkout soft slot does not unlock infinite extras", () => {
    // 3 marks in tail, stay 6, checkout free — room for 3 + soft 1.
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 0,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(4);
    // After filling tail + checkout in draft (3+4), further + must stop.
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 4,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(0);
    // Spam extras to 8+ while checkout still “free” on the calendar — still 0.
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 4 + 8,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(0);
  });

  it("unknown stay length (pre-load) is 0 free — never invent 40", () => {
    expect(resolveStaySeatMax(undefined)).toBe(0);
    expect(resolveStaySeatMax(null)).toBe(0);
    expect(resolveStaySeatMax(-1)).toBe(0);
    expect(resolveStaySeatMax(6.9)).toBe(6);
    expect(resolveStaySeatMax(0)).toBe(0);
    expect(
      remainingStayAdds({
        seatsInHorizon: 0,
        stayWorkingDays: 0,
        checkoutMorningFree: true,
      }),
    ).toBe(0);
    expect(
      canAddOneStaySeat({
        seatsInHorizon: 0,
        unsavedAdds: 0,
        stayWorkingDays: 0,
        checkoutMorningFree: true,
      }),
    ).toBe(false);
    // Fake pre-load 40 would wrongly allow +; real gate uses 0 until API.
    expect(
      canAddOneStaySeat({
        seatsInHorizon: 0,
        unsavedAdds: 0,
        stayWorkingDays: resolveStaySeatMax(undefined),
      }),
    ).toBe(false);
  });

  it("maxStayGoalQty does not invent soft checkout (stay 0 or otherwise)", () => {
    expect(
      maxStayGoalQty({
        assignedQty: 0,
        seatsInHorizon: 0,
        stayWorkingDays: 0,
        checkoutMorningFree: true,
      }),
    ).toBe(0);
    expect(
      maxStayGoalQty({
        assignedQty: 4,
        seatsInHorizon: 4,
        stayWorkingDays: 4,
        checkoutMorningFree: true,
      }),
    ).toBe(4);
  });

  it("maxEditableStayGoalQty: soft +1 for card stepper (bath = physio; not sticky hard)", () => {
    // Full tail, all marks in horizon — hard stays 3; editable allows soft 4.
    expect(
      maxStayGoalQty({
        assignedQty: 3,
        seatsInHorizon: 3,
        stayWorkingDays: 3,
        checkoutMorningFree: true,
      }),
    ).toBe(3);
    expect(
      maxEditableStayGoalQty({
        assignedQty: 3,
        seatsInHorizon: 3,
        stayWorkingDays: 3,
        checkoutMorningFree: true,
      }),
    ).toBe(4);
    // Soft-ineligible (Sunday/closed / mark on checkout) → no extra day.
    expect(
      maxEditableStayGoalQty({
        assignedQty: 3,
        seatsInHorizon: 3,
        stayWorkingDays: 3,
        checkoutMorningFree: false,
      }),
    ).toBe(3);
    // Akhmedova-class: hard 7, editable soft = 8 — never 9 (no double soft / no fake day).
    expect(
      maxEditableStayGoalQty({
        assignedQty: 7,
        seatsInHorizon: 7,
        stayWorkingDays: 7,
        checkoutMorningFree: true,
      }),
    ).toBe(8);
    expect(
      maxEditableStayGoalQty({
        assignedQty: 7,
        seatsInHorizon: 5,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(9); // outside 2 + tail 6 + soft 1 — one soft only
    // Pre-load stay=0 → soft must not invent a morning seat.
    expect(
      maxEditableStayGoalQty({
        assignedQty: 0,
        seatsInHorizon: 0,
        stayWorkingDays: 0,
        checkoutMorningFree: true,
      }),
    ).toBe(0);
    // Marks already past the hard tail → no soft on editable ceiling either.
    expect(
      maxEditableStayGoalQty({
        assignedQty: 7,
        seatsInHorizon: 7,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(6); // outside 0 + hard tail 6; soft refused (seats > stay)
    // Draft overflow anti-sticky: remainingStayAdds / canAdd refuse second +.
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 1,
        stayWorkingDays: 3,
        checkoutMorningFree: true,
      }),
    ).toBe(0);
    expect(
      canAddOneStaySeat({
        seatsInHorizon: 3,
        unsavedAdds: 1,
        stayWorkingDays: 3,
        checkoutMorningFree: true,
      }),
    ).toBe(false);
  });

  it("canAddOneStaySeat matches remaining ≥ 1 for bath and physio alike", () => {
    expect(
      canAddOneStaySeat({
        seatsInHorizon: 5,
        unsavedAdds: 0,
        stayWorkingDays: 6,
      }),
    ).toBe(true);
    expect(
      canAddOneStaySeat({
        seatsInHorizon: 6,
        unsavedAdds: 0,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(true);
    expect(
      canAddOneStaySeat({
        seatsInHorizon: 6,
        unsavedAdds: 1,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(false);
  });
});
