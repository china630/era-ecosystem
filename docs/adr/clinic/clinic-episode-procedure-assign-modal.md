# ADR: Episode procedure assign (package balance menu + paid extras)

**Status:** Accepted — implementing **SCREEN** (CLI-57). Not SHIPPED / not Pilot-ready.

**Date:** 2026-09-04

**Coverage:** CLI-57 — extends CLI-31 / CLI-51 / CLI-52 / CLI-55 / CLI-56 · extras path amends HOT-06 Issue-ticket order · nurse gate CLI-26

Related: [clinic-doctor-confirmed-fifo-planning.md](./clinic-doctor-confirmed-fifo-planning.md) · [nafta-program-quota-knots.md](./nafta-program-quota-knots.md) · [clinic-episode-as-clinical-course.md](./clinic-episode-as-clinical-course.md) · [clinic-episode-care-team.md](./clinic-episode-care-team.md) · [clinic-procedure-day-ops.md](./clinic-procedure-day-ops.md) · [clinic-cashier-ops.md](./clinic-cashier-ops.md) · [hotel-elektraweb-reverse-folio-post.md](./hotel-elektraweb-reverse-folio-post.md) · [sanatorium-vnext.md](./sanatorium-vnext.md)

---

## Context

Sanatorium treatment card (`Müalicə kartı` / episode card) today shows:

1. Compact **procedure quota** bars (`quotaUsed` / `quotaTotal` from `ProgramProcedureBalance`).
2. A flat **proposed plan** list: package instantiate → `buildProposedPlan` expands (nearly) all quota into `PROPOSED` rows → doctor checkboxes → `POST /api/procedures/confirm` → FIFO placement.

That UX forces a long scroll of same-named sessions (e.g. many ozone rows), conflates “remaining entitlement” with “already in circulation,” and treats paid extras with an Issue-ticket-first path that is easy to desync from guest consent and folio truth.

Product intent (Nafta ops, 2026-09-04):

- Doctors assign from a **package balance menu**, not from a pre-expanded PROPOSED sheet.
- **One Save** on the planning modal commits draft → planner; Cancel discards draft.
- **Additional (paid) procedures** are prescribed on the card but enter the schedule only after reception/hotel payment + ticket.
- Stay length and procedure burn stay roughly **1 code / category / day** so early checkout and quota recalc stay coherent.

Intake diagnostics / labs (`+ Lab`, ECG/USG intake, etc.) are **out of scope** for this ADR’s assign UI (separate card blocks).

---

## Decision

### D1 — Home surface: Müalicə kartı

Assignment and schedule live on the **episode treatment card** (opened from `/sanatorium`), not a separate screen.

| Zone | Role |
|------|------|
| Program line | `programCode`, remaining stay days |
| Quota summary | Existing progress bars — **read-only** compact view of package balance |
| Assign blocks | Two headings with `+`: **Procedures in package** · **Additional procedures** |
| Schedule | Stacked **cards** (one under another): date/time, name, status — not a second proposed checkbox list |

`+` opens the planning modal for that block. Card gates from CLI-55 / CLI-56 remain in force (care team, anamnesis, complaints where already required).

### D2 — Package planning modal (master–detail, one commit)

Single modal; **no nested second modal**.

```
┌──────────────────────────────────────────────────────────────┐
│  Procedures in package                         [Save] [Cancel]│
├────────────────────┬─────────────────────────────────────────┤
│ Left — menu        │ Right — assigned (committed + draft)    │
│ name · remaining R │ active: name · qty · delete / edit qty  │
│ from T · [+]       │ consumed: name · qty · grey locked      │
│                    │                                         │
│                    │  [optional form overlay on the right]   │
└────────────────────┴─────────────────────────────────────────┘
```

1. **Left:** package lines from `ProgramProcedureBalance` (and template names): procedure name, remaining count, `+`. Not an expanded session list.
2. **Right:** one card per SKU + quota + regime (sites, laterality, apply mode, physio fields — not the translated label or the note). The same regime from the package and from paid extras shares that card; the paid count is its own row. A different regime is another card, ordered by the first session of that regime. Title is `Name ×qty (draft)`; that regime's params sit under the title. Finished sessions stay on the same card as a done count. Minus peels not-yet-started / unpaid only (stops at kept/done). Plus stays while stay free days remain — even on a consumed/locked card — growing package rem first, then paid extras. Card actions are compact icons (+ / − / replace / delete).
3. **`+` or edit:** form **overlays the right column** (drawer/panel inside the same modal) — type-gated physio fields, sites, note, **quantity**. [Done] on the form only updates **draft** on the right.
4. **Save (modal):** single commit — create/adjust orders, run placement, refresh balances and card schedule. **Cancel:** discard draft; DB unchanged.
5. **Reopen:** right side shows last committed state. Doctor may increase qty on an active right row, or use **All** (fill remaining for that line / selection), then Save → planner **incrementally** places only the delta (does not move fixed history).

### D3 — Quantity and field semantics

