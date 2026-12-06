# UAT smoke test — ERA Hotel PMS (Phase 1)






## SSO paths (platform entry � v1.0)

### Owner path (Orchestrator)
1. Login at Orchestrator web: `http://localhost:3000` ([QUARTET_UAT.md](../../docs/QUARTET_UAT.md)).
2. Home → industry tile → **Open** → satellite `/sso/callback` session.
3. Smoke: `node scripts/sso-launch-smoke.mjs` (`ERA_SSO_SHARED_SECRET` aligned).

### Ops path (local)
1. Use this app's `/login` and seed users in sections below.
2. Billing, team, register → Orchestrator only (no satellite `/register`).



Run after `docker compose up -d`, `npx prisma migrate deploy`, `npm run db:seed` (reference) or `npm run db:seed:demo` (FO wipe lab), `npm run dev`.

## Logins (seed)

| User | Password | Role |
|------|----------|------|
| admin | admin123 | Hotel_Admin |
| reception | reception123 | Receptionist |
| manager | manager123 | Manager |

Staff with non-latin `fullName` (Azerbaijani/Cyrillic): after login, FO API calls must not 500. Route handlers read login and full name from the session cookie (`getSatelliteSession`); middleware stamps only `x-user-id`, `x-user-role`, `x-era-organization-id`.

Agency directory (staff): `/settings` → agencies list and agency settlement (`/api/agencies/*`) load with the staff cookie only; the agency portal (`/agency`, `/api/agency/*`) still requires the agency cookie.

## 1. Auth & navigation

1. Open `/login`, sign in as `reception` / `reception123`.
2. Enter the 6-digit **ERA ID** (`orgNo`) on the login form or use `?org=104221` (from Control Plane → Super-admin → Organizations or Workforce → Login & access). The field is required unless the host already names the organization.
3. Confirm Chessboard loads; AppNav shows allowed links only.
4. **Clock (Asia/Baku):** FO availability / front-cash / HK date defaults and night-audit “today” use **Asia/Baku** civil day (`hotelDateKey` / `todayBakuYmd`), not UTC `toISOString().slice(0,10)`. Between 00:00–04:00 Baku the default date is already the new Baku day when Node `TZ=UTC`. **Exception — open hotel business day:** reservation list realized chips, FO Status default day, and `/fo/reservation-times` date defaults use `HotelProfile.currentBusinessDate` (ADR hotel-fo-business-day-checkin-out); wall `actual*` times stay factual. **UI labels:** front-cash transactions / folio-journal / agency-ledger timestamps use `bakuDateTimeDisplay` (browser TZ ignored). Civil dates on FO reservation lists, in-house, agency inbox, folio balances, night audit (banner and year-end), city-ledger statement, pending receipt, HK consumption, tours (including print), the guest list birth date, guest CRM, HK closed rooms and lost-and-found, allotment blocks, and the reservation card use `bakuDateDisplay` (`дд.мм.гггг`). DatePicker values stay `YYYY-MM-DD`. The executive cockpit date control is `DatePicker` (`дд.мм.гггг`, request `date=YYYY-MM-DD`). The occupancy forecast axis and peak are `дд.мм`; the forecast table is `дд.мм.гггг`. Channel inventory, HK roster, BAR calendar, and occupancy-grid headers are `дд.мм`.

## 1b. Room type availability (FO chain)

1. Open /availability — confirm Avl/Occ grid for date range.
2. Pick a type/date with Avl > 0 → **+ Reservation**.
3. On create card, Product shows sellable count; try dates with Avl = 0 → save blocked / message links to RTA.
4. Same stay dates: card «Kvota / satılan» must match the **worst** matrix cell for that type over `[check-in, check-out)` (not a civil-midnight extra checkout). A 12:00 Baku departure does not occupy the arrival night; a free door (e.g. 805 CLEAN) can still be unsellable if type Occ = quota.

## 2. Booking (PMS-01)

1. `/bookings/new` — create guest via **+ New guest**; enter FIN/passport in lookup fields → MDM link → verify guest row has `globalPersonId` and **no** local FIN/passport columns (DB).
2. `/guests` — open guest card; left panel shows **Ad / Ata adı / Soyad** (`firstName` / `middleName` / `lastName`); save composes `fullName` with patronymic; **Sex** catalog (M/F) writes `Guest.sex`; nationality Select stores ISO code (e.g. `KZ`, not collapsed to `OTHER` on MDM wire).
3. Guest card Details tab shows **masked** FIN/passport from MDM ops-profile; parent names (`parentFatherName` / `parentMotherName`) separate from patronymic; edit uses transient lookup only.
3a. **Passport MRZ (platform super-admin only):** guest-card scanner icon (and stay Guests ⋮ Scan) opens crop → OCR → confirm. Accepts photo or PDF (first page). Drag a box over the MRZ lines (a click-sized point does not enable Read); use the skew angle slider for crooked scans; vertical boxes also rotate for OCR. Staff without super-admin do not see the button. Shared passport number with a different name attaches that card and does **not** overwrite its name. Not SHIPPED until this step is signed (`HOT-MRZ-01` / `AC-HOT-MRZ`).
4. Re-save guest with empty middle name — MDM **does not** clear existing patronymic (fill-not-clear).
5. Create 3-night booking (room type + rate + dates).
6. Confirm reservation. Arrival day on the rack: guest name as arrival. Other days: rack tile is Reserved without the name; the room-plan bar still shows the stay.

## 3. Check-in & folio (PMS-03, FIN-01)

1. Assign room (INSPECTED/CLEAN), check-in. Check-in does not post the arrival night. Night audit posts that night.
2. `/folio/[reservationId]` — post charge (ROOM or FOOD). Card Folio tab: signed rose/sky ledger + date/time; Extra payment prefers open-debt articles (§27 1c).
3. Post cash payment 50 AZN on the article that owes. Card asks for a bank terminal. E-point, CL agency, and CL company are in the same list. Check-in does not post the arrival night; night audit does. Pricing grid shows tariff and actual. New guest card starts empty and stays open after save. Reservation list source column shows the real source and the default sort is room number. Folio chips are per guest. Delete a payment with a reason: it leaves the live folio, shows on Deleted, and on `/reports/payment-voids`.
4. As `manager` — void one charge (FIN-03). Delete a payment with a reason: it leaves the live folio, shows on the Deleted chip, and on `/reports/payment-voids`.
5. Pricing grid shows tariff and actual, with the tariff sum under the tariff column. New guest card starts empty and stays open after save. A new reservation starts with no primary guest. Reservation list source column shows the real source. Default sort is room number. Folio chips are per guest, with no primary star until one is set.

## 4. Outbound events (Stage 10)

1. Sign in as `admin`.
2. `/admin/integration` � all realtime channels ON; URL = mock-receiver.
3. Repeat charge/payment/void on folio.
4. Journal shows `FOLIO_*` rows (SENT or SKIPPED).
5. Toggle `chargePosted` OFF, post charge � status `SKIPPED`.

## 5. Check-out

1. Balance folio to zero, check-out.
2. Journal: `RESERVATION_COMPLETED`.

## 6. Cash & night audit (FIN-05, NA-01)

1. `/front-cash/desk` — a posting for the business date shows a row with an empty close time.
2. Run night audit — must fail while that row is open.
3. Close the row, run night audit — the button asks to confirm the business date being closed. Cancel does not run it. A second start while that run still holds the date lock is refused. Then steps list + COMPLETED.
4. Journal: `NIGHT_AUDIT_CLOSED`.

### 6b. Settlement hub (pending walk-in)

1. With Nafta org policy (`settlementHub=HOTEL_FRONT_CASH`): fb-pos walk-in ticket → **Send to reception**.
2. Ensure no OPEN `CashShift` (or close via `POST /api/cash/shifts?action=close`). `/front-cash/pending` — double-click receipt → receipt modal (qty / item / amount, no raw i18n keys); pay CASH → mock fiscal; **first pay ensure-opens** primary `CashShift`; fb ticket CLOSED via callback.
3. Clinic walk-in party / visit → pending basket row; pay at Front Cash without a manual “open shift” → visit/`settledAt` (or party) confirmed; second pay reuses the same OPEN shift.
4. Folio guest CASH/CARD with no OPEN shift also ensure-opens (same gate as pending).
5. Leave a pending row open → night audit **blocks** (default `pendingSettlementNaPolicy=BLOCK`); after pay → NA succeeds.

## 7. Channel (CH-01, CH-02)

1. `/channel` — **Channel mappings**: add channel (code + name); map room type → OTA room code; map rate plan → OTA rate code.
2. `/channel` — stop sell tomorrow (all types).
3. Try booking overlapping date — no availability.
4. Remove stop sell; log/resolve sync error.
5. Open reservation from room rack → `/reservations/{id}` full-page card with back link to `/`.

## 8. Master data (MD-01�04)

1. `/admin/master-data` � add room type, assign room type, add rate plan, add revenue code.

## 9. Room plan & occupancy (PMS-04, PMS-06)

Room plan UI (Wave C+ / EW palette):

