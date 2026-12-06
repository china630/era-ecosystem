# ADR: Clinic procedure day-ops (reception matrix + nurse attendance)

## Status

Accepted — 2026-07-14  
Amended 2026-07-18 (check-in auto-completes short procedures) — **superseded**  
Amended 2026-07-19 (atomic check-in → `CHECKED_IN`; auto-complete by `endsAt`; NO_SHOW burns quota)  
Amended 2026-08-21 — turnover vs patient rest: [clinic-scheduling-time-layers.md](./clinic-scheduling-time-layers.md)

Related: [sanatorium-vnext.md](./sanatorium-vnext.md) · [clinic-product-lines-and-presets.md](./clinic-product-lines-and-presets.md) · [clinic-multi-resource-scheduling.md](./clinic-multi-resource-scheduling.md) · [clinic-scheduling-time-layers.md](./clinic-scheduling-time-layers.md) · [clinic-open-attendance.md](./clinic-open-attendance.md) · [satellite-mutation-audit.md](./satellite-mutation-audit.md)

Amended 2026-10-28 — OPEN day-buckets and SAME_DAY check-in window: see [clinic-open-attendance.md](./clinic-open-attendance.md) (CLI-62).  
Amended 2026-10-29 — optional reception check-in from resource matrix (`receptionProcedureCheckIn`, Nafta default on); matrix bars drop inline move/cancel (modal only); nurse board ages `PENDING_PAY` into Late after deadline like `SCHEDULED`.  
Amended 2026-11-26 — plan vs actual occupancy: auto-complete waits on `actualEndsAt` after check-in; see [clinic-open-attendance.md](./clinic-open-attendance.md).  
Amended 2026-11-27 — check-in asserts cabin free **before** writing `actual_*`/bookings; `RESOURCE_BUSY` returns blocking guest + end; failed check-in leaves no residue; FIXED does **not** fall through to another cabin.  
Amended 2026-12-02 — platform SuperAdmin **A check-in** on `/sanatorium/resources` (`POST …/admin-plan-check-in`): fact = plan (`actualStartsAt`/`actualEndsAt` ← scheduled window); `checkedInAt` = wall clock; no check-in window / no rebase to now; requires seated cabin; past plan end → complete after check-in; audit `PROCEDURE_ADMIN_PLAN_CHECK_IN` / reason `SA_PLAN_FACT_CHECK_IN`. Ordinary Check-in unchanged.  
Amended 2026-12-03 — hotel checkout / guest departed / stay close (`closeEpisodes`): past + **today** (Asia/Baku) unattended **FIXED** `SCHEDULED` → `NO_SHOW` (keeps `ResourceBooking` / matrix bar); **OPEN** day-buckets cancel (no auto-NO_SHOW burn, same as EOD sweep); **future** `SCHEDULED` and `PROPOSED` / `PENDING_PAY` → `CANCELLED` (occupancy cleared). Prevents early daytime checkout from erasing today’s no-show evidence before EOD sweep. EOD cron still covers overnight stays; self-timer wiring is separate ops.  
Amended 2026-12-04 — `/sanatorium/resources` must **not** clear a bar solely because `ClinicalEpisode.status === CLOSED`. `getResourceDayMatrix` uses `resourceMatrixSlotGone` (hide `CANCELLED` / `UNPAID_MISSED` / `PROPOSED` only). Stay close keeps `roomNumber` on the episode so NO_SHOW/COMPLETED bars still show the room (live sanatorium list is OPEN-only).  
Amended 2026-12-04 (evening) — EOD no-show cron / in-process timer at **00:30 Asia/Baku** closes the **previous** civil day (`resolveNoShowSweepYmd`); unpaid extras use the same ymd. Matrix calendar honors `?locale=` via `loadCatalogDisplayNameMap` (no Cyrillic snapshot on az). Platform SuperAdmin `POST /api/admin/procedure-day-close` (`yesterday` / `today` / `backfill_past` / `both`, optional `dryRun`) on session org — Settings panel.  
Amended 2026-12-04 (night) — Tenant `noShowNightSweepEnabled` (**default false**). In-process night timer + HTTP `procedure-no-show-sweep` skip the org until Settings → **Cron / night jobs** turns it on. Manual SA day-close ignores the flag.  
Amended 2026-12-04 (late) — Tenant `noShowNightSweepHour` (0–23, **default 0** → HH:30 Asia/Baku). In-process timer ticks every `:30`; each org runs only when wall hour matches (`hour_mismatch` otherwise). HTTP cron still gated by enabled flag only (no hour filter).  
Amended 2026-12-05 — Matrix modal **second row** Platform SuperAdmin actions (separate colours): **A check-in** (existing); **A NO_SHOW** `POST …/admin-no-show` (FIXED + seated only; OPEN refused; audit `PROCEDURE_ADMIN_NO_SHOW` / `SA_ADMIN_NO_SHOW`); **A Restore** `POST …/admin-restore` (`CHECKED_IN` \| `NO_SHOW` → `SCHEDULED`; `COMPLETED` refused v1; quota resync; folio no-show penalty left with `folioPenaltyLeft`; audit `PROCEDURE_ADMIN_RESTORE` / `SA_ADMIN_RESTORE`); **A-Pay** UI stub only (money path deferred — virtual folio / walk-in settlement TBD). Ordinary reception Check-in / Cancel / Move stay on the first row.  
Amended 2026-12-05 (night) — Platform SuperAdmin **past attend** `POST …/admin-past-attend` `{ outcome: WAS | WAS_NOT }`: refuses while ordinary check-in window is open. **WAS** on OPEN → day-fact `COMPLETED` without cabin (`SA_OPEN_DAY_ATTENDED`); FIXED seated → existing A check-in. **WAS_NOT** on OPEN → `CANCELLED` + `SA_OPEN_MISSED` (no FIXED NO_SHOW burn); FIXED seated → A NO_SHOW. Surfaces: nurse Late cards, nurse **list** actions column, matrix modal for OPEN when window closed. Nurse SA staff filter: no DEMO banner; one-line SEARCHABLE autocomplete (staff ∪ procedure names). Nafta **Ozonterapiya** (`SVC-OZONTERAPIYA`) catalog + ops migrate → `openAttendance` / OPEN day-buckets.

