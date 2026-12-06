# ADR: Transfer + tour stay lifecycle

**Status:** Accepted — implementing  
**Date:** 2026-11-11  
**Updated:** 2026-12-05  
**Scope:** `era-hotel-pms` `TransferOrder` trip header + passenger manifest and `TourBooking`  
**SKU:** `hotel_transfers` · Coverage HOT-XFER-01 / HOT-TOUR-01  

Related: [hotel-guest-tours.md](./hotel-guest-tours.md) · early-checkout unused nights

## Context

Transfers are no longer honest when modeled as one stay-only row. Hotel ops need one booked trip to cover one person, one family in one room, or one group across multiple rooms. The board, driver sheet, reservation chips, checkout hooks, and folio routing must stay consistent when part of that passenger set changes. Room number is already live via `reservation.room` (no denorm), so manifests always resolve the current room at read time.

**2026-12-05 addendum:** The rules below now apply to a trip header plus passenger manifest, not to one stay-linked transfer row. Where older wording says "stay-linked transfer", read it as "one `TransferOrder` trip header with passenger rows". This addendum is the current truth for HOT-XFER-01.

## Decision

### D1 — Open sets

- Transfer open: `BOOKED` | `CONFIRMED`
- Tour open seat (auto): `RESERVED` only (boarding-first; nothing on folio yet)
- `DONE` / boarded (`CHARGED`|`PAID`|`ON_CITY_LEDGER`) / `CANCELLED` are not auto-shifted

### D2 — Stay cancel / no-show

Auto-cancel all open transfers (`cancelTransfer`) and all stay `RESERVED` tour bookings. No UI confirm. Restore stay does **not** revive them.

### D3 — Date amend (transfers)

ASK: every open transfer needs `SHIFT` | `KEEP` | `CANCEL` before dates save (`409 TRANSFER_DATE_PENDING` if missing).  
Suggested SHIFT: IN → new check-in day, OUT → new check-out day; keep Baku wall-clock time.  
Tours on date amend: no auto reschedule; auto-cancel `RESERVED` seats whose departure day (Baku) is **≥** the new check-out day (same cut as D5).

### D4 — Early checkout — outbound transfer (option C)

Open `OUT` transfers require per-order `SHIFT` | `CANCEL` | `LEAVE` in checkout body (`409 TRANSFER_OUT_PENDING`).  
SHIFT → new departure day (= today Baku) + prior time. LEAVE keeps the order (board may warn).

### D5 — Early checkout — tours

Auto-cancel `RESERVED` tour bookings whose departure calendar date (Baku) is **≥** the new checkout day. Boarded rows untouched. Keeps roster headcount honest.

### D6 — Room / door move

No write on transfer/tour rows. Print, roster, and driver sheet always read `reservation.room.roomNumber`.

### D7 — Fleet after SHIFT

Re-check vehicle slot; on conflict clear `vehicleId` and set status `BOOKED`.

### D8 — Undo early checkout

If OUT was SHIFT, restore prior `pickupAt` / vehicle from checkout audit snapshot. Cancelled tour RESERVED seats are not restored.

## Consequences

- Services: `stay-mobility-sync.service.ts`; hooks in cancel, checkout, `patchReservationFull`
- Nest: stay preview/apply + checkout/full body fields
- UI: checkout OUT decisions; date-amend transfer modal; reservation card transfer/tour chips
- UAT §14 / §14b; COVERAGE notes; edition unchanged (`mvp`)

## 2026-12-05 transfer manifest clarifications

### Transfer shape

- `TransferOrder` remains the trip header
- passenger membership moves to `TransferOrderPassenger`
- one trip may carry one person, one family, or one group across multiple rooms
- one stay is the payer before completion; completion posts `TRANSFER` to that payer stay folio
- booking stores requested vehicle type; dispatch later assigns the concrete vehicle

### Lifecycle

- stay cancel / no-show removes only that stay's passenger rows; cancel the whole trip only when no active passengers remain
- date amend ASK remains whole-trip: `SHIFT` | `KEEP` | `CANCEL`
- early checkout ASK remains whole-trip: `SHIFT` | `CANCEL` | `LEAVE`
- `LEAVE` drops only the checked-out stay from passengers; if it was the last active passenger, cancel the trip

### Read models

- driver sheet groups by trip/flight and prints rooms + names from the passenger manifest
- FO reservations list renders transfer icons per affected guest, not once per stay
- room/door moves still resolve live room number from the reservation at read time