- [ ] Room numbers stay in the **left column** while scrolling dates
- [ ] Bars show **blunt arrow tip** on the last night; **butt notch** on in-window starts; same-day turnover nests nose into butt
- [ ] Guest names sit **right of the butt** (not clipped into the V)
- [ ] Day-state colors match EW legend (reservation / expected arrival / in-house / expected departure / checkout / multiple / option)
- [ ] Date header: large day number + weekday under (weekends red)
- [ ] Arrow **stroke** = exclusive / shared male / shared female (not HK squares)
- [ ] OOO / OOS / repair doors are **absent** from the plan (HK owns dirty / OOO)
- [ ] Two guests on a door → both names on the bar; guest folio debt on the arrow nose
- [ ] Share rows use the **same vertical gutter** as exclusive stays; no painted overlay of overlapping share stays
- [ ] Hover a bar → tooltip with res no., guest, dates, agency, payment
- [ ] Table uses **full content width**; exclusive row ~36px; share door = N × 36px

1. `/room-plan` — extend +1 night on bar.
2. `/reports/occupancy/grid` — 30-day grid loads.

## 10. Housekeeping & medical

1. `/housekeeping` � complete task, set OOO.
2. `/medical` � alert + procedure to folio (Doctor login if needed).

## 12. SAN-PKG � medical package EOD (Stage 18)

1. Seed guest **Ali Mammadov** in-house on rate **MEDICAL** (room 201).
2. `/folio/[reservationId]` � no upfront ROOM bundle at check-in (medical defer).
3. `/operations` � close shifts, run night audit.
4. Folio shows package lines (ROOM 90 + TREATMENT 60 + BOARD 30) for business date.

## 13. PROC-SCHED (Stage 19)

1. `/procedures` � book MASSAGE for in-house guest (seed has BOOKED slot).
2. **Finish** included MASSAGE � audit note only, no extra MEDICAL charge.
3. Book **MUD** (not in package), finish � MEDICAL charge on folio.

## 14. TRANSFER (HOT-XFER-01)

1. `/transfers` — seed shows CONFIRMED IN transfer for **Ali Mammadov** (flight J2-812, VAN-01). Filter «with flight» shows the same board (`/transfers/airport` redirects here).
2. Book OUT transfer as a trip header with passenger manifest: one person, one family in one room, or one group across multiple rooms. Select passengers, payer stay, and booking-time vehicle type — status BOOKED.
3. Assign concrete vehicle at execution → Complete → `TRANSFER` charge on the payer stay folio; order status DONE.
4. Cancel DONE+charged → void when possible. Print driver sheet for the pickup date.
5. **Stay cancel / no-show** — open BOOKED/CONFIRMED transfers auto-cancel; reservation card chips clear.
6. **Date amend** — change check-in/out with open transfers → ASK modal (SHIFT/KEEP/CANCEL); save blocked until decided (`TRANSFER_DATE_PENDING`).
7. **Early check-out** — open OUT → checkout block SHIFT/CANCEL/LEAVE (`TRANSFER_OUT_PENDING` if missing). Room move → driver sheet/list show new room number without editing the transfer.
8. Card header — transfer chips (all open) + tour count; chip opens `/transfers?reservationId=`.

**2026-12-05 addendum:** Transfers are now tested as one trip header plus passenger manifest. Cover multi-room passenger selection, payer stay selection, booking-time vehicle type, dispatch-time concrete vehicle, and driver sheet rooms+names. Stay cancel/no-show removes only that stay's passengers and cancels the trip only when none remain. Date amend ASK remains whole-trip (`SHIFT`/`KEEP`/`CANCEL`). Early check-out ASK remains whole-trip (`SHIFT`/`CANCEL`/`LEAVE`), where `LEAVE` drops only the checked-out stay from passengers and cancels the trip if it was the last active passenger. FO reservations list must show cake per guest with DOB tooltip and transfer icon before each affected guest with pickup tooltip.

## 14b. TOURS (HOT-TOUR-01) — boarding-first default

Spec: [TOURS-NAFTA-OPS.md](./TOURS-NAFTA-OPS.md). SKU `hotel_transfers`. Policy: `/settings/policies#tours` default `CHARGE_ON_BOARDING`.

1. `/tours` — grid + **New departure** modal (DatePicker, optional template, vehicle). Primary = `+` only. Row Eye/Pencil icons; row click opens roster **modal** (no full-page detail).
2. Roster modal — add stay via autocomplete → **RESERVED** (no folio yet). Edit departure = Pencil → edit modal on the list.
3. Check «boarded» + **Board selected** / **Close boarding** (icon toolbar) → `TOUR` charge; status **CHARGED**. Unchecked RESERVED dropped on close (default). Toast shows boarded/dropped counts.
4. **Pay** (card icon) CASH/CARD/BANK → **PAID**. CARD requires BANK_POS. Alternate: folio settle. City-ledger-only → **ON_CITY_LEDGER**.
5. Cancel after CHARGED/PAID → void/refund.
6. Vehicle conflict with airport transfer window — API 409, UI `showApiError`. Departed icon disabled without vehicle.
7. `/tours/[id]/print` — **no sidebar/header** (bare print); letterhead when profile set; boarded + money columns. Re-print does not change data. `?autoprint=1` opens print dialog.
8. Confirm **no** extra row on `/front-cash/pending` for the tour.
9. Optional: switch policy to `CHARGE_ON_ADD` → add posts `TOUR` immediately (legacy).
10. Legacy `/tours/[id]` redirects to `/tours?roster=<id>`.
11. **Early check-out / stay cancel** — `RESERVED` seats on departures on/after new out (or all RESERVED on cancel) drop automatically; roster headcount falls. Boarded CHARGED/PAID untouched. Room move → manifest/roster show new room live.

## 15. BANQUET BEO / MICE (Stage 21 / HN-8 / H-BL-31)

1. `/banquets` as `manager` — seed shows DRAFT BEO for **NAFTANI-HALL**.
2. Open event detail `/banquets/{id}` — add **AV equipment** order line; tab **Staff** — add waiter assignment.
3. **Confirm** — hall blocked on POS calendar; package total on master/company folio; deposit posted if configured.
4. `/banquets/calendar` — resource booking visible for event date.
5. `cd era-fnb-pos && npm run dev` — open shift on outlet `BANQUET`.
6. `POST http://localhost:3200/api/tickets` with `{ "outletCode": "BANQUET", "beoId": "<event-id>", "guestName": "Corporate dinner" }`.
7. Add **extras** line only (base package already on PMS folio); `/banquets/reports/profitability` shows planned vs actual.

## 16. GL-BRIDGE (Stage 22 / NW-1 FIN-01)

1. `/admin/integration` � revenue ? GL mapping table (ROOM?601, FOOD?602, �).
2. `PUT /api/master/revenue-gl-mappings` with `{ "revenueCodeId", "glAccountCode" }`.
3. Run night audit on `/operations` � outbound journal shows `NIGHT_AUDIT_CLOSED` with mapped lines.
4. With `ERA_EVENT_GATEWAY_MODE=orchestrator` (the default), the finance worker posts one day document (`SATELLITE_HOTEL_NIGHT_AUDIT_CLOSED`, reference `hotel-na:{date}`): sku sale lines, including a zero-price housekeeping line from `/hk/consumption`, no-sku revenue lines, split tenders, and a recipe write-off. A good with no recipe is written off itself. Repeating that day does not post a second journal. A missing catalog sku, including price 0, leaves the document rejected in Finance; the hotel day still closes and the night-audit screen shows the warning. Post the same document from Finance `/reporting/hotel-day-documents` after the card or account is fixed. Reverse a closed housekeeping line from `/hk/consumption` onto the next open day. While `ElektrawebBridgePolicy.inboundEnabled`, the outbound log is `SKIPPED` and Finance has no posting.

## 17. INVOICE-AGENCY (Stage 23 / NW-2)

1. `/reports/invoices` � list fiscal documents; toggle **Integrate to accounting**.
2. Issue invoice from folio � row appears with status SENT.
3. `/reports/agency-ledger` � summary table: city ledger, cash paid, net amount per agency (PROC-21).

## 18. B2B SALES CONTRACTS (Stage 24 / NW-3 PROC-24 / H-BL-30)

1. `/distribution/contracts` — **New contract**: party type starts empty (no silent Agency default); pick Agency **or** Company, DERIVED/BASE rate plan, season, commission, optional external ref, notes (`textarea`). Saves as DRAFT. Row actions are **icons** (no overflow menu).
2. **Activate** (check icon) — confirm if no allotments. **Cancel** / **Expire** icons change status (`DRAFT→CANCELLED`, `ACTIVE→EXPIRED|CANCELLED`); no reopen in this edition. ACTIVE past `validTo` shows past-season hint (sell path still date-gated). Create-block icon hidden on EXPIRED/CANCELLED.
3. **Edit** — change notes/commission/externalRef; code stays locked. Expired/cancelled: notes + externalRef only.
4. **Allotments** (layers icon) — add STANDARD nightly quota (+ release days, hint: not enforced yet / SC-REL-01) inside the contract season; edit and delete work from the same modal. On EXPIRED/CANCELLED: read-only list (no add/edit/delete; API 400).
5. **Create block** (link icon) — opens `/distribution/allotment-blocks?contractId=` with season/agency prefilled; add multi-line hold → DEFINITE → Pickup.
6. `GET /api/admin/contracts/{id}?utilization=1` (pie icon) — utilization metrics after bookings. List also supports `?companyId=` / `?agencyId=` / `?status=`.
7. New reservation with `salesContractId` — contract rate plan applied; BAR allotment not offered when contract quota exhausted.
8. `/reports/agency-profitability` — contract-sourced revenue visible.
9. Legacy `/admin/contracts` and `/admin/contract-pricing` redirect to `/distribution/contracts`.
10. **Out of this UAT (Open debts ADR):** date-scoped minStay/CTA/CTD (SC-REST-01), deposit enforcement (SC-DEP-01), releaseDays engine (SC-REL-01) — fields hidden or hinted, not claimed.