- Quantity **≠** one schedule card: `qty = N` means **N sessions**, planner spreads them (see D5).
- Right column shows **aggregates** (`Ozone ×7`); schedule zone on the card shows **per-slot cards**.
- Qty edits (+/−) stay on that regime card. Minus cancels the latest not-yet-started session of that regime. Plus appends a session of that regime after every card of the code. Saxla then reseats movable OPEN sessions of the code in that order, one per working day, closing a hole by shifting the later cards. Started, completed, paid, and hand-moved sessions stay on their day. A paid plus does not spend package quota. Closed days are skipped. Sessions that do not fit the stay are reported.
- Placement times are **automatic** (FIFO / incremental engine). Saxla seats **new** modal lines in add order (first row first); already `SCHEDULED` rows stay. A new in-package SKU past **that block's** daily distinct cap is `day_full`, not `no_staff`. Paid extras skip that cap. No slot picker in the doctor form in this slice.

### D4 — Lazy assign replaces package pre-expand (amends CLI-31 UX)

For **in-package** treatment lines:

1. Instantiating a `ProgramInstance` still creates **balances** (`ProgramProcedureBalance`) via `resolveBlockQuotaTotal` — FIXED knots or DAILY_RATE per-block modes (CLI-51).
2. System **does not** require expanding the full remaining quota into `PROPOSED` rows for the doctor to work (`buildProposedPlan` as the primary doctor UX is deprecated for this card).
3. Modal Save (package) creates the delta of orders and places them onto resources (same placement engine as today’s confirm path: incremental context, rotation, gaps).
4. Remaining on the left:  
   `R = quotaTotal − consumed − in_circulation`  
   where **consumed** ≈ COMPLETED (and any status product treats as burned), **in_circulation** ≈ committed non-completed scheduled/checked-in (and draft reserved only inside an open modal session). Exact status→bucket mapping is an implementation detail; product rule is: left never double-sells the same unit.

**Day-1 auto is removed (2026-10-19).** The package opens after the therapist stage. There is no separate “fill today” button.

**Daily cap lives on the package block (2026-10-19), not on Tenant:**

- `ProgramTemplateProcedure.dailyDistinctCap` (1–12) on every block kind. Empty means **1**. The screen no longer hides the cell for massage or other kinds, and the code no longer substitutes physio 3 / bath 1 / paraffin 1.
- SatAdmin sets it on `/admin/program-templates`. The entitlement snapshot stores the same field for the open stay.
- Guest balance on a new course and on recalc (one course, all open courses, and a stay-date change) caps a per-night block at non-Sunday stay nights × that daily number, and never above the package knot. Per-stay blocks (labs, exams) keep the knot.
- When the stay days are full, Save asks whether leftover package rows go on checkout morning and leaves the modal open — **except** when checkout is Sunday or clinic-closed (`isCheckoutMorningSoftEligible`): then no ask, noon-hold PROPOSED is released, quota returns. Timed rows must finish by 12:00. Open attendance takes that calendar day and is not moved onto a cabin. Paid extras with the same horizon miss share that checkout-morning answer. **Amendment 2026-12-04:** horizon leftovers include `same_day` and `day_full` (not only `no_slot` / `no_day`) — Saxla must not red-toast those when the ask opens; PROPOSED stay held for pin. A package row that still has no day after that answer is deleted and the quota returns to the remaining balance. The modal keeps a fixed height. The right half is a stay-day grid (one row per regime). Columns are sized for 23 days (max stay plus one day before check-in and one after checkout) and do not stretch when the stay is shorter. The header shows the stay month name centered over its days, then the day number, then a short weekday. Assign cards and grid params omit planner day-block («N gün»). There is no Saxla №1 order-hint banner (№ badge only). Dates and dots are centered. Today is a thin rule on both sides of that column. The modal split is 40% assign and 60% grid. Gray cells are days outside the stay, Sundays, and checkout. Past working days of the stay, including a past Saturday, are pale pink. Saturday stays the short working day. Today has a thin mark. A click anywhere on the row focuses that procedure. A dot is the saved plan only: package, paid (amber), or done. Labs and visits are not on that grid.
- A massage procedure (a type that has an active masseur skill) shows one masseur field on that line. Empty means any free skilled person. A surname keeps the pool to that person and the planner keeps searching later hours. Package sessions and paid sessions of the same procedure share the surname. Changing or clearing it reseats cabin rows in PROPOSED, SCHEDULED, and PENDING_PAY, including rows reception already moved. Open attendance keeps its day and only stores the name. A day where that masseur is absent is skipped. COMPLETED, CHECKED_IN, NO_SHOW, and CANCELLED stay.
- A paid extra does not spend the block's daily cap. The same procedure code still cannot be seated twice on one Baku day.
- A bath or paraffin **Əvəz et** writes `XFER-{predecessor}--{sku}` and spends the **predecessor** block's daily cap.

### D5 — Stay ↔ burn sync (max one per category per day)

Planner constraint for package (and default for extras unless overridden later):

- **At most one session per procedure code (category) per calendar day** (Asia/Baku) for the episode.
- **Daily in-package cap:** distinct in-package SKUs **of that block** on a Baku day (`dailyDistinctCap`; empty = 1). Paid extras (`inPackage: false`) do **not** count and may still land today. When the stay days are full, Save asks once whether leftover package rows and paid extras go on checkout morning until 12:00. Same-code collision jumps the **whole next work day**, not +5 minutes.

Consequences:

- Lengthening stay → `recalcProgramQuotas` raises `quotaTotal` → left remaining grows → doctor All / qty↑ → Save places forward days only.
- Shortening stay → drop **future non-consumed** scheduled slots past the new end; return unused quota to the left. Do **not** silently delete COMPLETED. If consumed already exceeds new `quotaTotal`, surface **over-quota / pay** (rare if 1/day held).
- Package code change mid-stay: new left menu; prior assignments remain on the right (including grey consumed); orphan future lines handled per recalc rules (CLI-51 amended by explicit cancel of out-of-window SCHEDULED when stay shortens — see Consequences).

### D6 — Delete (package modal)

After Save has committed:

- Delete on an **active** right row (or qty decrease) removes corresponding **not-yet-consumed** plan slots immediately and returns quota to the left.
- **Unpaid extras** on the same unified card (draft or `PENDING_PAY`, not yet completed): trash is available and clears that lane's unpaid qty (Saxla `removals` / drop draft). Unpaid may be deleted even when the package half of the card is locked. Paid not-COMPLETED reverse stays Extra tickets (D8).
- **COMPLETED** never returns quota; package −/trash stay grey locked. Unified **+** is not gated by that lock (stay free + rem/extras — see Amendment 2026-12-02).
- **CHECKED_IN:** product default for v1 — **lock** like consumed-in-progress (no silent delete from the modal). Force-cancel remains a separate ops path if already supported elsewhere.
- Manual **Replace** (contraindication / swap code): UI Replace control — cancel SCHEDULED of from-code → if to-code in package, re-assign; else `PENDING_PAY` extras (FO manager). Auto `ProcedureSubstitutionRule` in the engine may remain.

### D7 — Who may assign

- Package and additional **`+` / modal Save:** any role with `api:procedures.confirm` (defaults: **DOCTOR**, **RECEPTION**, **CLINIC_ADMIN**). Care-team / anamnesis gates still apply on the episode.
- Reception is **not** the clinical author of choice, but Nafta desk ops require reception assign access (manual same-day paid, package assist). Primary clinical author remains doctor on care team.
- Reception owns **payment / ticket / decline** for extras (D8), stay/folio ops, and **4th same-day paid** confirm.
- Out-of-package **Replace** requires `api:procedures.fo_manager` (CLINIC_ADMIN by default; grant FO managers via `/admin/access` — not seeded as a separate role).

### D8 — Additional (paid) procedures — prescribe ≠ schedule

Doctor/reception uses a parallel modal (**same chrome:** searchable list + **physio form overlay** + modal Save/Cancel). Prices are **mandatory** on every pending line (unit + muted total).

#### Lifecycle

```text
Doctor Save (extras modal)
  → PENDING_PAY on the episode card (dedicated “Additional” block)
  → Plan tab and guest print follow Tenant.extraProcedureRoute
    (default PLAN_BEFORE_PAY: seated on its own day and cabin, unpaid mark)
  → NOT in the resource schedule, NOT nurse-check-in-able until pay or folio

Guest declines explicitly
  → delete pending

Guest silent until episode end / hotel check-out
  → auto-purge unpaid pending

In-house guest agrees at clinic reception
  → select one or more pending → [Pay]
  → (1) post hotel guest folio
  → (2) place into schedule
  → (3) print extra ticket ×3
  → nurse may check in only with ticket/payment gate

Walk-in (no room reservation)
  → same intent, different channel: pay at **hotel cashier**
    (e.g. Tibbi Ambulator / house folio path)
  → only after paid → schedule + ticket ×3
```

#### Cancel after payment (not COMPLETED)

- **Primary ops:** clinic reception removes not-COMPLETED extra → clinic posts **folio reversal (−charge)** to hotel / bridge.
- **Hotel-initiated void:** hotel is money SoT; clinic must accept an inbound signal/block and remove schedule + invalidate ticket so folio and plan do not diverge.
- COMPLETED extras are not undone by clinic delete; refund policy stays hotel-side.

#### Same pipeline candidates

- True **à la carte** extras (extras modal → `PENDING_PAY` → Pay).
- **Paid extra** (no remaining package quota): reception or the extras modal posts `inPackage: false`. It does not use the block daily cap and does not burn package quota. Completing a seated in-package line does not flip it to paid because the day already holds other package SKUs.

#### Nurse gate

Reaffirm CLI-26 / HOT-06: check-in of a paid extra **without** issued ticket / cleared payment → **blocked** (`TICKET_REQUIRED` or successor). Unpaid pending never appears as a ready nurse slot.

#### UAT / HOT-06 order change

Prior lab path (Issue ticket first, charge timing loose) is **amended** for this product canon to:

**Pay (folio or hotel cashier) → schedule → print ×3.**

Issue-ticket UI may remain the reception surface, but the button semantics become **Pay / Confirm & print**, not ticket-before-money.

### D9 — Card schedule zone

Below assign/summary:

- Only **in-plan** procedures (package placed + extras after pay).
- Presentation: **cards stacked vertically** (datetime, title, status, optional access code / resource).
- Pending extras stay in the Additional assign block, not in this schedule list.

### D10 — Package pool codes (`PHYSIO_POOL` / `PARAFFIN_POOL`)

Nafta PDF lines **Fizioprosedurlar*** / **Parafin*** map to entitlement buckets (`*_POOL`), not `ProcedureType` rows.