## Context

Nafta sanatorium day operations mixed two concerns:

1. **Who orchestrates the day schedule** (move/cancel/fill liberated slots, walk-in).
2. **Who proves the guest attended** a procedure so disputes are not paper-only.

The 2026-07-18 amendment treated short cabin procedures as “check-in = complete”. That was wrong for longer sessions (40 min): marking `COMPLETED` at start lied about delivery time and confused nurse UX. Occupancy is held by allocation intervals. `CANCELLED` frees the slot on every cancel path: the order status changes and both `ResourceBooking` and `ProcedureAllocation` are removed. `NO_SHOW` frees availability but keeps the matrix bar as proof. The matrix does not paint a `CANCELLED` booking.

## Decision

### Roles

| Actor | Owns |
|-------|------|
| **RECEPTION** | Day inventory: resource×time matrix, reschedule, cancel, assign walk-in into free slots. Optional matrix check-in when `Tenant.receptionProcedureCheckIn` is on (Nafta default **on**) — same window rules as nurse (`STRICT` / `SAME_DAY` / OPEN). |
| **NURSE** | Attendance: one click check-in when the window is open → `CHECKED_IN`. No-show is the day sweep, not a nurse button |
| **DOCTOR / CLINIC_ADMIN** | Check-in **override** with reason (supervisor path); medical program composition unchanged |
| **Platform SuperAdmin** | Matrix **second-row** A-actions: **A check-in** (`admin-plan-check-in`, fact = plan, FIXED); **A NO_SHOW** (`admin-no-show`, FIXED seated); **Was / Was not** (`admin-past-attend`, OPEN past / closed window — also nurse Late + list); **A Restore** (`admin-restore` → `SCHEDULED`); **A-Pay** UI stub (not wired). Does not rebase cabin to now on A check-in |

Nurse does **not** orchestrate the matrix. Reception marks check-in from the matrix modal only when the tenant setting allows it (help desk / cutover); nurse board remains the primary attendance surface.

### Status machine (`ProcedureOrderStatus`)

```text
SCHEDULED
  ├─(nurse QR / MANUAL / supervised override)→ CHECKED_IN
  │     └─(auto when endsAt passed; lazy + cron)→ COMPLETED
  ├─(nurse or EOD / autoNoShowAfterMin sweep)→ NO_SHOW   ← burns quota + may charge
  └─(reception)→ CANCELLED

CHECKED_IN
  └─(reception correction / mis-check-in)→ CANCELLED   ← quota NOT burned
```