## 19. CHANNEL stop-sell regression (NW-4 / PROC-23)

1. `/channel` � create stop-sell for room type + date; availability returns 0 for that type/range.
2. Delete stop-sell � availability restores.

## 11. FB-POS bridge (Stage 17 / SP3)

Requires `era-fnb-pos` on :3200 and matching `POS_BRIDGE_SECRET` on both apps.

1. Check in a guest to room **201** (or use seed in-house guest).
2. From host: `node scripts/test-pos-bridge.mjs` � in-house lookup + idempotent room-charge + shift status.
3. Start fb-pos: `cd era-fnb-pos && npm run dev` (set `HOTEL_PMS_URL=http://127.0.0.1:3000`).
4. `POST http://localhost:3200/api/shifts/open` with `{ "outletCode": "RESTAURANT" }`.
5. Create ticket + `POST .../fire` + mark KDS DONE; `PATCH` ticket with `roomNumber: "201"`.
6. `POST http://localhost:3200/api/tickets/{id}/room-charge` � expect **201** from PMS.
7. PMS folio for room 201 shows FOOD charge; `GET /api/pms/room-charges?externalTicketId={ticketId}` returns row.
8. `POST .../api/shifts/close` on fb-pos � night audit on `/operations` must **not** block on POS shift.

## 20. Platform notify + outbound (Wave B4)

1. Set `CONTROL_PLANE_URL`, `ERA_SATELLITE_ORGANIZATION_ID`, service token on hotel-pms.
2. Issue invoice from folio � guest with phone receives `hotel.invoice.issued` (best-effort WA).
3. `SATELLITE_HOTEL_INVOICE_ISSUED` reaches orchestrator; Finance creates draft invoice.
4. Outbound journal: post charge ? `FOLIO_CHARGE_POSTED` when enabled in `/admin/integration`.

## Quartet (Track A/B)

1. `node ../../scripts/quartet-smoke.mjs` � hotel health
2. `node scripts/test-pos-bridge.mjs` � �11 bridge regression
3. `/admin/integration` � platform subscription block visible when Orch configured
4. Folio invoice � hooks gated by entitlement (`runPlatformCommerceHooks`)

See [QUARTET_UAT.md](../../docs/QUARTET_UAT.md).

## 12. Wave B — Front Office parity (2026-06-01)

Prerequisite: `npx prisma migrate deploy` (includes `20260601120000_wave_b_full`).

1. Open `/` → click occupied/vacant room → **Reservation Card** opens.
2. **Pricing tab:** **Calculate daily prices** → grid of nights; **Charge all** → ROOM lines on folio (no duplicate for same night).
3. Create booking from list **Add** → card stays open after save (`onCreated`).
4. `/reports/reservations/notes` redirects to list with `?hasNotes=1`; **Edit** opens card Notes tab.
5. `/reports/inhouse-daily` — pick date, in-house + departures grids.
6. `/reports/end-of-day-logs` — after `/operations` night audit, runs listed.
7. `/channel` — availability matrix for date range.
8. `/hk/closed-rooms` — OOO/OOS rooms (not parity stub). Return to service is on the row.
9. `/guests` → open **Guest card** → Identity tab → add document.

## 13. Wave C — Front Office product (2026-06-01)

Prerequisite: `docker compose build --no-cache hotel-pms && docker compose up -d hotel-pms`; logs show `[migrate] database is up to date`. Hard refresh `http://localhost:3201` (Ctrl+F5).

### Navigation & Əsas
1. Core menu order: **Əsas** → Şahmatka → Plan → List → Group → In-house → EOD logs → Room changes → Daily inhouse → Operations.
2. No **FO with notes** in Core; no **New booking** in header.
3. `/bookings/new` redirects to `/?openReservation=1`.
4. `/executive` (manager/admin): seven KPI cards (occupancy %, in-house, arrivals/departures, revenue, AR, ADR, RevPAR).
5. Reports section: **Actual check-in/out times** → `/fo/reservation-times` (guest + agency filters; date range = check-in/out **business day**; time columns = wall `actual*`; newest actual CI first).

### Room rack & plan
6. Rack tile for the **filter date range** (From–To): guest + stay dates only for in-house or an arrival whose check-in falls in that interval (not a mid-stay CONFIRMED without check-in). Gender chip uses `normalizeShareGender` (EW `0` = male). Filter column and room grid scroll independently. Unassigned arrivals: compact room search + Assign (same type, assignable doors only).
7. Drag in-house / today's-arrival reservation to another **vacant** room → confirm → room updates (HK-03 enforced). A Reserved (assigned, not received) tile is not a drop target.
7a. In-house tile: HK cleanliness select is off (label only). RoomInfo cleanliness buttons are disabled. `PATCH /api/rooms/:id/status` with a new `hkCondition` returns 409 `OCCUPIED_HK_LOCKED`. HK visit V/VC/OK on `/hk/mobile` can still set CLEAN.
8. `/room-plan`: **Grouping** and **Period** dropdowns (14/21/30); drag bar to another room row.

### Lists & cards
9. `/fo/reservations`: leading **№** is display-only (continues across pages; header is not sortable); **Adult** then **Children** columns; guest names joined with ` / `, departed muted+strike (not removed); click=select / dblclick=card; Res. ID shows 8 chars and **copies** that short id (does not open the card); notes column is **penultimate** (before Res. ID); notes search field + **With notes** filter; `/fo/reservations/notes` → `?hasNotes=1`.
9a. `/fo/reservations` → chip **Realized arrivals** sits right after In-house. Check a guest in on the **open business day** → the stay appears there (still in-house or same-day checked out); a guest whose check-in business day is earlier does not. Wall clock after midnight does not move the chip if night audit has not rolled the business day. The date pickers are hidden on this chip. **Departed today** uses `checkOutBusinessDate` the same way. **Giriş / Çıxış** columns show those business stamps when set (else planned). FO Status realized tabs must match these chips (including date cells).
9b. `/fo/in-house`: one row per **live** party member (adults + children; departed omitted); Giriş prefers `checkInBusinessDate` when set; dblclick opens the stay card; guest without `guestId` is plain text (no guest-card link).
10. **+** on vacant rack tile opens reservation create with `roomId`; create/edit share toolbar + bottom bar chrome.
11. Guest card: stats bar, CRM + Reservation Details button grids (not three links only).

## 14. Wave D1/D2 — ElectraWeb parity (2026-06-02)

Prerequisite: `cd era-hotel-pms && npx prisma migrate deploy` (applies `20260602120000_wave_d2_guest_res_submodals`).

1. Header (logged in): right cluster order **Locale → Bell → Organization → Profile** (read RTL: Profile … Locale).
2. `/` rack aside: filters **Agency**, **Source**, **Payment status**; reset clears all.
3. Open reservation from list → **Guests** tab full pax grid; **Pricing** manual rate + daily grid; **Folio** posting/payment links.
4. Reservation bottom bar: **Credit card**, **Packages**, **Tasks**, **Folio routing** open modals (not disabled).
5. `/in-house` → guest card → **Identity**: add document; toggle SMS/WhatsApp/phone/email consents → Save.
6. Guest card **Details** tab: visa/marital/parents fields → Save → reload persists.
7. **Loyalty** / **Time share** tabs: add row via + button.
8. CRM **Notes** / **Tasks** links → `/guests/:id/notes` and `/guests/:id/tasks`.
9. `/reports/group-reservations` → **Add group** modal; click guest name → reservation card opens.
10. Locale **AZ**: rack legend shows Boş/Dolu/Gəliş (not English-only labels).

## 15. Waves E–G closure (2026-06-03)

Prerequisite: `cd era-hotel-pms && npx prisma migrate deploy` (applies `20260603120000_wave_e_reservation_csv`, `20260603130000_wave_f_guest_csv`).

1. Reservation card: left panel **Nights**, **Preferred location/bed**, **Given room type**, **Contract ref** → Save → reload.
2. Room row: **Lock**, **Search** (focuses room select), **HK** link, **Bed** icon visible.
3. Toolbar **Attach** → upload file metadata row; **Lightning** → recalc / charge-all shortcuts.
4. **Guests** tab: member/pay/res id columns; **Repeat guest** adds pax row; companions with `guestId` show Guest Card names (not booker copy).
5. **Pricing** tab: currency, fix price, discount % columns on daily grid.
6. **Folio** tab: **1st / 2nd person** filters; columns Pax, Invoice.
7. Guest card **ID Reader** → paste JSON `{"firstName":"Test","lastName":"User"}` → Apply → fields update.
8. Guest **Loyalty** → points history grid → add row.
9. Guest **Time share** → switch Quotation / Agreement / Cancel / All tabs.
10. Rack + room plan: room numbers use HK-colored text (compare vacant vs dirty rooms).

