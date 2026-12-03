# Clinic — extra procedure route

## Status

Accepted, 2026-10-22. Amended 2026-10-25: plan-before-pay seats a real cabin. Amended 2026-10-27: day-end also closes overdue and unseated-before-today unpaid extras; extra-tickets show full `DD.MM.YYYY HH:mm`. Amended 2026-10-30: OPEN (`schedulingMode`) under `PLAN_BEFORE_PAY` pins day-buckets across the stay (no cabin); Pay keeps those pins — see [clinic-open-attendance.md](./clinic-open-attendance.md). Amended 2026-10-30: `/reception/extra-tickets` asks for a room or a name and does not cut the clinic to the earliest 200; a procedure dated before today (Asia/Baku) stays off that screen. Amended 2026-11-27: `PLAN_BEFORE_PAY` creates FIXED/OPEN extras as `PROPOSED` until seat/pin; Plan/print show FIXED unpaid only with a cabin (OPEN day-pin may have none); unseated unpaid and mid-seat `PROPOSED` hold the guest day for same_day like package drafts; a seat miss or leftover without cabin is hard-deleted (checkout-morning hold unchanged); reception cancel of never-seated unpaid is hard delete, not `CANCELLED`/`reception_unpaid_cancel`. Amended 2026-11-27 (second pass): mid-seat `PROPOSED` without cabin (not checkout-morning hold) is age-purged (~90s) on prescribe / pending list / due desk, hard-deleted at day-end when `createdAt` is before today, and hard-deleted on episode checkout; `/reception/extra-tickets` due scope lists only seated/day-pinned `PENDING_PAY` (plus unpaid `SCHEDULED` repair residuals) — never raw `PROPOSED`. Amended 2026-11-30: Extra tickets filter chrome aligned with `/lab-orders` (room → search → scope → dateFrom/dateTo always on → origin); on `due`, empty dates = live desk and both dates narrow that window (one-sided dates → `needsDates`, not a silent live desk); lab/diag lists hint that unpaid priced rows stay on Extra tickets until `settledAt`.

## Context

A doctor can prescribe a paid extra (`ProcedureOrder` `PENDING_PAY`, `inPackage = false`). The default route seats it immediately and keeps it unpaid. Payment or hotel-folio confirmation opens nurse check-in on that same cabin (`payAndScheduleExtras`). Check-in and QR stay closed until the ticket.

Nafta wants each paid extra planned on its own day and cabin before payment. Doctor and reception see the payment mark. The nurse sees the row with a red unpaid block and cannot check in. Hide-until-pay stays available.

## Decision

One org setting on `Tenant.extraProcedureRoute`:

| Value | Plan and guest print | Cabin | Nurse |
|---|---|---|---|
| `PLAN_BEFORE_PAY` (default) | Real date, time, and room after seat/pin — FIXED unpaid needs a cabin on Plan; OPEN day-pin may have no cabin. Mid-seat `PROPOSED` and unseated FIXED placeholders stay off Plan. `SHOW_ON_PLAN` is this value under the old name. | FIXED: cabin held until pay/cancel/day end/checkout. OPEN: day-bucket held (no cabin) until pay then nurse seat. Seat miss → hard delete (no today-placeholder pile). | Visible when seated (FIXED) or day-pinned OPEN after pay. Check-in and QR stay closed while `PENDING_PAY`. Red block **Ödəniş edilməyib** when a cabin is held |
| `HOLD_UNTIL_PAY` | Hidden | Not held. Planner runs after pay or folio | Hidden until the ticket |

Payment of a seated row does not search for a new slot. A batch pays the ticked rows. The cheque screen loads only after a room or a name, includes every matching unpaid extra from today forward, and does not show a procedure whose time is already before today. Cancelling one unpaid row: never-seated (no cabin) is hard-deleted; a seated unpaid row soft-cancels (`reception_unpaid_cancel`) and frees the cabin. Cancelling one line of a printed multi-line cheque reverses only that amount and prints a three-copy storno. The other lines stay paid.

Unseated unpaid extras (`PENDING_PAY` without cabin) and extras still `PROPOSED` count toward same_day the same way package `PROPOSED` already did, so a second Save cannot stack another session of that code on a day that already holds one. Abandoned mid-seat `PROPOSED` rows (no cabin, not checkout-morning hold) are hard-deleted after a short age gate, at day end when created before today, and on checkout — they must not linger as stay/same_day burn or appear on the cheque desk.

At clinic day end (`POST /api/cron/procedure-no-show-sweep`, after the no-show pass and only after tenant `dayEndHour` on the Baku calendar day), unpaid extras become `UNPAID_MISSED` in three passes (cabin freed when held; no folio charge, no bonus, no package quota):

1. **Today seated** — `resourceId` set and `scheduledAt` on today (`cancelReason` `unpaid_missed`).
2. **Overdue** — any `PENDING_PAY` with `scheduledAt` before today, seated or not (`unpaid_missed_overdue`).
3. **Unseated before today** — `resourceId` null and `createdAt` before today (`unpaid_missed_unseated`). `scheduledAt` is required on `ProcedureOrder`; the cheque list shows `—` when there is no cabin. Same-day unseated rows wait until the next evening or checkout.

A FIXED extra is seated only through the day before checkout, the same edge as the package planner. The checkout morning is only the existing consent dialog. The guest procedure sheet drops any row after the checkout calendar day. Other future-dated seated rows stay until day end or checkout. Checkout / guest departed / walk-in episode close still closes **every** remaining unpaid extra on that episode (`unpaid_checkout`), including unseated — no `resourceId` filter. This is not `NO_SHOW`. Ops one-shot: `era-clinic/scripts/ops/purge-stale-pending-extras.mjs` (dry-run default; `--apply`).

The same day-end cron also cancels unpaid non-package `LabOrder` rows (`ORDERED`, `settledAt` null, `createdAt` before today, `cancelReason` `unpaid_missed`) and `Visit` rows (`IN_PROGRESS`, no package line → `CANCELLED`). Checkout, guest departed, and walk-in episode close cancel those rows for the episode (`unpaid_checkout` on the lab). Collected labs stay. The extra-tickets desk (every scope) lists only rows whose clinical episode is still `OPEN` — checked-out / closed courses stay off the desk.

## Amendment 2026-11-30 — shared open-guest list chrome

`/reception/extra-tickets`, `/lab-orders?lane=lab`, and `/lab-orders?lane=diagnostic` keep separate jobs (cash desk vs clinical journal) but share filter order and always-visible date pickers. Extra-tickets no longer hide dates behind a non-`due` scope. On `due`, empty = live desk; both dates narrow; a single date asks for the other (`needsDates`). Lab/diag UI points unpaid priced orders at Extra tickets until pay.

Package lines and `XFER-` leftovers are not this setting. A paid extra that belongs to a package block shares that block's daily cap and does not burn quota. Money routing is unchanged: in-house with a reservation posts to the hotel folio; walk-in stays `PENDING_PAY` until the hotel accepts payment (`SettlementPendingCharge` with `revenueCode` from `revenueCodeForServiceLine`). A rejected charge does not seat an unseated row.

The print-language dialog uses three radio chips (Azerbaijani, Russian, English). The selected language still opens the print URL with `lang` and `autoprint=1`.

## Consequences

Admin → Settings saves the route. Existing `SHOW_ON_PLAN` rows read as plan-before-pay. HOT-06 and CLI-57 stay SCREEN, not SHIPPED. The nurse board lists a seated `PENDING_PAY` row and does not check it in.