### Status accounting

| Status | Quota / payment | Nurse bonus |
|--------|-----------------|-------------|
| `CHECKED_IN` | −1 committed (decrement runs at auto-complete) | +1 |
| `COMPLETED` | −1 quota (or −1 paid procedure / folio charge) | +1 |
| `NO_SHOW` | −1 quota + penalty charge for paid / over-quota | none |
| `CANCELLED` | untouched | none |

- Planner never schedules above `quotaTotal`. Over-quota only via conscious reception add → tenant `procedureOverQuotaPolicy` default **`CHARGE_FOLIO`**.
- Nurse path has **no** over-quota branch: check-in is unconditional once the order is `SCHEDULED`.
- Nurse bonus formula: `checkedInAt != null AND status IN (CHECKED_IN, COMPLETED)` (`qualifiesForNurseBonus`).

### Happy path

1. Guest arrives → nurse check-in → `CHECKED_IN` (`checkedInAt` set). Plan clock stays on `scheduledAt`/`endsAt`; factual cabin window is `actualStartsAt`/`actualEndsAt` (bookings/allocations follow the fact). Resource stays occupied for that factual window.
2. When **`actualEndsAt`** passes (fallback: plan `endsAt`) → system auto-completes → `COMPLETED` (billing, quota decrement, stock write-off, `clinic.procedure.completed` event).
3. Never arrived by EOD (or `autoNoShowAfterMin`) → `NO_SHOW` (quota burn + folio penalty when applicable; no stock write-off).

Manual `POST …/complete` remains only as admin/fallback for stuck `CHECKED_IN` rows (e.g. `BLOCK` over-quota policy edge).

### Anti-fraud / check-in channels

`ProcedureCheckInChannel`: `QR` | `OVERRIDE` | `MANUAL`

1. **QR** (default when `Tenant.checkInRequiresQr = true`): live guest QR must match `patientRefId`.
2. **MANUAL** (when `checkInRequiresQr = false`): nurse one-click without QR.
3. **OVERRIDE:** `overrideReason` required; `DOCTOR` / clinic admin; audited.
4. **Unified time window (all channels):** `scheduledAt − graceBefore` … `endsAt`. Optional grace to `endsAt + resourceGap` **only when the next turnover slot on the resource is free** (no active booking overlapping `(endsAt, endsAt+gap]`). `resourceGap` is the occupying procedure’s `ProcedureType.resourceGapMinutes` ([time layers](./clinic-scheduling-time-layers.md)). If the next slot is occupied, hard stop at `endsAt` — late guests are **rescheduled by reception** (never slide the rest of the day).
5. **Resource occupancy:** at most `capacity` concurrent occupying orders per `resourceId` (`CHECKED_IN`, plus in-flight `SCHEDULED` that already stamped `actual_*`). Check-in asserts free **before** writing fact occupancy; on failure it clears any residue. Busy response names the guest and factual end. FIXED stays on the plan cabin (wait if busy) — no auto-move to another cabin.
6. Audit: `checkedInAt/By`, `checkInChannel`, `completedAt/By`, `noShowAt/By`, `cancelledAt/By`, `cancelReason`, `manuallyAdjusted`.

Nurse board shows **Check-in** only on a today row whose window is open (no disabled control). Past-deadline `SCHEDULED` and `NO_SHOW` share the Late column. On today's live board, `NO_SHOW` stays there until `dayEndHour`, then drops off. Status stays `SCHEDULED` until the EOD sweep. Another selected date still lists that day's no-shows in Late.

### NO_SHOW and matrix evidence

- EOD / `autoNoShowAfterMin` sweep marks `SCHEDULED` → `NO_SHOW` for the **current Asia/Baku day only** (does not backfill history).
- Hotel stay close (checkout / guest departed / walk-in close that uses `closeEpisodes`): leftover **FIXED** `SCHEDULED` with `scheduledAt` before tomorrow’s Baku midnight → `NO_SHOW` (same keep-booking rule); **OPEN** day-buckets, later days, and unpaid drafts → `CANCELLED`.
- `NO_SHOW` **keeps** `ResourceBooking` so the resource matrix still shows the bar (proof the guest was booked and did not attend). Availability already ignores `NO_SHOW` via status filter — relevant only for historical viewing after day close.
- Matrix overlay must not treat episode `CLOSED` as “gone”: after checkout the course is CLOSED while `NO_SHOW`/`COMPLETED` bars remain painted (`resourceMatrixSlotGone`).