## 16. Guest CRM + Reservation details (2026-06-04)

Prerequisite: `npx prisma migrate deploy` (includes `20260604120000_guest_crm`); `node scripts/apply-guest-crm-i18n.mjs`.

1. In-house → open guest card → tab **CRM**: enabled links **Tasks**, **Notes**, **Tags** (blue buttons).
2. **Allergens** → add allergen → guest card left panel shows allergen warning badge.
3. **Document archive** → upload a file → row appears in list.
4. Tab **Reservation details** → **Reservations** opens `/reports/reservations?guestId=…` filtered list.
5. **Transfers** opens `/transfers?guestId=…`; **Lost & found** opens HK list with guest filter.
6. Medical buttons: if `NEXT_PUBLIC_CLINIC_WEB_URL` set → external link; else disabled with tooltip.
7. **Comments** → add comment → listed on guest comments page.

## 22. Nafta W0 — analytics, child pricing, OTA (2026-06-13)

1. `/settings/child-matrix` — ensure row 0–6 = 100% discount; create reservation with `children5_2=1` → **Pricing recalc** → nightly total unchanged vs adult-only baseline.
2. `/reports/analytics` — set date range → booking sources, cancellations, nationality tables load.
3. OTA webhook (with `ERA_OTA_WEBHOOK_SECRET` if set):
   ```bash
   curl -X POST http://127.0.0.1:3201/api/integrations/ota/booking \
     -H "Content-Type: application/json" \
     -H "x-era-ota-secret: $ERA_OTA_WEBHOOK_SECRET" \
     -d '{"event":"create","externalReservationId":"ota-test-001","payload":{"guest":{"fullName":"OTA Test"},"checkInDate":"2026-07-01","checkOutDate":"2026-07-03","otaRoomCode":"STD","totalAmount":200}}'
   ```
4. Channel manager: `POST /api/channel/sync/push` with session → `{ ok: true, adapter: "webhook" }`.
5. Finance: set employee `contractEndDate` = today+7, `ERA_NOTIFICATIONS_PACK=true` → HR cron fires at 08:00 Baku (or invoke service in dev).

## 21. ELEKTRAWEB-IMPORT (Stage 26 / platform super-admin)

**Guide:** [ELEKTRAWEB-IMPORT.md](./ELEKTRAWEB-IMPORT.md)

1. Log in with email from `PLATFORM_SUPER_ADMIN_EMAILS` (not local `admin` unless listed).
2. Open **Setup → Elektraweb import** (`/admin/import`).
3. Phase 1: preview then import one dictionary file (e.g. Bed Type.xlsx) — expect created/updated counts, zero blocking errors.
4. Phase 2: import Room Types before Rooms; preview Rooms — no "room type not found" if step 20 done.
5. Confirm progress checkmarks persist after page reload (localStorage).
6. Local hotel user (`admin` / `reception`) must **not** see import nav or API (403 on `POST /api/import/room-types`).
7. Verify imported rows on `/admin/master-data` (no Import buttons on that screen).

## 23. Nafta P2 — H-BL backlog (2026-06-14)

1. **BAR pricing:** run `npx tsx prisma/scripts/seed-bar-from-legacy.ts` → `/admin/bar-calendar` shows rates → booking recalc matches BAR cell total.
2. **Night audit:** NA posts the stay daily rate for that date. A night on or after checkout is not posted. Missed arrivals and in-house due outs block the run until the desk acts; nothing is auto no-showed or auto checked out. A plan that is not a BAR derivation (no BASE parent and no adjustment) uses its own `pricePerNight` and does not call the BAR engine. A stay with no nightly price is named in the run and does not stop the audit. The audit's own room charges post while the date is locked; other room charges and check-in stay blocked until the run finishes. A BASE plan, or a derivation with a parent and an adjustment, still uses the BAR calendar. `/operations` shows business date vs wall clock (**both Asia/Baku** — wall clock is not UTC host day; after 00:00–04:00 Baku the civil day rolls with Baku, not UTC).
3. **Credit limit:** set `HotelProfile.defaultCreditLimitAzn=500` → fb-pos room-charge over limit returns `CREDIT_LIMIT`.
4. **Meal gate:** BB guest zero-post ticket → 201; RO guest zero-post → 403 `MEAL_NOT_INCLUDED`.
5. **Deposits:** `POST /api/reservations/{id}/deposits` HELD → check-in applies payment to folio.
6. **Split settlement:** `/folio/{id}` → add CASH + CARD lines → Complete settlement → balance 0.
7. **Guest dedup:** `/reports/guest-dedup` summary loads. A group shows guest cards; **Keep this card** and **Not the same people** are buttons (no typed FIN). Filter includes similar-name / metaphone; a shared passport with different names is flagged. See `doc/NAFTA-GUEST-INTELLIGENCE.md`.
8. **Omnichannel:** guest card send SMS/WA with CP env → `GuestCommunication.status=SENT`.

## 24. Nafta P3 — H-BL-20…28 (2026-06-14)

1. **H-BL-28:** clinic `/admin/procedure-rules` — add FORBID_SAME_DAY rule → hotel `/procedures` book rejects conflict.
2. **H-BL-26:** Guest card CRM — interests/social/general CRM pages; see `doc/GUEST-CRM-ELECTRAWEB.md`.
3. **H-BL-27:** Folio split settlement shows loyalty balance; `LOYALTY_POINTS` line burns CP ledger.
4. **H-BL-25:** Channel binding `provider=channex` + property id → push enqueues ARI (staging). Do not set `ERA_CHANNEL_ADAPTER`.
5. **H-BL-23:** `POST /api/migration/{id}/submit` → mock `externalRef` on registration.
6. **H-BL-24:** Fiscal doc shows `eqaimeId` / status when set.
7. **H-BL-20:** `/concierge` catalog + order complete posts folio charge.
8. **H-BL-21:** `POST /api/integrations/minibar-sensor` with `x-minibar-secret` → auto minibar post.
9. **H-BL-22:** `/dispatch` queue + assign vehicle.

## 25. Nafta P0/P1 — ops UI smoke (2026-06-14)

UI paths (no curl) for [NAFTA_DOC_API_UI_AUDIT](../../docs/NAFTA_DOC_API_UI_AUDIT.md) closure:

1. **Migration:** `/migration` → Prefill + Submit to registry on a registration row.
2. **Folio card:** open reservation → Folio tab → Place card hold / Release; Billing → credit limit; early/late preview under check-in/out times.
3. **Channel:** `/channel` → **Push OTA** / **Pull OTA**; confirm last sync message.
4. **Admin:** `/settings/yield-rules` CRUD; `/admin/audit` filter by entity type + date range (+ entityId / action / userId).
5. **Mutation audit Layer A (HOT-AUD-01 — open):** as staff with `api:reports.read` (without needing admin screen), run any successful POST/PATCH → open `/admin/audit` → entity type **HTTP mutations (Layer A)** → row shows method + path; login/logout must not appear. Domain filters: stay journal / Folio void, plus **Cash shift** OPEN/CLOSE and **Business day** DAY_CLOSE after night audit. Not SHIPPED until Layer A + a Layer B sample both pass.

## 30. Reports W1 — Management reports catalog + nightly ZIP (HOT-RPT-01/02)

Prerequisite: W1 code deployed (`src/lib/reports/`, 8 P0 query services + pages + PDF, pack config).

1. Switch UI locale to **az** (`/settings` or locale switcher). Open `/reports/nightly-pack` → **Download ZIP** for closed business date → open PDF inside → content in Azerbaijani (headers, labels, dates).
2. Switch UI locale to **ru**, same page → Download ZIP → PDF content in Russian (not cached English).
3. Each of the 8 P0 reports — open `/reports?report={slug}`, press **Show**, then **Export PDF** and **Export Excel** (no curl). Old paths such as `/reports/daily/management` redirect to the same screen:
   - `daily-management`
   - `trial-balance-period`
   - `cash-report`
   - `monthly-daily-analysis`
   - `in-house`
   - `annual-occupancy`
   - `folio-transactions`
   - `department-revenues`
4. Night Audit `/night-audit/reports`: pack member links resolve to canonical `/reports/...` pages + Download ZIP button — not a dead list.
5. SatAdmin `/settings/policies#reports`: disable one report → Download ZIP without it.
6. Empty report (e.g. no discounts for the day) → empty PDF renders with empty-state message, not HTTP 500.

## 31. Reports W2 — remaining catalog (P1)

1. On `/reports`, morning-pack chips switch the selected report without leaving the screen.
2. Open one Agency report (`/reports?report=agency-monthly`) + Export PDF and Export Excel.
3. Open one Booking report (`/reports?report=cancel-by-cancel`) + Export PDF.
4. `/reports/analytics` is linked from the report list (not a second catalog).
5. `/reports?report=agency-profitability` opens in the same workspace.