| Rule | Detail |
|------|--------|
| Never assign pool as SKU | `ProcedureOrder.procedureCode` is always a real catalog code |
| Burn column | `ProcedureOrder.packageQuotaCode` = pool code (or same as `procedureCode` for dedicated lines) |
| Modal `+` / All on pool | **Visible with SKU picker** — FO picks a real ProcedureType; Save burns pool via `packageQuotaCode` / `burnPoolCode`. |
| `PARAFFIN_POOL` eligibility | Types whose code/name match `/parafin|paraffin/i` |
| `PHYSIO_POOL` eligibility | Active treatment types (`needsSite` or physio-ish `SVC-*`), excluding paraffin and excluding codes that already have their own non-pool balance line (Naftalan, ECG, labs stay on dedicated quotas) |
| Day-1 auto | Skips pool + quota-alias rows that need a SKU picker |
| Reject codes | `POOL_NOT_ASSIGNABLE`, `POOL_SKU_NOT_ELIGIBLE`, `ALIAS_SKU_REQUIRED`, `ALIAS_SKU_NOT_ELIGIBLE` |
| Assign menu scope | Treatment lines: pools (`PHYSIO_POOL` / `PARAFFIN_POOL`), `NAFTALAN_BATH` alias, `WO-TR-*` / `SVC-*`. Intake labs/exams filtered out. |
| `NAFTALAN_BATH` resolve | Prefer `SVC-NAFTALAN-VANNASI-KISI/QADIN` by patient sex; **fallback** `WO-TR-72` / `WO-TR-68` when SVC seed missing. Sex `UNKNOWN`/empty + both genders → modal SKU picker (do not auto-pick). |

Named package lines (e.g. Naftalan) do **not** burn `PHYSIO_POOL` — they keep separate `ProgramProcedureBalance` rows.

### D11 — Non-goals (this ADR)

- Redesign of intake diagnostic / lab ordering UX.
- Final extras catalog control (category tree vs flat searchable) — searchable is v1.
- Changing knot math itself (CLI-51 `quotaFor`) except stay-shorten cancel of future slots and lazy-assign UX.
- Merging Naftalan (or other dedicated lines) into `PHYSIO_POOL`.
- Claiming SHIPPED / Pilot / edition `ga` — delivery wave + UAT required.

---

## Status model (informative)

Exact enum names are implementation choice; semantics required:

| Semantic | Package | Extra |
|----------|---------|-------|
| Draft in open modal | local only | local only |
| Prescribed, awaiting money | — | `PENDING_PAY` (card; plan and guest print when `extraProcedureRoute` is `PLAN_BEFORE_PAY`) |
| On resources | `SCHEDULED` (+ later CHECKED_IN) | same, only after pay |
| Done | `COMPLETED` (grey in modal) | same |
| Removed before consume | cancelled; quota back | pending delete or paid reverse |

---

## Consequences

### Product / UX

- Müalicə kartı becomes the SoT surface for **entitlement summary + assign + schedule cards**.
- Doctor cognitive load shifts from “confirm a wall of PROPOSED” to “pick from remaining + Save”.
- Reception owns guest consent and money for extras; doctor owns clinical prescribe.

### Engineering

- New/adjusted APIs: package assign commit (delta qty + fields → place); extras prescribe (`PENDING_PAY`); reception Pay (folio/cashier channel → place → ticket print); stay-shorten cancel future slots; episode-close purge unpaid extras; folio reverse on clinic cancel; inbound hotel void hook.
- Deprecate primary reliance on full `buildProposedPlan` for package doctor UX; keep placement engine (`placeConfirmedProcedures` or successor) and FIFO/rotation rules.
- Amend [clinic-doctor-confirmed-fifo-planning.md](./clinic-doctor-confirmed-fifo-planning.md): PROPOSED pre-expand is no longer the package happy path; day-1 auto button + lazy assign replace checkbox confirm-all-prefix UX.
- Amend extras UAT vs HOT-06 Issue-ticket-first ordering.
- RBAC: `api:procedures.confirm` for assign Save (doctor + reception defaults); `api:procedures.fo_manager` for out-of-package Replace; reception Pay/decline; nurse ticket gate.
- i18n az/ru/en for new strings; module-map routes when APIs land.
- Acceptance: new CLI-57 row + Implementation / Product-Readiness updates when SCREEN; COVERAGE actor columns; UAT-SMOKE UI paths for package Save, day-1 auto, extras Pay→print, nurse block, checkout purge.

### Risks

- Draft vs committed confusion if Save/Cancel not obvious — mitigate with disabled background card edits while modal open.
- Folio/bridge failure mid-Pay — transactional order: no schedule/print without successful charge enqueue/ack policy (document dual-run failure UX).
- 1/day rule vs existing rotation/substitution — planner must compose rules without double-booking same code same day.

---

## Implementation waves (suggested)

| Wave | Scope |
|------|--------|
| W1 | Card chrome: two assign blocks + keep quota bars; schedule as stacked cards; hide/retire proposed checkbox list for package |
| W2 | Package modal (D2–D6) + Save commit + day-1 auto + stay-shorten future cancel |
| W3 | Extras prescribe + PENDING_PAY + prices; reception Pay→folio→place→print×3; walk-in cashier channel; nurse gate; checkout purge |
| W4 | Folio reverse + hotel void inbound; Replace stub; over-quota into same Pay pipeline; UAT + acceptance closeout |