### Cron / lazy catch-up

| Endpoint | Action |
|----------|--------|
| `POST /api/cron/procedure-auto-complete` | `CHECKED_IN` with `actualEndsAt` (else plan `endsAt`) `< now` → `COMPLETED` |
| `POST /api/cron/procedure-no-show-sweep` | stale FIXED `SCHEDULED` → `NO_SHOW` for the resolved civil day (before `dayStartHour` / configured HH:30 timer → **yesterday**; else today), then unpaid extras → `UNPAID_MISSED` for that ymd (see ADR clinic-extra-procedure-route). In-process timer ticks `:30` Asia/Baku; org hour = `noShowNightSweepHour` (default 0). **Requires** tenant `noShowNightSweepEnabled` (default off) — else per-org `night_sweep_disabled`. |
| `POST /api/admin/procedure-day-close` | Platform SuperAdmin; session org; `mode` yesterday\|today\|backfill_past\|both + optional `dryRun` |
| `POST /api/cron/episode-walkin-close` | idle `WALK_IN`+`OPEN` → `CLOSED` (CLI-55) |
| `GET /api/procedures` (nurse board) | lazy `autoCompleteElapsedCheckedIn` before list |

Auth: `Authorization: Bearer PLATFORM_CRON_SECRET` (same pattern as other clinic crons).
Path→module: `CLINIC_MODULE_BY_ROUTE` in satellite-kit (`/api/cron/episode-walkin-close` → `clinic_inpatient`).

Tenant flags: `checkInRequiresQr` (default true), `autoNoShowAfterMin` (nullable = EOD-only), `noShowNightSweepEnabled` (default false), `noShowNightSweepHour` (0–23, default 0 → 00:30).

### Inventory UX (reception)

Hotel room-plan analogy (Location **projection** of multi-resource SoR — see [clinic-multi-resource-scheduling.md](./clinic-multi-resource-scheduling.md)):

- Rows = **Resource** (cabinet / device); STAFF allocation shown as payload fields, not a second matrix yet.
- Columns = time slots (`schedulingSlotMinutes`).
- Exhausted capacity (cabin **or** HARD staff) → slot **blocked** / omitted from “available” pickers.
- Compatibility / lunch / same-procedure-day rules filter availability the same way as the planner.
- **Turnover gap:** consecutive procedures on the same **resource** keep a minimum break after occupancy (`ProcedureType.resourceGapMinutes`, default **5 min**; **0** allowed). This is **not** the guest’s rest between their own procedures (`patientRestMinutes` / WO `PatientGapMin`). Enforced via occupying-tail in `countResourceAllocations` across planner, availability, and reschedule. Occupies `[startsAt, endsAt + resourceGap of that order)`. See [clinic-scheduling-time-layers.md](./clinic-scheduling-time-layers.md).
- **Slot-aligned duration:** `ProcedureType.durationMin` must be a multiple of `schedulingSlotMinutes` (admin create/update rejects otherwise). Placements always round duration **up** via `alignDurationToSlotMinutes`, so ends land on the same :00/:05/:10 grid as starts.
- **Matrix default date:** open **today** (Asia/Baku), even when closed (Sunday) — show empty matrix + closed-day hint; do not silently jump to the next weekday.
- **Time horizon filters** (`rest` / `+1h` / `+3h`): always anchor to wall-clock (now − 5 min, floored to slot grid), including when viewing another calendar day.
- **Lunch boundary:** a procedure must finish **before** lunch (`lunchStartHour`) or start **after** it (`avoidLunchOverlap`); windows never straddle 13:00–14:00. `afterLunchAllowed=false` types that would overlap are pushed to the next working morning.
- **End of day:** a small overrun past `dayEndHour` is tolerated (≤ 10 min); later placements are dropped by the demo loader and not offered by availability.
- Drag-and-drop is on the **shared matrix** (by `procedureOrderId`), not on a single-patient list. Slot picker without DnD remains supported.
- Planner remains the happy path; matrix edits are exception/fill (marked `manuallyAdjusted`).
- **Fullscreen board:** `/sanatorium/resources` may open the matrix in a viewport overlay (filters + board, Esc to exit) for reception wall / large monitors.