## 32. Reports W3 — cubes / 3-year / email ZIP link

1. `/reports?report=revenue-cube` — pick dimension Department → **Show** renders the pivot table (not an OLAP engine).
2. `/reports?report=three-year-occ` — Export PDF downloads a file (not an error page).
3. Email cron (HEADLESS): `POST /api/admin/reports/email-cron?secret=…` body contains ZIP URL with `lang=` from `HOTEL_REPORT_EMAIL_LOCALE` (no UI session). Task Cube is not in Hotel PMS.

### 32b. Letterhead, date bar, shared layout (2026-10-05)

1. SatAdmin `/settings/policies#letterhead`: enter the hotel name, address, phone, email and website → **Save**, then upload a logo. With some contact fields empty, report PDFs still export (blank lines, no error).
2. `/reports?report=daily-management`: Start and End show the business date and **Default** is selected. Click **This Month** → Start = 1st, End = last day of the month. Change End → no radio stays selected.
3. Press **Show**: the Rooms and guests block has the columns Today / Tomorrow / Month to date / Year to date. With no bed capacity set, Bed % shows an em dash.
4. **Export PDF** and **Export Excel**: both start with the letterhead (name, address, contacts, logo) and carry the same sections as the screen; dates print as `DD.MM.YYYY`.
5. `/reports?report=trial-balance-period` → Show: the first row is Balance brought forward, and payment rows are negative. Money columns are Total amount, Net amount, VAT amount. Each department is a bold row with its totals; revenue codes sit under that row with the name for the report language.
6. `/reports?report=monthly-daily-analysis` opens on the 1st → the last closed day with no radio selected.
7. `/reports/nightly-pack`: the annual report in the pack ends on the closed day (not 31 Dec).

## Pass criteria

- `npm run build` succeeds.
- No blocking errors in flows 1–11 and §20.
- Outbound journal reflects folio ops when channels enabled.

## 26. Platform catalog gateway (Wave 2 — no finance-core for FX/VÖEN)

Prerequisite: orchestrator API `:4000` + data-hub `:4200` running; **finance-core stopped** (sanatorium-autonomous smoke).

1. **FX badge:** `/admin/master-data` → rate plan in **USD** → booking/folio shows AZN equivalent via `FxEquivalentBadge` (`GET /api/fx-preview` → orchestrator catalog).
2. **Travel agency VÖEN:** `/admin/travel-agencies` (or counterparty form with VÖEN field) → lookup returns company name without finance API up.
3. **Auto-BAR calendar:** `/admin/bar-calendar` loads; non-working days respected (orchestrator calendar proxy + Sat/Sun fallback if hub down).

## 27. P5 FO money / City Ledger (2026-08-03)

UI paths (OpsUI) — no curl-only for SHIPPED claims:

1. **Leave on City Ledger:** company/agency stay with ACTIVE contract + within credit limit → folio or chessboard check-out → confirm CL → COMPANY/AGENCY folio `PENDING_AR` then `TRANSFERRED_AR` only after invoice succeeds; guest folio still requires zero balance. Settlement status → PENDING then INVOICED.
1a. **One check-out dialog (HOT-FOLIO-DESK):** open check-out from the reservation card Folio tab, from the room rack, and from the card stay action → the same dialog opens each time. The top of the dialog shows charges, money in, and net (pay or refund), with **guest / company / agency debt** labeled separately when those pockets owe. Stay with no net → only "Confirm check-out", no choice blocks. Guest folio in debt → a Guest block with the debt, nothing selected, confirm disabled; pick "Leave debt on guest" without a note → error inside the dialog. Agency folio owing the room while the guest owes extras → two blocks; the agency block shows the agency name and amount; choose "Pay now" → card without a terminal is refused in the dialog; cash for the full amount → agency folio closes; or choose "Transfer to City Ledger" → folio goes to `TRANSFERRED_AR`. No "do not transfer" option exists. Held cash is already in "money in"; the pay amount is the net. User without folio payment right (Night auditor) → "Pay now" is not offered, a hint explains why.
1b. **Move guest → payer + City Ledger:** stay with company/agency; room (or other) charges still on GUEST folio → check-out → guest block choice "Move … to {payer} and City Ledger" → guest lines move to COMPANY (else AGENCY) → payer goes PENDING_AR → invoice → TRANSFERRED_AR; toast success or warning if invoice/snapshot fails; `/front-cash/unsettled-departures` lists the stay until Finance settles.
1c. **Debit|Credit ledger + stay-wide lodging Accept payment (HOT-CASH-01 / HOT-FOLIO-DESK deepen):** reservation card Folio tab → ledger columns Debit (rose) | Credit (sky) + Kind; sorted by business date/time; pocket column hidden when a single pocket type is in view. Night-audit note is short (no duplicated date). Header splits guest vs company/agency debt. **Extra payment** article debt is stay-wide for lodging (ROOM/PKG/CITY_TAX): picker label + autofill + over-article cap match the same total (e.g. multi-folio 1690, not one pocket 807); pay splits FIFO across open folios with that article debt (agency/company lodging payer first). Company (or agency) PKG open debt while guest has no ROOM debt → picker opens with PKG first; picking a zero-debt article without credit confirm → blocked / toast (`PAYMENT_ARTICLE_NO_OPEN_DEBT`); check “post as credit” → payment posts. **Extra charge** picker lists only `allowManualCharge` codes (locale names). Refund → Debit column.
2. **Gate fail:** same stay without contract or over limit → check-out with transfer refused / error (toast `showApiError`).
3. **Deposit on settle (legacy / not SHIPPED for HOT-CASH-03):** old HELD → move-once onto blue room payment is the live path; method DEPOSIT on settle is refused (`DEPOSIT_INTAKE_CLOSED`). Do not treat Apply-deposits wizard as current product.
4. **Refund payment:** post payment → Refund on payment row → `kind=REFUND` line (sky −); mock fiscal.
5. **Discount:** settle or check-out with discount amount → negative DISCOUNT charge.
6. **Per-guest close:** EQUAL party → Close on one personal folio when balance 0.
7. **Agency settle handoff:** `/front-cash/agency-ledger` → TRANSFERRED_AR list (AGENCY folios only) → bank match **or** allocate payment in Finance (hotel POST settle returns 409). Expect hotel folio → CLOSED and stay `checkoutSettlementStatus=SETTLED` (callback / outbox). If hotel was down during pay, after hotel up wait ≤15m cron or re-allocate — unsettled clears.
8. **NA polish:** `/night-audit` → night audit status shows missed arrivals and due outs. The run does not mark no-show and does not check anyone out. While either list is non-empty the day stays open. Missed arrivals link to `/fo/reservations?queue=bookings&overdue=1`. Preview checklist loads on open: a **Folio balances** (or price/due/arrival) **stop** lists stay label + short id and **Open reservation** opens the card; a failed run error includes the reservation id.
9. **Finance matching:** Finance `/reporting/aging` buckets; counterparty payment terms; `/sales/invoices/allocate` allocate tranche.
10. **Agency statement lines (HOT-CL-03):** `/front-cash/agency-ledger` → pick agency + period → metrics opening/charges/payments → **Statement lines** grid (date, kind, stay, amount, running). Prior-stay opening must appear when period starts after checkout.
11. **Company statement lines (HOT-CL-06):** `/front-cash/company-ledger` → pick company → same statement grid for COMPANY folios; TRANSFERRED_AR list; no commission column; **Push CL snapshot** allowed (HOT-CL-04; last-snapshot meta chrome may be thinner than agency).
12. **Agency portal CL (HOT-AGP-04):** `/agency/ledger` (agency session) → period filters → own statement only; no Push / settle controls.
13. **Agency commission payable (HOT-AG-COMM):** checkout stay with agency + GROSS % → `/distribution/agency-commission` summary/statement shows accrued amount; NET → `SKIPPED_NET`; agency-ledger CL totals unchanged. Rebuild SatAdmin. Forecast tab for future nights. Submit batch → Finance snapshot (counterparty card shows hotelBatchId); hotel pay returns 409; Finance purchase pay with `hotelCommissionBatchId` marks PAID. Hold/dispute blocks submit; Release returns to ACCRUED.

## 28. MENU-IA deepen — cash journal / EOD grids / updates (2026-08-07 → thin MVP 2026-08-11)

UI paths (OpsUI) — required before SHIPPED bump for HOT-CASH-06 / HOT-NA-03 / HOT-NA-04:

