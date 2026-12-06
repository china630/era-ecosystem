# ADR: Clinic open attendance + same-day check-in window

## Status

Accepted — 2026-10-28 (CLI-62; amended 2026-11-24: OPEN miss drops like FIXED; paid extras need paidAt; amended 2026-11-26: plan vs actual occupancy clocks; amended 2026-12-03: OPEN pin writes plan STAFF from nurse roster)

Related: [clinic-procedure-day-ops.md](./clinic-procedure-day-ops.md) · [clinic-scheduling-time-layers.md](./clinic-scheduling-time-layers.md) · [clinic-extra-procedure-route.md](./clinic-extra-procedure-route.md) · [clinic-hotel-capacity-foresight.md](./clinic-hotel-capacity-foresight.md)

## Context

Some package procedures (inhalation, ozone, gym) use the same quotas and package rules as timed rows, but guests arrive when free — not at a rigid clock. Separately, during cutover from a weak legacy planner, nurses need a temporary **same-day** check-in window so live-queue habits still work for already-seated timed rows.

We must not invent a new registration door. Package assign, extras/Pay, nurse check-in, plan/print, and the resource matrix stay the only surfaces.

## Decision

### Open attendance (`schedulingMode = OPEN`)

| Layer | Rule |
|-------|------|
| Catalog | `ProcedureType.openAttendance` (SatAdmin checkbox). Copy onto `ProcedureOrder.schedulingMode` (`FIXED` \| `OPEN`) at create. |
| Assign | Saxla / adjust create day-bucket rows: calendar day pinned, `resourceId = null`, **no** `ResourceBooking` / cabin scan, **yes** plan `ProcedureAllocation` role=`STAFF` (nurse roster day override → APPROVED post → preferred skill → skilled pool when unposted; SOFT so one nurse may own many OPEN rows that day). No STAFF → miss `staff_missing` (do not leave an orphan OPEN day pin). Different codes share a working day; the same code is once per day and then the next working day. The horizon stops the day before checkout (`scheduleBefore` exclusive). **OPEN miss = drop + error** (same as unseated FIXED) — **no** `await_checkout_morning` hold for OPEN package or unpaid OPEN extras (including redispatched OPEN tails); do not park leftovers on “today”; miss payload carries `schedulingMode: "OPEN"` so UI skips checkout-morning ask. Qty is capped by remaining working days in that horizon (`STAY_QTY_EXCEEDED` on package assign / replace / extras + Miqdar·Say·stepper·fill-all). In-package OPEN also obeys block distinct-code cap. `prescribeExtras` under `PLAN_BEFORE_PAY` pins OPEN unpaid then returns status to `PENDING_PAY` (never leave unpaid `SCHEDULED`; STAFF stays). **Ödənilib / paid marks require `paidAt`** — status `SCHEDULED` alone is not paid. Pay **keeps** the day pin + STAFF and sets `paidAt`. Baths and HARD-staff types should keep the flag off in pilot. Cabin FIXED may still use checkout-morning hold; OPEN does not. |
| Clock storage | `scheduledAt` is **civil-day anchor only** (often `dayStartHour` stamp). It is **not** an appointment clock. UI hides the time until seated. Planners must use `orderCountsForWallClockRest` (`countsForRest`) — OPEN unseated must **not** enter FIXED `restGap`, mutual-exclusion / sequence-gap overlap, or compatibility checks (a day-start stamp must never block a bath or paid extra that same Baku day). Same-day / package-cap still see the row. |
| Quota | OPEN burns entitlement only on `CHECKED_IN` / `COMPLETED`. Day-bucket `SCHEDULED` does **not** burn. Auto `NO_SHOW` sweep **skips** OPEN. |
| Plan / print | Sort OPEN unseated **first** within the civil day (before timed rows); time label = open-attendance (not wall clock) until seated. |
| Matrix | No timed bar until seated. Unseated OPEN is a queue band on that procedure's cabins: morning and afternoon, waiting shared, arrivals split at lunch. The first cabin of the procedure shows the full counts; the other cabins show the procedure name, the half (before or after lunch), and the waiting count. Nurse board does not duplicate the bands. |
| Nurse | `/nurse` + tablet `mine=1` list OPEN day-buckets with that nurse’s plan STAFF (including unpaid OPEN with STAFF). Check-in window = clinic working hours that Baku day. Check-in **seats** the planned cabin when it is free **now** (else the next free matching cabin). Plan `scheduledAt`/`endsAt` stay; factual window is `actualStartsAt`/`actualEndsAt` = `[now, now+duration)`. Plan STAFF allocation is kept; otherwise roster/skill resolve. Then `CHECKED_IN` → auto-complete when **`actualEndsAt`** passes (plan `endsAt` is fallback only). Reception may use the same window from the resource matrix when `receptionProcedureCheckIn` is on. Board / nurse-day print: queue shows plan; in-cabin/done shows actual. |
| Canon seat door | Nurse check-in. Matrix may show the bar after seat; DnD of unseated OPEN is refused (or explicit “pin FIXED” later). |