---

## Alternatives considered

1. **Keep full PROPOSED expand + confirm prefix** — rejected for package UX (scroll tax); engine may still use intermediate statuses internally.
2. **Per-row Save immediately SCHEDULED** — rejected; Cancel must nullify an editing session.
3. **Nested modal for procedure template** — rejected in favor of right-column overlay inside one modal.
4. **Ticket before payment** — rejected; money/consent first, then capacity and print.

---

## Amendment 2026-09-04 — hardening (SCREEN)

| Decision | Detail |
|----------|--------|
| `inPackage` | Explicit boolean on `ProcedureOrder` (not `amountNet <= 0`) for package vs paid |
| Pay | All-or-nothing selected extras; one system receipt `yyyymmdd-xxx` per Pay click (not typed) |
| Walk-in | Hide package assign when there is **no** `ProgramInstance` (ambulatory extras-only). Staff benefit / any WALK_IN with an instance shows package assign — [clinic-course-without-room.md](./clinic-course-without-room.md) |
| Replace | Bath leftover → in-package `XFER-*` + contraindication (`/transfer`). Seated in-package swap still `/replace`. Out-of-package seated swap → `PENDING_PAY` (FO manager) |
| Physio | Form overlay (package **and** extras) with sites/fields/**laterality**; params under names in modal + print |
| Qty | Right column `+1` (draft) and `−1` / delete → `adjust` `targetActiveQty` / `cancelAllActive` |
| CHECKED_IN | Locked in snapshot + API (`CHECKED_IN_LOCKED`); grey like COMPLETED for modal delete/qty↓ |
| Nurse | `mine=1` shows in-package or ticketed only; check-in `TICKET_REQUIRED` when `inPackage=false` |
| 4th same-day | Reception UI confirm → paid folio, `inPackage: false`, no package quota burn |
| Print extras | Field noise: **3× `window.open`** per procedure (`sheets=1&copy=1..3`); single open without `sheets=1` still prints 3 page-breaks |
| Legacy | `buildProposedPlan` no-op; hidden proposed checkbox UI removed |
| RBAC D7 | Reception may assign (`api:procedures.confirm`); FO manager permission for Replace out-of-package |

## Amendment 2026-09-07 — package pools (SCREEN)

| Decision | Detail |
|----------|--------|
| Pool codes | `PHYSIO_POOL` / `PARAFFIN_POOL` are entitlement only (D10); never `ProcedureOrder.procedureCode` |
| `packageQuotaCode` | Orders store which balance line was burned; `syncQuotaUsed` counts by this field |
| Modal | **Pool rows hidden** from left menu (named SKUs only). Legacy pool burn helpers remain server-side |
| Errors | `POOL_NOT_ASSIGNABLE`, `POOL_SKU_NOT_ELIGIBLE` |
| Day-1 | Skips `isPool` balance rows |
| Assign menu filter | Superseded 2026-10-22: snapshot membership + **Show in procedures**, not a code list |

## Amendment 2026-10-18 — bath quota transfer (SCREEN)

Unused **bath / naftalan / application** remaining (`quotaTotal − consumed − CHECKED_IN`) may move to another treatment SKU as **in-package** remaining (`ProgramProcedureBalance` `XFER-{sku}`).

- Does **not** auto-seat. Staff add from left block **Əvəz edilmiş prosedurlar** and Save as usual.
- COMPLETED / CHECKED_IN / IN_PROGRESS baths cannot be written off; only leftover + SCHEDULED/PROPOSED (cancelled when needed).
- Mandatory contraindication: `PatientContraindication` `FULL_BODY` + reason note + `createdAt`. Chief-doctor consent stays paper-only.
- Not a folio extra and not admin naftalan→iod-brom substitution.
- Route: `POST /api/sanatorium/episodes/[id]/package-assign/transfer`.
- Night package recalc must not shrink `XFER-*` lines. Paid extras refuse while `XFER-{sku}` remaining exists (`QUOTA_REMAINING`).

Not SHIPPED — UAT open (`era-clinic/doc/UAT-SMOKE.md` § CLI-57).

## Amendment 2026-10-22 — procedure list is a block checkbox (SCREEN)

The left menu and the package-tab quota bars list a balance only when that code is in the course entitlement snapshot, `showInProcedures` is true, and fulfillment is `PROCEDURE_ORDER` (labs and visits stay on the diagnostics modal), ordered by `procedureOrder`. A transferred remainder (`XFER-`) stays under **Əvəz edilmiş prosedurlar**. A balance left behind after a block left the template does not appear.

`+` and **Hamısı** follow the block's fulfillment: `PROCEDURE_ORDER` keeps the cabin planner and the physio form; `LAB_ORDER` creates a lab order for the in-quota quantity (one open order); quantity above that quota is a paid `LabOrder` awaiting payment (not a `ProcedureOrder` cheque row; see [clinic-paid-diagnostics-from-episode.md](./clinic-paid-diagnostics-from-episode.md)), and only when the lab has a catalog price. `VISIT` creates a visit line (paid overflow → unpaid `Visit`). Save rejects a code that is not on that list (`NOT_IN_PROCEDURES`). The assign list shows a block when the current template checkbox is on.

The quota-block editor shows the name, the checkbox, and a procedure-list order. The block code stays the stored key (`BLK-…` for a new block) and is not printed. Night-matrix `sortOrder` is unchanged.

Recalc deletes a dropped balance only when `quotaUsed` is 0 and no procedure, lab, or visit line stamps that code. Used leftovers stay in the database and stay off the screen. They are also off the SKU picker: Save and replace burn a block only when that balance is on the procedure list. A leftover `*_POOL` must not become `burnPoolCode`. Migration `20261022160000_block_show_in_procedures` backfills the flags from fulfillment and strips the nine removed `*_POOL` codes from snapshots and unused balances.

## Amendment 2026-11-01 — unseated package rows

A package `PROPOSED` row with no cabin still occupies that procedure code on its Baku day, so a second seat of the same code is refused. Rows unseated for a package refill, a masseur change, a stay recalculation, or a bath-calendar pin that do not receive a new cabin are deleted and the quota is synced. A manual move uses the same day block. The plan day chips list only seated rows. A package `PROPOSED` without a cabin is a separate "not seated" line with no clock.

## Amendment 2026-11-06 — a failed save leaves no draft on the plan

Saxla still inserts package rows before seating. If seating throws, those rows are deleted and any seat lifted for the refill is restored (`SCHEDULED`, cabin, allocations). The next Save deletes leftover unseated package drafts for the episode first, so a retry does not stack a minute-grid. Checkout-morning seating and a masseur reseat delete rows that stay unseated, including when seating throws. An empty anamnesis is a `misses` reason (`anamnesis`), not an uncaught error. An unexpected failure returns `PLACE_FAILED` with the error text and writes `package_assign_failed`. `INSTANTIATE_FAILED` keeps the original message. The plan no longer renders the unseated package list. Unpaid extras that do not seat are deleted the same way.

## Amendment 2026-11-02 — Saxla hour and a rejected bath day

A pinned procedure day is not abandoned on the first `day_full`, `same_day`, `no_staff`, or `closed` answer. Those answers step to the next slot on that civil day. The afternoon retry runs only after that pass still has nothing. A pin that is then moved keeps `physioFields.seatMiss` (rejected day, search clock, scanner reason, slot counts, landing day). The same snapshot is returned as `seatMisses` and written on the `package_assign` audit.

The first Save still asks for the start hour. A later Save does not. If the clock has not reached that hour, search starts there. If it has, search starts at the current hour. The search does not return to clinic opening, and it does not reopen a morning that has already passed. The audit keeps the dialog hour in `startHour` and the hour actually used in `searchHour`.

## Amendment 2026-10-22 — unpaid extra route (SCREEN)

D8 “card only” is superseded for visibility. `Tenant.extraProcedureRoute` defaults to `PLAN_BEFORE_PAY`: the unpaid extra is seated, on the Plan tab and the guest sheet with its time and room, and on the nurse board as a red unpaid block. Check-in and QR stay closed until pay. `HOLD_UNTIL_PAY` hides the row until pay. See [clinic-extra-procedure-route.md](./clinic-extra-procedure-route.md). Amended 2026-10-25.

## Amendment 2026-11-24 — card layers, package-first, holes ask, load heat

See [clinic-package-assign-holes-and-card.md](./clinic-package-assign-holes-and-card.md) and [clinic-procedure-load-matrix.md](./clinic-procedure-load-matrix.md). Paid extras require zero package rem. Pre-Saxla holes dialog (continue/fresh). Card: stepper + gray seated total / blue Paketdən fact / red Əlavə (after Saxla = seated only). Procedure load heat on empty plan and flush under stay grid (`MODAL_FULL_FILL` visual near-fullscreen; heat cells `%`; four stay marks package / unpaid extra / paid extra / done; legends below).

## Amendment 2026-11-24 — Saxla outcome panel (misses + advice)

After package/extras Save, when any session fails to seat:

1. **Quota policy unchanged** — unseated package rows still return remaining; no ghost points on the stay grid.
2. **UI:** the heat strip under the stay grid (or empty-plan heat) is **replaced** by an outcome panel: `placed / requested`, grouped misses with human reason + short fix tip, click focuses the assign lane. **Show load** restores heat. Modal size is not increased.
3. Green toast lists only what placed; red miss toast is omitted while the panel is shown (avoids duplicate).
4. Checkout-morning ask and holes ask keep their existing dialogs; outcome panel is for post-Saxla misses after those gates.
5. **2026-12-02:** Checkout «Place» must seat held PROPOSED (incl. naftalan) on `endsOn` until 12:00 — day-series leftovers are not deleted before the ask. Package `placeProposedOnCheckoutMorning` and extras `placeHeldExtrasOnCheckoutMorning` both pin `endsOn` with `pinStrict`. Holes ask copy: continue = after last bath; fresh = replan from today with pause resetting rhythm. Assign lane order = `addedAt`.
6. **2026-12-03:** Stay grid (`StayDayGrid`) rows follow **package block order** (`balances.procedureOrder` / template sort — same as left menu). Marks carry `packageQuotaCode`. Within a block, first-mark / add order; paid/unpaid extras after all package blocks. Dashed horizontal line between blocks (and once before the first extra). Heat matrix order unchanged.

### Clinic debt (parked — not this wave)

| ID | Note |
|----|------|
| DEBT-ASSIGN-HEAT-CLICK | Heat cell click → pin → Saxla (series-safe) |
| DEBT-ASSIGN-HISTORY | Course event timeline; **not** for doctors (reception/admin/FO) |
| DEBT-ASSIGN-DISTRIBUTE | Course-level auto-qty distribute — future simple-package tenants only (Nafta needs per-SKU physio params) |
| DEBT-ASSIGN-REPLACE-PRICE | Tenant `replacePriceMode` (ignore / same-only / show-delta); Nafta default ignore |

## Amendment 2026-11-25 — FILL size + unpaid trash (D8)

Unified PackageAssign card:

1. **Size:** `MODAL_FULL_FILL_CLASS` + tight overlay (`p-2`) — visual near-fullscreen fill. Do not equate size with hotel `MODAL_FULL_CLASS` classname alone (`min-h-0` on the dialog base collapses FULL).
2. **Trash:** visible when the lane has an unlocked package row **or** unpaid extras (`extraDraft` / `PENDING_PAY` pending). Trash clears unpaid draft and cuts all pending for that code+regime (Saxla `removals`); unlocked package also goes through `pendingCancel`. Hidden only when there is nothing removable (no unlocked package and unpaid qty = 0) — locked package **with** unpaid still shows trash for the unpaid half. Paid not-COMPLETED reverse stays Extra tickets (D8). Stepper − still peels qty one-by-one.

## Amendment 2026-11-26 — regime key, Cancel draft, paid badge, done ring

1. **Regime fingerprint:** after dropping seating-only keys (`dayBlock`, `seatMiss`, `restYmds`, `bathSequence`) and null values, an empty physio object equals missing physio (`null` / `{}` / `{bathSequence:null}` → one card). Do not stamp `bathSequence: null` on write — omit the key.
2. **Cancel / discard:** gray close on the save-ask dialog **clears** package-assign draft keys (matches D2 Cancel discards). Do not persist draft on abandon. Keys `…:v2:…` / legacy `…:draft:` are wiped; qty is no longer written or restored (see 2026-12-02 no qty sessionStorage).
3. **Card (one ±):** stepper always shown; `N` is the editable working total before Saxla. Gray disc = seated total; blue Paketdən = package **fact** (not draft goal); red = unpaid; static amber = paid. No duplicate «Ödənilib: N» text.
4. **Stay marks:** money fill stays (package / unpaid / paid); **done** is a green ring overlay, not a green replace. Same-day package+extra: strongest money tone + tooltip lists both lanes.
5. **Money invariant:** unpaid extras must not remain `SCHEDULED` without `paidAt`. `repairUnpaidScheduledExtras` runs on package-assign snapshot and pending-extras list (flip to `PENDING_PAY`).

## Amendment 2026-11-26 — unified stay headcount (package + extras)

1. **One ceiling (tail free days):** for each procedure code, new seats need a free working day in the stay tail (today…checkout−1 **inclusive**). Past seats outside that tail do **not** burn future capacity. `staySeatMax` on the board is the working-day count of that tail; hard `maxStayGoalQty` allows `outsideHorizon + staySeatMax` only — soft checkout-morning is **not** baked into that hard helper (Sunday and clinic-closed checkout never soft-free). Card `+` goal uses `maxEditableStayGoalQty` = hard + at most one soft when calendar-eligible — see amendment 2026-12-04. Extras share the same per-code day-buckets — not a second full stay budget. **Unsaved** package goal above board fact and unpaid extra draft also occupy those buckets (`remainingStayAddsWithDraft`) so the unified `+` cannot double-dip (e.g. stepper 12 with only 2 free days left). Soft checkout +1 applies only while occupied ≤ tail size — once draft already overflowed the tail, checkout must not keep returning “1 free” forever (Naftalan extras spam).
2. **First paid +:** when package rem for the lane is exhausted, the next unified `+` asks confirm (“add as paid extra?”) once per code:regime for the modal session; Cancel leaves headcount unchanged. After OK, further `+` still obeys the shared stay ceiling.
3. **Server:** package Saxla, paid extras prescribe, and replace use `remainingUnifiedStayQty` — **OPEN and FIXED alike** = free day-buckets in the tail for that code. Only day-pinned statuses occupy a bucket (`SCHEDULED` / `CHECKED_IN` / `COMPLETED` / `NO_SHOW` / `PENDING_PAY`); **PROPOSED** does not (matches stay-plan marks). Saxla/replace/extras preflight may pass `includeCheckoutMorning: true` so leftovers can hold for the checkout-morning ask; the default board horizon still excludes the checkout civil day until the guest agrees. Multi-line extras accumulate against that remaining (same as package Saxla `usedInRequest`).
4. Units: `stay-seat-usage`, `stay-seat-cap-and-paid-extras` FIXED remaining case, `extras-assign-quota` multi-line STAY_QTY.

## Amendment 2026-12-04 — card + soft-aligned (no extra checkout hard day)

1. **Bug:** `bumpLanePlus` gated package goal with hard-only `maxStayGoalQty`. When every mark sat in the tail (`seatsInHorizon == staySeatMax`), soft morning could not raise goal (bath/paraffin stuck at 3) while SKUs with past-outside seats still reached 4 via `outside + tail` headroom — an outside lottery, not a physio privilege.
2. **Fix:** card goal ceiling = `maxEditableStayGoalQty` = hard `maxStayGoalQty` + **at most one** soft when `checkoutMorningFree`, `stayWorkingDays > 0`, and `seatsInHorizon ≤ stay` (marks not already past the hard tail). Hard helper stays soft-free (anti “7→9” fake hard day). Draft overflow anti-sticky remains `remainingStayAdds` / `refuseNoStayRoom`.
3. **Out of scope:** dropping `outside` from hard max (Fix B) — not this wave.
4. Units: `stay-seat-usage` (`maxEditableStayGoalQty`); UAT-SMOKE §6d.

## Amendment 2026-11-27 — after Saxla board = seated only; full miss audit

1. **No `preserveGoals`:** after Saxla (including partial misses), clear draft / laneTarget / session draft. Unseated qty must not reappear on the stepper or Paketdən disc. Outcome panel / toasts still list misses.
2. **Card discs:** gray = seated total (package fact + unpaid + paid); blue Paketdən = package **fact** only (not draft goal); red = unpaid extras. Stepper `−/+` remains the editable working total before the next Saxla and stays capped by stay days.
3. **Audit `package_assign`:** persist full `misses[]` (`procedureCode`, `procedureName`, `ymd`, `reason`, optional staff / hitAttemptCap) plus `missCount`. Bath-only `seatMisses` is not enough for ops forensics.
4. **Doctor feedback:** map `ANAMNESIS_REQUIRED` / complaint / diagnosis / care-team and `EPISODE_SCOPE` (care-team data scope 404) to clear i18n — not a bare “Episode not found”.

## Amendment 2026-11-30 — after Saxla reload package + paid extras

1. **`refreshBoard`:** after Saxla success (and replace / checkout-morning / partial adjust|package fail), reload package-assign **and** extras-prescribe (paid + unpaid pending) **before** parent `onSaved` (card-summary / plan). Package-only reload left paid rows off the modal table until close-reopen and made steppers look empty while the schedule was correct.
2. **Open:** clear stale paid/pending from a previous episode; cancel in-flight open loads when the modal closes or `episodeId` changes (`loadExtrasBoard({ alive })` must not apply after cancel).

## Amendment 2026-12-02 — locked card does not disable +

1. **`locked` / no movable:** package half cannot −/trash (sessions started, completed, past, or otherwise non-`PROPOSED|SCHEDULED`). It does **not** disable unified **+**.
2. **+ gate:** stay free days only (`lanePlusDisabled` ← `freeStayAddsForCode < 1`). While free > 0, + grows package rem first, then paid extras (same `bumpLanePlus` path). Selling extras must work without re-picking the left menu.
3. **− gate:** peel unpaid extras, or package goal/draft above kept (`laneMinusDisabled` uses `totalGoal > minusFloor` — not `pkgLocked` alone). At kept floor with unpaid=0, − stays frozen.
4. **First paid + confirm:** when rem is exhausted, the next + opens `packageAssignPaidConfirm*` once per `code:regime` for the modal session; Cancel leaves headcount unchanged. Already unpaid draft/pending or restoring a pending cut skips the ask.
5. Units: `package-assign-lane-trash` (`lanePlusDisabled` / `laneMinusDisabled` / `needsFirstPaidExtraConfirm`).

## Amendment 2026-12-02 — no fake stay length; no qty sessionStorage

1. **`staySeatMax`:** UI starts at **0** and uses `resolveStaySeatMax(payload)` (missing/invalid → 0). Do **not** invent a default of 40 working days before load — that unlocked false `+` headroom.
2. **sessionStorage:** package/extra **qty** draft is **not** restored on open/F5. Open wipes legacy `…:package-assign-draft:` / `…:v2:` keys. Draft lives in React memory for the open modal only; Saxla success / Cancel / clean close clear storage. Failed Saxla keeps in-memory draft for retry without writing storage.
3. **One + refuse:** `canAddOneStaySeat` / modal `refuseNoStayRoom` for package bump, leftover, extras, form, fill-all, catalog open, and **Əvəz et** submit/select — same stay-tail math for bath and physio (no SKU branch).
4. Units: `stay-seat-usage` (`resolveStaySeatMax`, `canAddOneStaySeat`, pre-load 0, overflow sticky soft +1, hard `maxStayGoalQty` without soft checkout; card ceiling `maxEditableStayGoalQty` — amendment 2026-12-04).

## Amendment 2026-12-02 — assign polish + stay/bath honesty

1. **No order-hint banner:** Saxla add-order № badge stays; do not show `saxlaLineOrderHint` above cards (it jumped the list on +).
2. **Omit day-block on assign UI:** cards, stay-grid subtitle, and cell tooltips use `omitDayBlock` / `stripAssignParamNoise` (guest print already omitted).
3. **Catalog locale names:** assign board prefers `loadCatalogDisplayNameMap` over template/snapshot Cyrillic; az falls back to Latin legacy/EN before RU.
4. **Weekday row:** stay grid (+ aligned load matrix) shows short weekday under day numbers (`stayWeekdayShort`).
5. **Saxla day-series:** stamp `physioFields.restYmds` from mode rest; treat checkout civil day as non-working for plan (no auto plant on departure morning).