1. **Cash journal (HOT-CASH-06):** night-audit report 05 opens `/front-cash/transactions` for that business day. The list is grouped by employee. Day close is `/front-cash/desk`.
2. **EOD hub (HOT-NA-03):** `/night-audit/reports` — pick date → open **09 Cancelled**, **10 Created**, **11 Folio transactions**, **12 Room price control**, **13 No-shows**, **14 Room moves**, **15 VIP in-house** → each shows a grid; **Export CSV** on report pages.
3. **Folio day ledger:** `/night-audit/reports/folio-transactions?date=…` — CHARGE and PAYMENT rows for the day; Folio link opens `/folio/[reservationId]`.
4. **Reservation updates (HOT-NA-04):** `/night-audit/reservation-updates` — filter Action type Cancel/Extend/Note/Other → grid updates; **Export CSV** downloads file.
5. **Year boundary (HOT-NA-05 API):** `/night-audit/year-end` loads the business date. Last day is enabled only on a closed 31 December with empty blocks. First day is enabled only on 1 January. These buttons do not close the finance ledger year.
6. **EOD logs path:** `/night-audit/logs` lists NightAuditRun rows (legacy `/reports/end-of-day-logs` redirects here).

## 29. Thin MVP deepen — routing / bank / transfer / BEO / CL / OTA (2026-08-11)

1. **Stay folio routing (HOT-CL-01):** reservation card → Folio routing → set ROOM→COMPANY, extras→GUEST → save; post charge respects stay override over property rule.
1a. **Room payer + gross/net (HOT-CL-01):** card **Travel agent / Company** group-box; Source / Agency(+) / Company(+); **Otağı kim ödəyir** + **Gross/net** as chips (left); **Müqavilə** only when payer is agency/company (right; GUEST clears contract). Agency only, guest pays, gross, no contract → save OK; night audit ROOM on primary guest; agency pocket stays hidden. Agency + “agency pays” without contract → save blocked with toast + rose hint (link to B2B contracts when none exist; no FO contract create). Both agency+company → contract list follows the active payer. Corporate contract pick → room payer defaults to company; agency contract pick keeps guest until desk chooses agency. One ACTIVE contract for that payer → auto-picked; sentence shows who pays. Create card sellable with contract uses allotment (not BAR-only). Mid-stay gross→net → dialog “next nights only” → BILLING folio note; agency analysis treats net nights as zero commission.
1b. **B2B contracts screen:** `/distribution/contracts` — no raw `salesContracts.*` keys; create form drafts code/name from party+rate; gross/net field saves; row menu holds allotments/utilization/block.
2. **BANK tender (HOT-CASH-01):** `/folio/[id]` settle → method BANK_TRANSFER + bank reference → payment line stores `bankReference`; journal totals include BANK_TRANSFER.
3. **Transfers (HOT-XFER-01):** `/transfers` → filter pickup date → **Print driver sheet**; complete posts via folio routing; **Cancel** voids charge when DONE+charged.
4. **BEO day sheet (HOT-BEO-01):** `/banquets/[id]` → preferred folio on confirm → **Print day sheet** (HTML lines/resources/staff/master folio).
5. **CL snapshot (HOT-CL-04):** `/front-cash/agency-ledger` → select agency → see last snapshot meta → **Push CL snapshot** → **Open Finance AR** when Finance URL configured.
6. **Channel local CM (HOT-CH-01):** `/distribution/channel` — binding card (provider/channex property/IBE key); health panel; cancel OTA by externalRef/reservationId only; error journal OPEN→RESOLVED.
7. **Channex staging path (HOT-CH-02 STUB until live UAT):** Super-Admin `/super-admin/vendors/channex` partner key → hotel binding `provider=channex` + property id → map rooms/rates → **Push OTA** → pending ARI jobs drain via cron `/api/cron/channel-ari-drain`. Webhook: `POST /api/integrations/channex/webhook` with `property_id`. Do **not** use `ERA_CHANNEL_ADAPTER=booking_com`. Live=`true` only after PMS certification (W8).
8. **Direct IBE (HOT-IBE-01):** `/b2c` with publishable key → `GET /api/public/v1/availability`; hold + book with Idempotency-Key. Wrong key / other origin → 401/403. Legacy rates URL returns 410.

## 30. Shared twin assignment (HOT-FO-03) (2026-08-20)

UI paths (OpsUI) — required before Status=SHIPPED. Queue APIs are API-only (not a SHIPPED step).

1. **Share checkbox:** reservation card → Assignment → enable **Shared twin (share)** (not near guest count) → gender Select **M or F** required → save. Ungendered guest: share refused / exclusive only.
2. **T2 reject:** confirm male share stay when type quota full for female pool on overlapping dates → second booking rejected; first keeps slot.
3. **Same door (N beds):** assign same-gender share singles up to `maxBed` → N lanes on room plan; badge `♂ n/N` or `♀ n/N`. Opposite gender on door → reject. **Vacated bed reuse:** guest A to the 10th on bed 1 + guest B to the 5th on bed 2 → new share from the 6th must land on **bed 2** (lower lane), not overlay A on the top lane. Demo seed: room **105** (`105 share A/B/C` notes) after `npm run db:seed:demo`.
4. **Rack / arrivals assign:** first guest IN_HOUSE on OCCUPIED door → second same-gender share assignable from rack/chessboard (not only CLEAN).
5. **Check-in second:** second share check-in on OCCUPIED succeeds.
6. **Partial checkout / cancel:** first share leaves while roommate remains → door OCCUPIED (bed-HK note allowed, not full DIRTY); last-out → DIRTY + HK task.
7. **Break share:** with no roommate → Break share → exclusive; with roommate → refused until relocate.
8. **Import/bridge (ops note, not SHIPPED):** re-import reservations where Room No is `707` + `707S` (or detail SHARE / Room Count 0) → both stays `shareEligible` on door `707`, occupancy doors = 1. Alone after first-out + NORMAL → orphan `shareEligible` **cleared**; FO Break share + Save with `shareEligible=false` must stick (no autoShare / join-pool 409). See ADR hotel-shared-twin-assignment § Elektraweb cutover.
9. **Door+overlap auto-pair (307 / Nafta):** two single M/F stays on the **same door** with overlapping nights (e.g. room **307**) → assign second without manual share checkbox **or** re-import without `S` suffix → both rows `shareEligible`, beds 1/2; `/fo/room-plan` shows **2 parallel lanes** (no bar overlay). OTA / adults>1 / ungendered → **409** with explicit message. Ops backfill: `npx tsx scripts/ops/pair-share-overlaps.ts [--dry-run]`; add `--include-checked-out` for IN_HOUSE + CHECKED_OUT history pairs.

## 31. Agency portal P0–P1 (HOT-AGP) (2026-08-20)

UI paths — required before SHIPPED bump for HOT-AGP-01/02/03. Module `hotel_agency_portal` must be entitled.

1. **Invite:** `/distribution/travel-agencies` → agency with VÖEN → invite portal user email → grant created on orchestrator (same email on second hotel = second grant).
2. **Login + pick:** orchestrator `/agency/login` → property picker → SSO into hotel `/agency`.
3. **Book (AUTO off):** search dates under ACTIVE contract allotment → create stay → status **OPTION**; FO sees row on `/fo/agency-inbox`.
4. **Confirm / decline:** inbox Confirm → CONFIRMED; Decline → CANCELLED (quota released).
5. **Isolation:** agency session cannot open `/fo` or `/api/admin`; cannot book another agencyId.
6. **Passport (optional):** upload scan on create or card → FO sees attachment; not sent to KBS.
7. **AUTO on:** SatAdmin sets `agencyPortalAutoConfirm` in pricing/policy settings → create → CONFIRMED when allotment allows.

## 33. Early checkout unused-nights refund (HOT-CO-04)

UI paths (OpsUI) — ADR: [hotel-early-checkout-unused-nights.md](../../docs/adr/hotel-early-checkout-unused-nights.md).

1. Prepaid / posted stay with night-audit lodging for N nights; open check-out **before** planned `checkOutDate` (folio page or chessboard).
2. The check-out dialog shows unused nights, unused gross, VAT 18% withheld, **cash to guest** = net. No refund tender is preselected: pick CASH or CARD (CARD needs a terminal); submit without a pick shows an error.
2a. Agency/company payer on the stay: its block shows the debt **after** the unused-night reversal, and only **Transfer to City Ledger** is offered (with a hint).
3. Confirm → unused night charges voided (or lump partially reversed); GUEST refund payment = net; COMPANY/AGENCY AR reduced without agency cash payout.
4. Negative: departure on/after planned checkout → no unused-nights block (H-BL-09 hour fees still apply if policy).
5. Clinic leftover procedures cancel via `GUEST_CHECKED_OUT` — no clinic cash payout.

## 34. Nafta housekeeping deepen (HOT-HK) — checklist only, not signed

UI paths — spec: [HK-NAFTA-OPS.md](./HK-NAFTA-OPS.md). Secondary HK list tables/cards use kit `DATA_TABLE_SHELL` / `CARD_CONTAINER` (`rounded-2xl`), not sharp hand-rolled boxes. Do **not** mark SHIPPED until this section is signed.