Not the same as `PatientOrigin.WALK_IN`, walk-in party (CLI-61), `PROPOSED`, or `HOLD_UNTIL_PAY` unseated extras.

### Same-day check-in window (transition)

| Field | Meaning |
|-------|---------|
| `Tenant.procedureCheckInWindow` | `STRICT` (default) \| `SAME_DAY` |
| `Tenant.procedureCheckInSameDayUntil` | Optional Asia/Baku calendar end date; after that day STRICT applies even if mode is SAME_DAY |

When SAME_DAY is active for today:

- Timed (`FIXED`) `SCHEDULED` rows may check in any time during clinic open hours that day (not only `scheduledAt ± grace`).
- On check-in: assert plan cabin free **now** (capacity vs `CHECKED_IN` / in-flight actual), **then** rebase occupancy to `[now, now+duration)` on that **same** cabin. Keep plan `scheduledAt`/`endsAt`. Write `actualStartsAt`/`actualEndsAt` and bookings/allocations on the factual window; keep plan STAFF when allocated. If busy → `RESOURCE_BUSY` with guest + end; **no** FIXED fallthrough to another cabin.
- `checkedInAt` remains the attendance audit stamp; board / nurse-day print in-cabin time uses `actualStartsAt`/`actualEndsAt`.
- Auto-complete of `CHECKED_IN` waits on `actualEndsAt` (not the plan `endsAt`), so a late same-day check-in is not closed immediately.
- Mid-day `autoNoShowAfterMin` from the planned slot is skipped while SAME_DAY is active for that day; EOD sweep after `dayEndHour` still applies to FIXED.
- Cutover end: `/admin/settings` — switch to `STRICT`, or set `procedureCheckInSameDayUntil` to the last free day (next Baku day behaves as STRICT).

Not the same as platform SuperAdmin **A check-in** (`POST …/admin-plan-check-in` on the resource matrix): that path ignores STRICT/SAME_DAY, keeps fact = plan (no rebase to now), and is documented in [clinic-procedure-day-ops.md](./clinic-procedure-day-ops.md).

### Open foresight (not CLI-27)

Ops signal only: for a Baku day, count OPEN `SCHEDULED` unseated (`waiting`), OPEN `CHECKED_IN` (`inCabin`), and arrivals before vs after lunch (`checkedInAt`, including `COMPLETED`). Drawn as two bands on the resource calendar cabins of that procedure. Nurse board does not duplicate them. Does **not** block hotel booking (CLI-27 remains slot inventory).

## Consequences

- Zero new procedure registration screens.
- CLI-26 day-ops notes OPEN / SAME_DAY branches; SHIPPED claims wait on UAT-SMOKE for CLI-62.
- Pilot: soft SKUs only until HARD staff / bath open policy is proven.
- Nafta ozone (`SVC-OZONTERAPIYA` / Ozonterapiya) is open-attendance in seed; ops script `scripts/ops/convert-ozon-to-open-attendance.mjs` flips the type flag and converts movable FIXED ozone orders to OPEN day-buckets (clears cabin). Past unattended OPEN: SA `admin-past-attend` WAS/WAS_NOT (see [clinic-procedure-day-ops.md](./clinic-procedure-day-ops.md)) — not A NO_SHOW.