### Sanatorium courses list (`/sanatorium`)

- Label in nav/UI: **Sanatorium procedures** (not “episodes”) — domain entity remains `ClinicalEpisode`.
- Canonical list UX: `EraListFilterBar` + data table; row actions open **treatment chart** / **day procedures** / **patient card** modals (no duplicate Home / Resource calendar header buttons — sidebar owns navigation).
- Walk-in create: demographics modal — name, FIN/passport (required one of), phone, **sex M/F required (empty default)**, birth date via **`DatePicker`**, nationality, program from `ProgramTemplate` list.
- Commercial procedure names for ops/admin screens resolve via `ServiceCatalogCache.descriptionAz|Ru|En` + `localizedCatalogDescription` (Finance sync is SoR; `ProcedureType.name` is fallback only). EN names for Nafta procedures are seeded from `procedure-en-names.json` (standard physiotherapy / spa terminology). Matrix, nurse list, catalog admin, and day-summary resolve live by `procedureCode` + UI locale.

### Nurse board (`/nurse`)

Four columns when the board itself is about 1000px wide, and always inside the fullscreen overlay (Esc or close): **Queue** (today's slots whose window has not closed, soonest first; Check-in only on the row whose window is open, one tap, held while the request is in flight), **In progress** (`CHECKED_IN`), **Late** (window passed and still `SCHEDULED`, plus `NO_SHOW`), **Done** (`COMPLETED`). There is no second list above the columns. On the live board (selected date is today in Asia/Baku) `NO_SHOW` leaves Late after `dayEndHour`. Opening another date keeps that day's no-shows in Late and does not offer Check-in. The list reloads every 30s while today is selected so the Check-in button appears when the window opens. Nothing sits above the columns: no agenda, no day-status line, no lifecycle paragraph. Column titles have no extra hint line. No status dropdown and no overdue-only filter. Mine / All stays on the page; a desk login opens Mine. Fullscreen hides those filters and stretches the four columns to the bottom of the overlay. The selected date stays in the overlay header. Cards are a column: name (no patient-card link), procedure name, time, cabin; the status chip and the info control sit in a stack on the right. The info modal is `ModalShell` (body area, sites, physio settings, doctor note). `GET /api/procedures` includes `sites` and a localized `instruction`. No nurse No-show button. Completion stays automatic. The QR panel is not on this board; manual check-in posts without a token.

### APIs (clinic)

| Method | Path | Role |
|--------|------|------|
| POST | `/api/nurse/qr-scan` | NURSE (+ DOCTOR) — resolve guest + today's orders |
| POST | `/api/procedures/[id]/check-in` | NURSE (+ override actors); reception with `source=matrix` when `receptionProcedureCheckIn` — atomic → `CHECKED_IN` |
| POST | `/api/procedures/[id]/complete` | NURSE — stuck-row fallback only |
| POST | `/api/procedures/[id]/no-show` | NURSE — burns quota + may charge |
| PATCH | `/api/procedures/[id]/reschedule` | **RECEPTION** (+ admin) |
| POST | `/api/procedures/[id]/cancel` | **RECEPTION** (+ admin) |
| GET | `/api/sanatorium/resources/calendar` | RECEPTION/NURSE/DOCTOR — matrix incl. status; `?locale=` catalog display names |
| GET | `/api/sanatorium/resources/available-slots` | RECEPTION — free slots for assign/move |
| POST | `/api/cron/procedure-auto-complete` | cron secret |
| POST | `/api/cron/procedure-no-show-sweep` | cron secret (configured HH:30 Baku → previous civil day) |
| POST | `/api/admin/procedure-day-close` | Platform SuperAdmin — manual yesterday/today/backfill (+ dryRun) |

Legacy `POST …/start` remains an alias of check-in.

## Consequences

- Ops UAT covers attendance via audit fields; nurse board verifies MANUAL/QR check-in and auto-complete.
- Event `clinic.procedure.completed` fires at **auto-complete time** (`actualEndsAt`, else plan `endsAt`), not at check-in.
- Seeds/UI use `CHECKED_IN` as “in progress”, not “stuck”.

## Out of scope

Guest self-scan of cabin QR; biometrics; wellness preset; HL7/NBC; separate Void-check-in product action (reception cancel from `CHECKED_IN` is the correction path).