1. `/hk/roster` — week filter bar; **Propose week** PRIMARY; Accrue ƏG SECONDARY; change cell via closed select (not free text); ƏG balance visible.
2. `/hk/rotation` — date filter; **Rotate pairs** PRIMARY; Swap pairs in modal (SECONDARY); floors 2–11 pairs on one grid.
3. `/hk` floor sheet — one floor; date defaults to the business date (any other date is read-only); chips All / To clean / Dirty / For inspection; maid in the title (not a column); reason and shift task are different words; arrival and departure time under the date; outcome V/VC/OK/İstəmədi/DND/SO can be cleared back to empty; no NSR button; a dirty door without a task is marked on the row; fullscreen. PDF is the selected date and floor, working columns in the UI language, maid names in the title.
4. `/hk/laundry` — `+` intake modal; wash/iron qty + unit price + line sum + order total preview (hidden cells when catalog price empty; express uses per-item express prices); **accept does not post**; Delivered + return-form / void = secondary on the grid → folio `LAUNDRY` / VOIDED. FO `/fo/laundry` **grid** with amount + void IN_PLANT + fallback Delivered on the **same** ticket only. Catalog `/settings/laundry-catalog`; intake windows on `/settings/policies#laundry`.
5. Check-out with IN_PLANT laundry — **blocked** (`LAUNDRY_OPEN` toast); check-out dialog stays open; laundry dialog: room + guest list, Delivered + return form, **void**, or wait; after last clear, check-out retries — no skip.
6. `/hk/closed-rooms` — one grid + kind filter (All/OOO/OOS) + room search; Close in modal; Return secondary. Return to service → IN_SERVICE (DIRTY).
7. `/hk/discrepancy` — date filter; create Skip/Sleep in modal (Sleep not labelled SO); FO banner for DND×2 / SO×3.
8. `/hk/forecast` — horizon **1 / 7 / 14 / 30**; empty floors show empty chrome.
9. `/hk/mobile` — auto-select self when the session name matches rotation (or sole assignment); same outcome codes (OK, not dərin).
10. `/settings/policies#hk` — set linen/deep N; reservation card Additional can override stay N; `/hk` stayover Duty shows LINEN/DEEP/STAY (not all STAYOVER).
11. `/hk` soft sort — departures → VIP → needed-by → DIRTY → duty → room# (sheet + PDF); FO DND/SO creates GuestTask.
12. `/hk/consumption` — open/closed lane filter; add sku/qty in modal. The line is not a folio charge. An empty day still closes. Changing linen/deep N on `/settings/policies#hk` does not add a line. Minibar on `/hk/minibar` still posts to the guest folio (catalog/postings filter + post modal).
13. `/hk/rooms` — whole hotel. Chips: Dirty vacant, Clean vacant, For inspection, OOO, OOS. Set Dirty, Pickup, Clean, Inspected. Inspected is disabled on an occupied door. Occupied number is pink, vacant number is green. The same pill is on `/fo/reservations`, the room plan, the rack, and the reservation card.

## 34b. Department schedules (HOT-DUTY-01) — open, not signed

ADR: [hotel-department-duty-schedules.md](../../docs/adr/hotel-department-duty-schedules.md). Do **not** mark SHIPPED until signed.

1. Sidebar **Schedules** is last before **Settings**; hub `/schedules` (ops labels); HK roster only here (not under Housekeeping staff).
2. `/schedules/reception` — Board settings start collapsed; open them → bind Workforce org units (+ add a post if needed). On a day cell click **Assign** → person + shift; save; same person on a second post same day → `PERSON_DOUBLE_BOOKED`.
3. Prev / This week / Next; **Copy previous week** into an empty draft (confirm replace if cells exist).
4. Approve week (confirm) → chips read-only; Reopen draft (confirm) → editable again.
5. Orchestrator down / no token → amber banner; existing cells visible; new save refused (`ORCH_UNAVAILABLE`).
6. Clinic nurse roster `/sanatorium/nurse-roster` unchanged (not hosted under hotel Schedules).

## 35. Stay amendment + Manual Price (HOT-FO-04) — checklist, not signed

ADR: [hotel-stay-amendment-and-pricing.md](../../docs/adr/hotel-stay-amendment-and-pricing.md). Do **not** mark SHIPPED until signed.

1. In-house stay: rack DnD to another door of the **same** charged type → occupancy log APPLIED; folio sell unchanged.
2. DnD to **other** type with `compUpgrade` → given type set; sell unchanged. Paid type change is **not** DnD — use **Change product from date**.
3. Pricing tab: Manual Price nightly → Apply to all nights; Recalc skips locked nights. Stay % is mutually exclusive with Manual Price.
4. Wizard: effective date = today or later; preview nights; apply. Past posted nights unchanged. If tonight already posted, folio shows one `RATE_ADJ` line.
5. Medical package stay: night audit package lines sum to that night’s sell. Clinic remaining `PROPOSED`/`SCHEDULED` from effective date cancelled; completed procedures remain.
6. Rate & source → Stay billing. Compliment → save → room nights are 0; an extra on the folio stays charged. House use → the extra is posted and a matching negative line `(house use)` leaves the guest balance at 0. Meal plan stays BB/FB. Apply migration `20261013010000_stay_billing_and_tariff_log` before this step.
7. Change the rate plan on the card and save, or apply the product wizard → the stay journal shows a human line (not raw keys) and expand shows rate plan from-code → to-code. Posted nights stay as they were. Filters (action / section / user / source) hide other events.
8. A medical rate plan keeps the Guests package column. Save or check-in with an empty package is refused, and the tariff code is not written into that column. `WALKIN` hides the column, prices from `/settings/daily-prices`, and check-in sends no clinic event.
9. Check-in when arrival is before the open business date: the confirmation names that business date, the stored arrival moves to it, and nights before it are not charged. Same-day check-in does not say the date changes. If night audit is behind and the arrival is still ahead of the business date, check-in names both dates and does not move the arrival.

## 36. HOT-06 Elektraweb dual-run (SaaS Wave 6 lab)

**Lab:** CI `saas-wave6-hot06-lab` + Super-Admin policy UI. Signoff: [`reports/hot06-lab-signoff.md`](../../reports/hot06-lab-signoff.md).  
**SHOW:** Super-Admin per-org EW policy (orch). Extension SPA Insert remains **HEADLESS** / field-open. **Not SHIPPED** / not `ga`.

```bash
cd era-hotel-pms && npm test -- --testPathPattern=saas-wave6-hot06-lab
```

### Lab UI

1. Super-Admin → org hub → Elektraweb / clinic cutover policy → save → Sync to hotel `ElektrawebBridgePolicy`. One-MMC hotel+clinic may paste **this org UUID** as hotel org (save error shows on the cutover card, not the page header).
2. Confirm outbox enqueue requires `organizationId`; HOTELID must match **that** org policy (not process env).
3. `writeEnabled=false` or `ELEKTRAWEB_BRIDGE_ENABLED=0` → no write drain.
4. Widget settings path documented in [ELEKTRAWEB-LIVE-BRIDGE.md](./ELEKTRAWEB-LIVE-BRIDGE.md) (extension — HEADLESS).

### Field (pending)

Live SPA Insert on sanatorium desk — required before HOT-06 SHIPPED. Step-by-step: [`reports/hot06-field-runbook.md`](../../reports/hot06-field-runbook.md). Preconditions: Super-Admin policy Sync, pool kill switch, extension Write ON.

## 37. Topology — two-org isolation (CP-TENANT-01 / SaaS Waves 5 + 9)


**Status:** **Lab** CI + **Live pool smoke** (opt-in); **Field** still **pending**. Does **not** unlock AC-HOT-TENANT Scaffold ✅, SHIPPED, or SHARED pool sell. Signoff: [`reports/two-org-isolation-signoff.md`](../../reports/two-org-isolation-signoff.md).

### Lab (CI)

```bash
cd era-hotel-pms && npm test -- --testPathPattern=saas-wave5-two-org-isolation
```

Suite: `__tests__/saas-wave5-two-org-isolation.spec.ts` — real kit `mergeWhere` / ALS: Org B guest/reservation lists exclude Org A; cross-org get-by-id empty; ALS stamp wins over process bind.

### Live pool smoke (Wave 9, opt-in)

One DB + Prisma tenant extension (stronger than Wave 5 simulation). Skip (exit 0) unless `ERA_WAVE9_POOL_SMOKE=1`.

```bash
cd era-hotel-pms
# DATABASE_URL = migrated hotel DB
set ERA_WAVE9_POOL_SMOKE=1
node scripts/saas-wave9-two-org-pool-smoke.mjs
```

Record result in signoff **Live pool smoke** section. Live smoke ≠ field; still not Scaffold ✅.

### Field (pending)

### Prerequisites

- Hotel schema with `organizationId` on tenant roots + kit Prisma tenant extension.
- Two org UUIDs (`ORG_A`, `ORG_B`) in one SHARED-ready DB (or sequential appliance binds).
- FO login with JWT/`organizationId` (Wave 1 request tenant).

### API outline

1. Login as `ORG_A`; create guest / reservation tagged to `ORG_A`.
2. Session as `ORG_B`; guests / reservations list must **not** return `ORG_A` rows.
3. Cross-org GET/PATCH by id from `ORG_B` → 404 / empty.
4. Product path uses kit filter (raw SQL without org out of scope).

### UI outline

1. FO `/fo` or guests as `ORG_A` — only A names.
2. Org switch / second appliance → only B; no A leakage.
3. Record field results in `reports/two-org-isolation-signoff.md` (lab alone ≠ Scaffold ✅).

## 38. Medical package SKU dual-run (HOT-PKG-02 / Wave A)

**Status:** Engineering open — not SHIPPED.

1. Import Notes dump or FO-with-Notes: Extra Req `ERA-PKG STANDART` (one line, no guest names) → every pax `medicalPackageCode` stamped. Named Extra lines only when packages differ.
1b. Live dual-run: EW **Reservation Notes** (`/app/grid/allresnotes`) Extra Request `ERA-PKG DERMO` → ERA Extra Req + `PKG-DERMA` (bridge v0.3.10 + hotel ingest). FOCP list does not carry Extra Req.
2. **Retired:** agency display-name / `Agency.medicalPackageCode` as package SoR. Live FO uses `/settings/sanatorium-packages` catalog only (gate `hotel_medical_sanatorium`).
3. Import may stamp an **explicit** catalog `PKG-*` code from Extra Req / rate; Infotur stay tariff does not fill Guests package column.
4. Front-office check-in sends `programCode` only for a guest who has an explicit MEDICAL package (or stay INFOTUR tariff program stamp per catalog rules).
5. FO Guests tab: MEDICAL catalog with **≥2** active → package Select; **1** active → auto-stamp, no column; **0** + gate ON → Medical Rates blocked (misconfig). Infotur (+ variants) = left stay tariff only.
6. Room no. lists doors of `givenRoomTypeId || roomTypeId` only; upgrade settlement unchanged.
7. Corp contract (e.g. Foton) stamps Infotur rate plan; missing sell-grid cell → explicit price error (room type × meal × occupancy × date).
8. FO cheat-sheet: [`nafta/ERA-PKG-FO-CHEATSHEET.md`](./nafta/ERA-PKG-FO-CHEATSHEET.md) (historical Extra Req notes).

## 39. Stay date amend → clinic quota nights (CLI-51 / Wave B)

**Status:** Engineering API — not SHIPPED.

1. FO card: change check-out (extend or shorten) on an in-house medical stay.
2. Hotel publishes `SATELLITE_HOTEL_STAY_PRODUCT_CHANGED` with `checkInDate` / `checkOutDate` + current `programCode`.
3. Clinic recalculates `ProgramProcedureBalance.quotaTotal` from PDF knots; **SCHEDULED** procedures remain (not cancelled).
4. Sanatorium chart quota bars reflect new totals / remaining.
5. **Mid-stay SKU:** Guests tab Premium→Standart companion → Save → folio nightly sell updates + clinic quotas recalc (no cancel of SCHEDULED).

## 40. Composed package nightly sell (HOT-PKG-03 / Wave D)

**Status:** Engineering API — not SHIPPED.

1. Two Standart plus Detoks, Junior, low season → nightly sell **404** (226+178). Standart plus Premium, Junior, low season → **332**. Premium plus Dermo → **373**.
2. Night audit posts package lines scaled to that night's grid amount. A missing cell skips the stay and the audit run continues.
3. Same package uses the occupancy cell (Standart low-season standard triple is **315**, not 129+219).
4. EW Rate Code alone does not invent compose sell.
5. A missing grid cell does not fall back to `pricePerNight` or the old 139/96 table.

## 41. One stay two episodes (HOT-PKG-04 / CLI-54 / Wave E)

**Status:** Engineering API/SCREEN — not SHIPPED.

1. One FO card, husband Standart + wife Premium → check-in emits **two** lifecycle events (`paxKey` + per-pax `programCode`).
2. Clinic `/sanatorium` shows **two** rows (same room); each has own chart / Select / program.
3. Folio nightly sell is still one amount for the card (grid formula) — one folio, not split.
4. Share `707`/`707S` still two reservations / two episodes (no merge).
5. Checkout closes **both** OPEN episodes for the reservation.

## 42. Front cash deepen + agency vs company (HOT-CASH-07/08, HOT-CL-06)

**Status:** CL statement paths SHIPPED (HOT-CL-03/06 + HOT-AGP-04); folio-balances / journal remain SCREEN deepen.

1. `/front-cash/folio-balances` — tabs In house / any balance / guest balance / reservations; columns guest vs agency vs company; Folio link.
2. `/front-cash/folio-journal` — date range charges+payments; no add/edit/delete; Folio link to `/folio/[id]`.
3. `/distribution/companies` — create company code+name+VÖEN+prepaid/postpaid (no commission).
4. `/distribution/travel-agencies` — settlement prepaid/postpaid saved on agency.
5. Reservation card Commercial: set **Agency** and **Company** independently → save.
6. `/front-cash/agency-ledger` — code/name/commission %; AGENCY folio totals + statement lines; opening from full history.
7. `/front-cash/company-ledger` — code/name/settlement; COMPANY folio totals + statement lines; TRANSFERRED_AR list; no commission column.
8. `/agency/ledger` — agency portal read-only statement (session agency only).

## 43. Depart guest (HOT-FO-05)

**Status:** Engineering API/SCREEN — not SHIPPED.

1. IN_HOUSE exclusive party (2 adults) → Guests ⋮ **Depart guest** on companion → stay stays **IN_HOUSE**; departed badge on row; occupancy preview in modal.
2. Adults 2→1; remaining unlocked nights recalc from depart date; HK **PICKUP** + STAYOVER task (not DIRTY).
3. Clinic: only departed pax episode CLOSED (`SATELLITE_HOTEL_GUEST_DEPARTED` via orch fan-out); remaining spouse OPEN.
4. Share-pool roommate → 409 (use stay checkout). Last live pax → `needs_checkout` → FO redirected to folio checkout (no blind Depart checkout).
5. Reissue-key task created **server-side** (HOT-FO-08 STUB). CLOSE_PERSONAL only when pax `ownsFolio`. Opening the stay afterwards does not mint a second folio for a departed guest whose folio is already closed. Saving the stay keeps `departedAt`.

## 44. Move guest / Swap rooms (HOT-FO-06/07)

**Status:** Engineering API/SCREEN — not SHIPPED.

1. Booking with 2 stays → Guests ⋮ **Move** to sibling → card switches to destination; source not emptied (409 if last live pax).
2. Clinic episode retargets `reservationId` / room (no close) via `GUEST_MOVED`.
3. StaysBar **Swap rooms** → doors exchange; folios/rates stay with each stay; two `ROOM_CHANGED`; reissue-key tasks on both stays.
4. Different `groupId` / departed pax → 409.

## 45. Card Guests density (HOT-BOOK-06)

**Status:** Engineering SCREEN — not SHIPPED.

1. Open stay card → Guests: compact party grid (role · name · passport · DOB/age · medical badge · status).
2. Click guest name → Guest card opens.
3. Row ⋮ **Scan ID** → guest card + ID reader stub.
4. Specials strip visible (voucher / bed / view / allergies).

## 46. Card Rate Grid (HOT-BOOK-07)

**Status:** Engineering SCREEN — not SHIPPED.

1. Saved stay → Pricing shows daily table (date · amount · discount% · fixed).
2. Create with rate+dates → quote preview when nights not yet saved.
3. If `packageCompose` present → summary block under grid (not per-night clinic column).

## 47. Card Folio chrome (HOT-BOOK-08)

**Status:** Engineering SCREEN — not SHIPPED.

1. Folio chips: All / Guest / Agency / Company (not Opera windows).
2. Empty stay → empty-state with Posting / Payment / Invoice links.
3. Card authorizations collapsed by default.

## 48. Card Notes feed (HOT-BOOK-09)

**Status:** Engineering SCREEN — not SHIPPED.

1. Notes tab: filter All / FO / HK / Billing; filled notes as feed rows.
2. Open stay with CIN_NOTE or EXTRA_REQ or allergens → one dismissible alert popup.

## 49. Role access matrix (HOT-RBAC-01 / Variant A)

**Status:** Engineering SCREEN — field UAT open (not SHOW / not SHIPPED).

1. Sign in as **Hotel_Admin** → **/settings/access** opens a role table. The permissions icon opens process tiles (incl. Import / bridge).
2. Uncheck `api:folio.void` on **Hotel_Admin**, Save (session refresh). Void charge on folio returns **403**; UI hides void when can(`api:folio.void`) is false.
3. Re-check + Save → void restored.
4. **Clone** NightAuditor → NIGHT_MANAGER; assign a user on /settings/users; login as that user → grants match clone.
5. Delete empty custom role OK; role with users → 409.
6. Provision unknown satelliteRole → fail (no silent Receptionist).
7. After image/DB upgrade run hotel Prisma migrate (`Role.isSystem` / `cloneFromCode` / `permissionCatalogVersion`); **re-login or any page load** (`/api/auth/me` → ensure) so role JSON remaps to fleet-canon and page JWT picks up Wave-2 keys (API already dual-reads / reloads DB).
8. Uncheck `api:import.elektraweb` (keep SKU), Save → `/settings/import` and `/api/import` **403**; re-check restores (SKU still required). Strip must survive the next login (`ensure` must not re-add).
9. Sign in as **Housekeeper** → open `/spa` by URL → redirected forbidden (middleware).
10. `/settings/policies` is the settings screen (not the HK prefix). Old `/settings/hk-policy` redirects. Staff bridge JWT after grant strip → 403 without re-mint.
