<!-- moved from era-hotel-pms/.cursor/rules/era-hotel-pms-module-map.mdc on 2026-12-06; body preserved, links normalized -->

# era-hotel-pms — module map

Entitlement keys: `hotel_distribution`, `hotel_banquets` (see `docs/adr/hotel-module-taxonomy.md`).

**Acceptance SSOT:** [Hotel-Acceptance-System](../acceptance/Hotel-Acceptance-System.md) · [Product-Readiness](../acceptance/Hotel-Product-Readiness-Matrix.md) · [Implementation-Matrix](../acceptance/Hotel-Implementation-Matrix.md) · edition [`docs/editions/hotel.yaml`](../editions/hotel.yaml)

**SaaS Wave 4 cron:** `PUT /api/service/recurring`, `POST /api/cron/auto-bar`, allotment cutoff, email-cron → `runCronForEachTenant` + `byOrganization` (SHARED: orch pool registry in the kit, 503 when unavailable; DEDICATED/ONPREM: process org). SHARED topology is not a sell claim.
## Menu IA canon

SSOT: [`doc/MENU-IA-CANON.md`](../../doc/MENU-IA-CANON.md) — FO=`/fo/*`, HK=`/hk/*`, Schedules=`/schedules/*`, Cash=`/front-cash/*`, NA=`/night-audit/*`, Distribution=`/distribution/*`, Settings=`/settings/*`.

## hotel_housekeeping (Nafta deepen — coded, not SHIPPED)

| Route | API | Role |
|-------|-----|------|
| `/hk` | `GET /api/housekeeping/tasks`, `GET /api/housekeeping/sheet` | One-floor sheet. Maid in the title. Screen columns are the working set; PDF keeps the paper columns except the maid column |
| `/hk/rooms` | `GET /api/rooms`, `POST /api/housekeeping/condition` | Hotel-wide cleanliness board. Occupied door accepts Dirty/Pickup/Clean from HK; Inspected stays vacant-only |
| `/hk/maids` | `GET/POST /api/housekeeping/maids`, `GET /api/housekeeping/personnel` (CP picker: name, org unit, position) | Link CP employment; org-unit filter; `Name (position)`; change department; unlink (soft); hotel stores HK department and ƏG |
| `/hk/mobile` | sheet + `POST /api/housekeeping/outcome` + `POST /api/housekeeping/discrepancy` | Auto-select self when session name matches rotation; outcomes including İstəmədi; Skip/Sleep; empty CTA to rotation |
| `/hk/roster` | `GET/POST /api/housekeeping/roster` | Week filter; Propose PRIMARY / Accrue ƏG SECONDARY; E/L/N/OFF/ƏG cells. Type `WEEK_ZONE` in [ADR hotel-department-duty-schedules](../adr/hotel-department-duty-schedules.md). **Primary home = Schedules** (not under HK staff) |
| `/schedules` | `GET /api/duty-schedules/catalog` | Hub: HK + reception + security + engineering |
| `/schedules/reception` `/schedules/security` | `GET/POST /api/duty-schedules/:dept/week` (+ copyPreviousWeek), binding, personnel, axes | `WEEK_POST`; in-cell assign; Workforce picker; one person ≠ two posts same day; draft/approve; UAT §34b open |
| `/schedules/engineering` | same APIs (`ENGINEERING`) | `WEEK_CREW`; crew zones; does not replace work orders |
| `/hk/rotation` | `GET/POST /api/housekeeping/rotation` | Date filter; Rotate PRIMARY; Swap in modal; pairs 2–11 on one grid |
| `/hk/laundry` | `GET/POST /api/housekeeping/laundry` | Wash/iron qty + price/sum preview; Accept → IN_PLANT; Delivered → folio `LAUNDRY`; void IN_PLANT on grid; prices from catalog (null = service not offered); express uses per-item express prices |
| `/settings/laundry-catalog` | `GET/POST/PATCH /api/housekeeping/laundry/catalog` | Laundry item catalog (az/ru/en names, wash/iron/express prices, active); seeds missing Nafta blank codes only |
| `/fo/laundry` | same API + Delivered/void | FO fallback grid + amount (express = per-item prices); Delivered or void IN_PLANT; no invent |
| `/hk/minibar` | `GET/POST /api/housekeeping/minibar`, `GET /api/housekeeping/finance-products` | Item card stores the Finance sellable sku. Guest folio sale, not the consumption line. Catalog/postings via view filter; add product + post modals; kit `DATA_TABLE_SHELL` |
| `/hk/consumption` | `GET/POST /api/housekeeping/consumption`, `DELETE /api/housekeeping/consumption/:id`, `POST /api/housekeeping/consumption/:id/reverse`, `GET /api/housekeeping/finance-products` | Open/closed lane filter; add sku+qty in modal; kit `DATA_TABLE_SHELL`; guest price 0. Closed-day reverse onto open day. Night audit day-document line. Linen schedule does not create it |
| `/hk/forecast` | `GET /api/housekeeping/forecast` | Load 1/7/14/30 days by floor; empty chrome |
| `/hk/discrepancy` | `GET/POST /api/housekeeping/discrepancy` | Date filter + one grid; create Skip/Sleep in modal; escalations when present |
| `/hk/closed-rooms` | `GET /api/housekeeping/closed-rooms`, `POST …/closed-rooms/:id/return` | One grid + kind filter (All/OOO/OOS); close in modal; return secondary |
| `/settings/policies#hk` | `GET/PUT /api/housekeeping/policy`; `POST /api/housekeeping/stay-linen` | Linen/deep every N. Stay linen override on reservation card Additional. `/settings/hk-policy` redirects here |
| `/settings/policies#laundry` | same `GET/PUT /api/housekeeping/policy` | Laundry intake ANY/WINDOW, closed days, due promise, express switch |
| Room axes | `Room.hkCondition`, `Room.inventoryStatus` | ADR hotel-housekeeping-nafta-ops. FO cannot PATCH cleanliness on `IN_HOUSE` (`OCCUPIED_HK_LOCKED`) |

Sidebar IA (URLs flat): floor work top-level; **HK staff** = maids → rotation (weekly roster lives under **Schedules**, last before Settings); **Minibar** = minibar + `/settings/stock` (not consumption); **Guest services** = laundry + lost & found. Secondary HK list tables use kit `DATA_TABLE_SHELL_CLASS` + `DATA_TABLE_*` (not bare `rounded` borders). Canon: [`doc/HK-NAFTA-OPS.md`](../../doc/HK-NAFTA-OPS.md) · [`doc/MENU-IA-CANON.md`](../../doc/MENU-IA-CANON.md).

## Front office chain

| Route | API | Role |
|-------|-----|------|
| Staff `/login` | `POST /api/auth/login`; `getSatelliteSession` reads the cookie | Middleware stamps `x-user-id`, `x-user-role`, `x-era-organization-id` from the token |
| /fo/availability | GET /api/fo/room-type-availability, GET /api/fo/sellable | Avl = base−inventory (may be negative into overbook); Sold/Phys Occ; one-pass inventory+stop-sell load; Opera: unassigned=charged, assigned=door; create preview still sellable (base+overbook); `?salesContractId=` → contract allotment; hotel-noon night |
| /fo/reservations | reservations grid | Stay list — `GET /api/reports/reservations-grid` paged `{ items, total, page, pageSize }` (+ flattened `checkInBusinessDate`/`checkOutBusinessDate`); default page size **100**; chip `queue` (bookings = open arrivals from today, Baku day; `overdue=1` for the night-audit tail; `realizedArrivals` after In-house = IN_HOUSE\|CHECKED_OUT with `Stay.checkInBusinessDate` = open business day; `realizedDepartures` = CHECKED_OUT with `checkOutBusinessDate` = open business day; wall `actual*` unchanged; date pickers hidden on those chips); **Giriş/Çıxış** prefer business stamps when present else planned (sort same); default sort is room number; leading № is display-only (continues across pages, not a sort key — API ignores `sort=rowNo`); party channel column joins walk-in/agency/OTA **and** company when both set (` · `); `q` also matches company code/name; guest column = `guestSegments` (names joined with ` / `, departed muted+strike); adults then children columns; click=select / dblclick=card; Res. ID shows `id.slice(0,8)` and copies that short id; `EraListWorkspace`; notes column penultimate; `q` + `noteQ` + `hasNotes`; sort=`children`/`child` ranks by child count |
| /fo/in-house | `GET /api/reservations?status=IN_HOUSE&includeParty=1` | Live party rows (adults+children, departed omitted); Giriş/Çıxış prefer stay business stamps when present (same as reservations list); guest without `guestId` is plain text; Res. ID column copies `reservationId.slice(0,8)` (same as reservations list); dblclick → stay card; folio / guest card actions; link to `/reports?report=in-house` |
| /reports/payment-voids | `GET /api/reports/payment-voids` | Deleted folio payments (reason required). Same rows as the folio Deleted chip |
| /fo/room-plan | room-plan API | Timeline bars; share twin N lanes without overlay; bed = per-night free; EW day-state + occupancy-frame strokes; OOO/OOS hidden |
| /fo/rack | rack | Door tiles; From–To in-house + arrivals in the interval; assigned-not-received is Reserved without a name |
| Shared twin assign | `shareEligible` on `POST/PATCH /api/reservations`, `POST …/assign`; break share via PATCH | Union singles; M/F pool; N lanes; ADR `hotel-shared-twin-assignment.md` |
| Stay amendment | `POST …/relocate` (comp), `POST …/amendments`, `POST …/pricing/spread`, `GET …/room-changes`; date amend via `PATCH` reservation-full → `SATELLITE_HOTEL_STAY_PRODUCT_CHANGED` (checkIn/checkOut) for clinic quota recalc (CLI-51) | Door vs paid product from date; ADR `hotel-stay-amendment-and-pricing.md` |
| Depart guest | `POST /api/reservations/:id/pax/:paxId/depart` → `SATELLITE_HOTEL_GUEST_DEPARTED` | Exclusive party only; stay IN_HOUSE; ADR `hotel-reservation-card-and-party-ops.md` D4 |
| Move guest | `POST /api/reservations/:id/pax/:paxId/move` → `SATELLITE_HOTEL_GUEST_MOVED` | Sibling `ReservationGroup` only; stable paxKey |
| Swap rooms | `POST /api/reservations/:id/swap-room` | Any two in-house doors; no empty room; class difference asks who pays |
| Share rooming queue | `GET /api/fo/share-rooming-queue`, `GET /api/fo/share-rooming-suggestions` | **API-only** (no FO screen); not required for HOT-FO-03 SHIPPED |

## hotel_distribution (H-BL-30)

| Route | API | Role |
|-------|-----|------|
| `/distribution/contracts` | `GET/POST /api/admin/contracts` (`companyId`/`agencyId`/`status`), `GET/PATCH /api/admin/contracts/:id` (Activate/Cancel/Expire), `?utilization=1`, allotments CRUD | B2B sales contracts — DRAFT-first, explicit party type (no silent Agency), icon row actions; terminal = notes/externalRef + read-only allotments |
| `/distribution/travel-agencies` | `GET/POST /api/admin/travel-agencies` | Travel agent master (commission + settlementMode) |
| `/distribution/agency-commission` | `GET/POST /api/distribution/agency-commission/*` + internal `commission-paid` / `commission-offset-applied` | Agency commission payable AP (HOT-AG-COMM-01…04); not City Ledger AR |
| `/distribution/companies` | `GET/POST /api/admin/companies` | Corporate master (settlementMode, no commission) |
| `/distribution/allotment-blocks` | `GET/POST /api/admin/allotment-blocks`, `GET/PATCH …/:id` (+`?pickup=1`), `POST …/:id/pickup` | Corporate blocks + pickup to booking |
| `/distribution/channel` | `GET/PUT /api/channel/binding`, `GET/POST /api/channel/*`, health, ota-cancel, sync push/pull; `POST /api/integrations/channex/webhook`; cron `channel-ari-drain` | Local CM (HOT-CH-01); Channex binding + ARI queue (HOT-CH-02 STUB until live UAT). Webhook / IBE key → binding found per pool org (orch registry / process org) with the tenant filter on; registry down → 503 |
| `/b2c` | `GET /api/public/v1/availability`, `POST /api/public/v1/holds`, `POST /api/public/v1/bookings` | Direct IBE (HOT-IBE-01); legacy `/api/public/booking/rates` → 410 |
| Groups / booking envelope | `GET/POST /api/reservation-groups`, `POST /api/reservation-groups/book`, `GET/PATCH/POST /api/reservation-groups/:id` | Booking = group; `/book` = envelope + N stays; POST id = add RoomStay |
| Add room from stay | `POST /api/reservations/:id/add-room` | Ensure Booking group if missing, clone sibling RoomStay |
| Cutoff release | `POST /api/cron/allotment-block-cutoff` | HEADLESS soft-release past cutoff; Wave 4 `runCronForEachTenant` → `byOrganization` |
| Reservation card | `salesContractId` on `POST /api/reservations`, `PATCH …/full` | Tag booking under contract; StaysBar + names-incomplete gate |
| Stay billing + tariff journal | `billingMode` on `POST /api/reservations` and `PATCH …/full` | `NORMAL` / `COMP` / `HOUSE`. Tariff change appends `StayTariffChange`. Medical plans require a guest package; `WALKIN` does not |
| Stay split | `POST /api/reservations/:id/stay-split` | Second room segment from a date inside the stay; door or type quota |
| Cancel / no-show | `PATCH /api/reservations/:id/cancel` `{ noShow? }` | CONFIRMED/OPTION only; yellow cancel before arrival, red no-show from arrival |
| Undo checkout | `POST /api/reservations/:id/undo-checkout` `{ reason }` | Before NA → IN_HOUSE (no HK rewrite); after NA → CONFIRMED |
| Delete empty stay | `DELETE /api/reservations/:id` `{ reason }` | OPTION/CONFIRMED + empty folio; `RESERVATIONS_CANCEL` |
| Guest overlap warn | `GET /api/reservations/:id/guest-overlaps` · `GET /api/reservations/guest-overlaps?guestId&checkIn&checkOut` | Same guest on two stays is allowed; warning only |
| Desk quick profile | `POST /api/fo/quick-profile` | Incomplete agency (name+phone) or company (name+VÖEN) from the reservation card. No commission, settlement, or contract |
| `/admin/contract-pricing`, `/admin/contracts` | redirect | Legacy → `/distribution/contracts` |
| `/reports/agency-ledger`, `/reports/agency-profitability` | Finance city ledger reports | Agency AR boundary |

## hotel_agency_portal (HOT-AGP)

| Route | API | Role |
|-------|-----|------|
| Orchestrator `/agency/login` | CP agency account + grants | Password login + property picker |
| Hotel `/agency/*` | `POST /api/auth/agency-sso/exchange`, `/api/agency/*` | Extranet after agency SSO (`era_agency_session`); routes read it with `requireAgencyPortalSession` (agency session org + `hotel_agency_portal` for that org) |
| `/fo/agency-inbox` | `GET/POST /api/fo/agency-inbox` | Staff confirm/decline OPTION (hotel_core + portal SKU) |
| Travel agency invite | `POST /api/admin/travel-agencies/:id/portal-invite` | SatAdmin; requires VÖEN + `hotel_agency_portal` |

See ADR [`docs/adr/hotel-agency-portal.md`](../adr/hotel-agency-portal.md).

## hotel_banquets (H-BL-31)

| Route | API | Role |
|-------|-----|------|
| `/banquets` | `GET/POST /api/banquets` | BEO list + create |
| `/banquets/[id]` | tabs: lines, resources, staff, settlement | Event order detail |
| `/banquets/[id]/lines` | `POST /api/banquets/:id/lines` | Menu / AV / room rental lines; `kind` = active `EVENT_LINE_KIND` lookup (400 otherwise) |
| `/banquets/[id]/resources` | `POST /api/banquets/:id/resources` | Saloon / breakout calendar |
| `/banquets/[id]/staff` | `POST /api/banquets/:id/staff` | Staff assignments |
| `/banquets/[id]/settlement` | master folio planned vs actual | Settlement tab |
| `/banquets/calendar` | `GET /api/banquets/calendar` | Multi-saloon month view |
| `/banquets/reports/profitability` | `GET /api/reports/event-profitability` | Event P&L |

Cross-app: fb-pos tickets with `beoId` — extras only on event day; base package on PMS master folio.

## MDM guest identity (W4)

| Route | API | Role |
|-------|-----|------|
| Guest card Details tab | `GET /api/mdm/person-ops-profile?globalPersonId=` | Masked FIN/passport from MDM |
| Guest card merge | `POST /api/mdm/person-merge` | Foreigner → citizen FIN merge |
| Guest create/edit | `POST /api/guests`, `PATCH /api/guests/:id/full`, `POST /api/guests/:id/contacts` | Transient identity → `linkPersonIdentity`; no local FIN/passport columns. Phone polish via kit `normalizePersonPhone` (nationality region; Guest.phone + MOBILE/PHONE/WHATSAPP; nationality-only PATCH re-polishes) |
| Passport MRZ | `POST /api/guests/mrz-match` | Super-admin only. Photo or PDF (first page via pdfjs → `/pdf.worker.min.mjs`; Docker builder/dev run `scripts/copy-pdf-worker.mjs` because deps use `--ignore-scripts`). Crop on guest card and stay guest row (pointer draw, skew angle −45…+45, min 8px, img not draggable). `GuestDocument.mrzNameField` stores raw ICAO name. Match: raw MRZ → passport → exact name → translit/typo/metaphone confirm-only. Catalog `hotel_passport_scan` does not unlock the button |
| Guest app link | `POST /api/guest-app/reservations/:id/pax/:paxId/link`, `…/unlink`, `POST /api/guest-app/exchange`, `GET /api/guest-app/trip` | Nest guest routes (`nest/guest-app-routes.ts`). Desk QR / 6-digit, 2 min, one use; one device; trip pack booking+transfer. HOT-GUEST-APP-01 |
| Guest questionnaire | `GET /api/guest-app/reservations/:id/questionnaire`, `PATCH /api/guest-app/questionnaire` | Same check-in gaps; locked after IN_HOUSE. Live MRZ frame on Guests tab (`MrzLiveFrame`). HOT-GUEST-APP-02 |
| Guest booking request | `POST/GET /api/guest-app/booking-requests`, staff answer + `/fo/guest-requests` | Request only (not live rate sale). HOT-GUEST-APP-03 |
| Guest stay orders | `POST/GET /api/guest-app/orders`, staff patch status | HOUSEKEEPING…ARRIVAL_TIME; offline QUEUED. HOT-GUEST-APP-04 |
| Guest Care proxy | `GET /api/guest-app/care/timetable|results|episodes` | Hotel Nest → clinic S2S; empty when unconfigured. HOT-GUEST-APP-05/06 |
| Guest family grant | `POST /api/guest-app/family-grants`, staff confirm | Timetable only after desk confirm; no results. HOT-GUEST-APP-07 |
| Guest phone OTP | `POST /api/guest-app/auth/phone/start|verify`, `…/auth/confirmation` | GuestNotifyAdapter; SMS/WA STUB; limited confirmation pack. HOT-GUEST-APP-08 |
| Guest folio / board | `GET /api/guest-app/folio`, `GET /api/guest-app/board` | Own folio lines (open/settled); meal entitlements. HOT-GUEST-APP-04/10 |
| Guest bell inbox | `GET/PATCH /api/guest-app/messages`, staff `POST …/pax/:paxId/messages` | RECEPTION/CLINIC/MARKETING; mute marketing on phone. HOT-GUEST-APP-09 |
| Guest transfers | `GET /api/guest-app/transfers` | Open transfers for the stay session |
| Guest laundry | `GET/POST /api/guest-app/laundry` | Active price list and a ticket on the stay room |
| Guest tours | `GET/POST /api/guest-app/tours` | Open departures in the stay window and a booking |
| Guest list | `GET /api/guests?q=&page=&pageSize=` | Paged `{ items, total, page, pageSize }`; UI `EraListWorkspace` |

Env: `ERA_HOTEL_GUEST_MDM_STRICT=true` in production templates (see `docs/ECOSYSTEM_URLS.md`).

## CP workforce staff provision (Plan C)

| Route | API | Role |
|-------|-----|------|
| (event consumer) | `POST /api/integration/staff-provision` | `enterRequestTenant`; scrypt User hash; keyed on `cpEmploymentId` |
| (internal bind) | `GET/POST /api/internal/v1/organization/bind` | Orchestrator Sync — persist deployment `organizationId` (ADR satellite-organization-bind) |
| (clinic cutover glue) | `GET /api/internal/v1/stays/by-external-ref` | Clinic `#21` — Elektraweb RESID/RESNAMEID → `Guest.globalPersonId` (Bearer event token) |
| (revenue catalog) | `GET /api/internal/v1/revenue-codes` | Active `RevenueCode` `code` + `name` for department satellites (Bearer event token) |
| (consumption journal) | `POST /api/internal/v1/consumption` | Clinic consumables for the night-audit quantity lines. Same bearer token. A closed business date lands on the open day. |
| (folio received) | `POST /api/internal/v1/folio-charges/received` | Clinic check-in marks the existing folio line received. Lookup accepts the shared key and an old `pay-` prefix |
| (clinic checkout) | `GET /api/reservations/[id]/clinic-checkout` | Medical rate only. Proxies clinic stay procedures; planned paid lines block checkout |
| (checked-out fact) | `POST /api/internal/v1/reservations/checked-out` | Clinic cron asks which reservation ids are already CHECKED_OUT |
| (clinic stay sync) | `POST /api/internal/v1/reservations/clinic-sync` | In-house medical guests plus which of the clinic's open stays are CHECKED_OUT. Bearer event token. ADR hotel-clinic-lifecycle-outbox |
| (old held rows) | `POST /api/reservations/[id]/deposits/apply` | Moves existing HELD rows once onto a blue room payment. New money is not written there. The cashier returns a remainder from the blue line |
| Medical SKU dual-run (HOT-PKG-02) | `medical-package-resolve.service` + `GET /api/clinic-program-codes` + `reservation-notes` import + bridge note upsert; stamp `ReservationGuest.medicalPackageCode` | Extra Req `ERA-PKG` / agency → clinic `programCode`; not EW Rate Code. Guest column uses the clinic template list when the clinic answers; the four SKUs are the fallback. A clinic template on an Infotur tariff stamps that code. FO: `doc/nafta/ERA-PKG-FO-CHEATSHEET.md` |
| Composed package sell (HOT-PKG-03) | `nafta-package-compose.service` + `syncComposedDailyRates`; `STANDART_COMPANION` pricing component (96); night audit on resolved SKU; FO reservation card pricing tab `packageCompose` | Wave D; not SHIPPED |
| Per-pax lifecycle (HOT-PKG-04) | check-in **N events** per `ReservationGuest` (`programCode` + `paxKey` + `globalPersonId`); each event is a `clinic_lifecycle_outbox` row retried until ack; clinic opens one episode per pax | Wave E; share rooms stay two reservations |
| (clinic cutover glue) | `GET /api/internal/v1/guests/by-identity` | Clinic `#21` — name + birthDate + optional phone → `Guest.globalPersonId` |
| (placement slice) | `POST /api/internal/v1/placement/export-slice`, `…/import-slice`, `GET/POST …/preflight` | OrgFullSliceV2 (all `organizationId` models via DMMF) + storage stub + migration-hash/disk preflight (AC-CP-TOPO Scaffold ✅ still open) |
| (request org) | `src/lib/request-organization.ts` | SHARED ops stamps: ALS/`requestOrganizationId` (not process bind) |

Policy: hire master = orchestrator CP; hotel admin user create remains secondary seat guard only.

## Settlement hub (unified Front Cash)

| Route | API | Role |
|-------|-----|------|
| `/front-cash/pending` | `GET /api/settlement/pending`, `POST …/[id]/pay`, `POST …/basket/pay`, `POST …/[id]/void` | Receipt modal (qty/item/amount); CASH/CARD pay runs `ensureOpenCashShift` (same as folio). Basket pay when shared `basketRef`. Unpaid void stays local; paid clinic void before check-in → clinic hotel-void |
| (API) | `GET/POST /api/cash/shifts` (`?action=close`) | Explicit CashShift open/close; money paths prefer ensure-open primary |
| `/front-cash/folio-balances` | `GET /api/front-cash/folio-balances?tab=` | Reservation with folio balances (HOT-CASH-07) |
| `/front-cash/folio-journal` | `GET /api/front-cash/folio-journal?from&to` | Daily folio journal (HOT-CASH-08); mutations are modals on the reservation card Folio tab |
| `/front-cash/desk` | `GET/POST /api/front-cash/desk` | Business-date rows by cash-point department. Empty tenders hidden. Lock closes a row. Double-click opens the employee journal |
| `/front-cash/transactions` | `GET /api/front-cash/journal` | Day journal for night-audit report 05. Not in the cash menu |
| `/settings/departments` | `GET/POST /api/master/departments`, `PATCH /api/master/departments/:id` | Department catalog. `cashPoint` HOTEL / FNB_POS / CLINIC / RETAIL is the drawer |
| `/front-cash/debts` | `GET /api/front-cash/guest-debt`, `POST /api/front-cash/guest-debt/:id/pay`, agency and company ledger panels | One debts screen. Chips: personal (`GuestDebtPayment` reduces the checkout balance; cash, card + terminal, or bank transfer), agency, company. `/front-cash/guest-debt` redirects to `?kind=guest` |
| `/front-cash/agency-ledger` | agency ledger + statement lines + `GET/POST /api/agencies/[id]/city-ledger-snapshot` | Agency CL (HOT-CL-03); Finance re-push (HOT-CL-04) |
| `/front-cash/company-ledger` | company ledger + `GET/POST /api/companies/[id]/city-ledger-snapshot` + POST settlement 409 | Company CL uses the same gate and snapshot event (`companyId`); Finance-only settle |
| `/front-cash/unsettled-departures` | `GET /api/front-cash/unsettled-departures`; retry `POST /api/folios/[id]/retry-cl-invoice` (same VÖEN-card rule as night audit; missing card stays PENDING_AR) | CHECKED_OUT + `checkoutSettlementStatus` PENDING/INVOICED |
| `/agency/ledger` | `GET /api/agency/ledger` (session-scoped) | Portal own CL statement (HOT-AGP-04); read-only |
| `/folio/[reservationId]` | redirect → room plan `?folioStay=` | Opens the reservation card on the Folio tab. Settle, deposit, void, and payment run in modals (HOT-CASH-01) |
| `/night-audit` | pending count badge + NA pre-check / run | Night Audit core (HOT-NA-01); the run button confirms the business date being closed and a second start is refused while the date is locked; polish H-BL-44. When `requireEqaimeForDayClose` is on, the run asks Finance and stays open while a registered invoice has no e-qaimə number |
| `/night-audit/reports` | hub (P1 grids + no-show / room-move / VIP + ops) | EOD ops grids (HOT-NA-03); Management pack deep-links → `/reports` (HOT-RPT spec) |
| `/night-audit/reports/[report]` | `GET /api/night-audit/eod-reports?type&date` | cancelled / created / folio-transactions / room-price-control / no-shows / room-moves / vip-in-house (+ CSV) |
| `/night-audit/reservation-updates` | `GET …/reservation-updates?from&to&action&format=csv` | Not in the night-audit menu. Linked from the EOD pack. Filters + CSV (HOT-NA-04) |
| `/night-audit/year-end` | `GET|POST /api/night-audit/year-end` | Last day only on closed 31 Dec; first day only on 1 Jan. Hotel calendar seal, not finance GL close |
| `/night-audit/logs` | `GET /api/night-audit/runs` | End of day logs |
| `/night-audit/inhouse-daily` | in-house daily report (`?date=`) | NA report 01 |
| Bridge in | `POST /api/settlement/pending` | fb-pos / clinic / retail pending with sku, qty, revenue code (required when amount ≠ 0; `POS_BRIDGE_SECRET`) |

Env: `FNB_POS_URL`, `CLINIC_URL` for settlement-confirmed callbacks. ADR: `docs/adr/unified-settlement-hub.md`.

## hotel_transfers / hotel_banquets (MVP)

| Route | Status |
|-------|--------|
| `/transfers` (`/transfers/airport` → `?hasFlight=1`; `?reservationId=`) | SHIPPED — folio `TRANSFER` on complete, cancel/void, day-board print (HOT-XFER-01); stay lifecycle (cancel auto, date ASK, early-out OUT C); card chips. ADR `hotel-transfer-tour-stay-lifecycle`. |
| `/tours` (roster/edit modals; legacy `/tours/[id]` → `?roster=`), bare `/tours/[id]/print`, `/fleet`, `/settings/policies#tours` | SHIPPED — boarding roster + `TOUR` folio + fleet + `TourOpsPolicy` (HOT-TOUR-01); RESERVED drop on stay cancel/early-out. Spec: [`doc/TOURS-NAFTA-OPS.md`](../../doc/TOURS-NAFTA-OPS.md) · ADR `hotel-guest-tours` + stay-lifecycle. |
| `GET /api/transfers/stay-open`, `POST /api/transfers/stay-preview`, `POST /api/transfers/stay-apply` | Stay mobility sync for transfers (+ open tours for card chips) |
| `/banquets*` | SHIPPED — BEO + printable day sheet + preferred folio (HOT-BEO-01); not full Opera S&C |
| Reservation card folio routing | `GET/PUT /api/reservations/[id]/folio-routing` | Stay overrides (HOT-CL-01) |
| Reservation room payer / gross-net | `POST /api/reservations`, `POST /api/reservation-groups/book`, `PATCH /api/reservations/[id]/full` (`roomPayer`, `commissionBasis`, `commercialAmendMode`) | Card **Travel agent / Company** group-box; payer and Gross/Net on one row; contract locks basis. Müqavilə when AGENCY/COMPANY only (list scoped to that payer if both party set). NET discounts the ROOM post and the package night that replaces it. ADR hotel-room-payer-and-commission-basis |

## FO money / City Ledger (P5 — shipped 2026-08-03)

| Capability | Coverage | Backlog |
|------------|----------|---------|
| Transfer to CL at checkout | HOT-CO-02 | H-BL-40 |
| Deposit settle / checkout | HOT-CASH-03 | H-BL-41 |
| Payment refunds | HOT-CASH-04 | H-BL-42 |
| Discounts at settle/CO | HOT-CASH-05 | H-BL-43 |
| NA polish | HOT-NA-02 | H-BL-44 |
| Per-guest folio close | HOT-CO-03 | H-BL-45 |
| Agency settlement ops | HOT-AG-02 | H-BL-46 |
| List filters | HOT-UI-01 | H-BL-47 |
| Finance AR terms/aging/match | HOT-CL-05 | H-BL-48 |
| Early unused-nights refund | HOT-CO-04 | H-BL-49 |

**Routes:** `GET /api/payment-methods` (org Sync catalog; guest=1), `POST|GET /api/reservations/[id]/deposits`, `GET /api/reservations/[id]/deposit-targets` (HELD on that stay and guest), `POST /api/folios/deposits/transfer`, `POST /api/reservations/[id]/check-out` (`surplusAction` REFUND|CARRY) (`transferToCityLedger`, `moveGuestDebtToPayer`, `transferToGuestDebt` + note, unused nights opts; clinic `POST stay-procedures` clears future extras / package seats then voids matching charges), `GET /api/reservations/[id]/early-checkout-preview`, `GET|POST /api/reservations/[id]/missed-nights` (night auditor only; posts onto the open business date), `GET /api/reservations/[id]/journal` (same `SatelliteAuditLog`; event list + labeled expand; `section`/`source` filters; IP only with settings permission), `POST /api/folios` (Accept payment: cashier `paymentCategory` LODGING|CLINIC|FB|OTHER via `postStayCategoryPayment`; legacy article path kept), `POST /api/folios/category-refund` (mid-stay return of unused credit in one category+pocket via `refundStayCategoryCredit`; header + folio cash bar `FolioCategoryRefundModal`), `POST /api/folios/settle` (cash/fiscal outside DB interactive txn; DEPOSIT/discount, FIFO allocation), `POST /api/folios/charges/[chargeId]/transfer`, `POST /api/folios/charges/[chargeId]/pay` (Bu sətri ödə / `FolioPayLineModal`; GUEST open folio only), `POST /api/folios/charges/[chargeId]/void` (reason required), `POST /api/folios/charges/[chargeId]/adjust` (counter-line, original charge stays), `POST /api/folios/payments/[id]/refund` (reason required), `POST /api/folios/[id]/close`, `GET|POST /api/agencies/[id]/settlement`, **`POST /api/internal/v1/city-ledger/payment-applied`** (Finance → hotel; Bearer event token; HOT-CL-07). UI: reservation card Folio tab modals (`/folio/[id]` redirects there); one check-out dialog `FolioCheckoutModal` from the folio tab, the room rack, and the card stay action (blocks only for folios in debt: guest = pay now or leave debt on guest with a note; agency/company = pay now on that folio with cash, card + terminal, or bank transfer, or City Ledger; nothing preselected). `transferToCityLedger` must be `true` explicitly; unresolved agency/company debt returns 409 `PAYER_DEBT_UNRESOLVED`; `/reports/agency-ledger`, `/operations` polish. Finance: `/reporting/aging`, `/sales/invoices/allocate` (+ bank match → hotel callback). Card tender requires an explicit bank terminal once BANK_POS rows exist. ADR: `docs/adr/hotel-folio-desk.md`, `docs/adr/satellite-peer-url-resolution.md`.

**UAT:** `doc/UAT-SMOKE.md` §27 P5 FO money. Unused-nights refund: §33.

ADR: `docs/adr/hotel-city-ledger-and-fo-money.md`. Early leave: `docs/adr/hotel-early-checkout-unused-nights.md`. Boundary: `docs/HOSPITALITY_FINANCE_BOUNDARY.md`.
See also: `doc/BACKLOG-PRODUCTION.md` § P5 · `docs/COVERAGE_MATRIX.md` HOT-CASH/CO/CL/NA/AG/UI.

## Pricing components / BAR accounting base (2026-08)

| Route | API | Role |
|-------|-----|------|
| `/settings/policies#pricing` | `GET/PATCH /api/admin/pricing-policy` | Feature flags: occupancy / load yield / child absolute. `/settings/pricing-policy` redirects here |
| `/settings/pricing-components` | `GET /api/admin/pricing-components`, `POST …/[code]/versions` | Versioned service fee, meals, COGS (+ history/audit) |
| `/settings/seasons` | `GET /api/admin/price-seasons`, `PATCH …/[id]` | High/low season dates. Saving rewrites `effectiveFrom`/`effectiveTo` on sell cells of that season |
| `/settings/package-prices` | `GET/POST /api/admin/rate-plans/[id]/sell-versions` | Package sell grid by season, room type, meal, adults |
| `/settings/sanatorium-packages` | `GET/PATCH /api/admin/sanatorium-packages`, `POST …/sync`; FO `GET /api/fo/sellable-packages` | Hotel `HotelSellablePackage` catalog (gate `hotel_medical_sanatorium`); sync min/max from clinic |
| `/settings/daily-prices` | same sell-versions API | Daily grid for `WALKIN` (opens on that plan; `DAILY RATES` stays in the filter). Guest MEDICAL column from hotel catalog (≥2 active); Infotur = stay tariff |
| `/distribution/travel-agencies` | travel-agencies API | Agency name / `medicalPackageCode` are **not** package SoR (retired). `/settings/agency-medical-sku` redirects here |
| `/settings/bar-calendar` | BAR rates API | Accounting BAR grid + recommended extra-adult from components |
| `/settings/child-matrix` | `GET/POST /api/admin/child-matrix`, `PATCH/DELETE …/[id]` | Child age bands (% / absolute / freeCount); legacy `/distribution/child-matrix` redirects |
| `/settings/yield-rules` | yield-rules API | Load-based % (applied only if policy flag ON); legacy `/distribution/yield-rules` redirects |
| `/executive/unit-economics` | `GET /api/executive/unit-economics` | HOT-UE-01 Phase A proxy CPOR + floor risk |
| `/fo/status` | `GET /api/fo/status-dashboard` | Əsas menu, second item. Default `date` = open business day (not wall Baku). Elektra hotel dashboard: in-house / arrivals / departures / end of day, HK and occupancy, 9-day forecast, month-to-date sales. **Realized** arrivals/departures use `Stay.checkInBusinessDate` / `checkOutBusinessDate` (same as list chips); list table arrival/departure cells prefer those stamps when present; **expected** still planned CI/CO. ADR hotel-fo-business-day-checkin-out |
| `/fo/reservation-times` | `GET /api/reports/reservation-times` | Day filter = CI/CO business stamps; time columns = wall `actual*`. Defaults from `/api/business-date` |

ADR: `docs/adr/hotel-bar-accounting-vs-package-sell.md`, `docs/adr/hotel-occupancy-and-load-pricing-flags.md` · Nafta: `doc/nafta/BAR_DERIVED_2026.md`

## Management reports (HOT-RPT — W1 API)

SSOT: [`doc/MANAGEMENT-REPORTS-CATALOG.md`](../../doc/MANAGEMENT-REPORTS-CATALOG.md) · menu [`doc/MENU-IA-CANON.md`](../../doc/MENU-IA-CANON.md) §2.16.

| Route | API | Role |
|-------|-----|------|
| `/reports` | `GET /api/reports/{slug}/layout?from&to&lang[&dim]` → `{ layout }`, `GET .../pdf`, `GET .../xlsx` | One workspace: grouped list, Start/End always visible, period radios (manual edit clears the radio), Show, PDF and Excel. Screen, PDF and Excel render the same `ReportLayout` sections (`src/lib/reports/layouts/*`). `GET /api/reports/{slug}` is an alias of `/layout`, shadowed by static routes such as `guest-demographics`. Category hubs and old slug URLs redirect here. |
| `/reports/analytics` | booking analytics API | Under Reports (not a catalog slug, no PDF). Booking sources, cancellations, guest demographics |
| `/reports/guest-dedup` | `GET /api/admin/guest-dedup/summary`, `POST /api/admin/guest-dedup/merge`, `POST /api/admin/guest-dedup/dismiss`, `PATCH /api/guests/:id/full` | Duplicate groups by phone, registry person, passport, FIN, email, name plus birth date (case and hyphens folded), surname plus birth date, surname plus the last 9 phone digits, document plus citizenship, one-letter name slip, or Latin metaphone. A shared passport with different names is flagged. Filter by rule. Edit first name, last name, phone, and birth date on the card; passport and FIN stay read-only. Keep-this-card merges the others. Not-the-same-people hides the group. Read = `REPORTS_READ`; merge, dismiss, and edit = `RESERVATIONS_WRITE` |
| `/reports/occupancy/grid` | `GET /api/reports/occupancy` | Under Reports (not Tools). Room-type occupancy grid, color legend (not a catalog slug) |
| `/reports/nightly-pack` | `GET /api/reports/{slug}/layout`, `GET /api/reports/pack/download?businessDate=&lang=` | Morning pack: nine forms for the last closed audit (each on its `resolveDateMode` ending on that day), including `police-list`, ZIP for that date |
| `/settings/policies#reports` | `GET/PUT /api/admin/report-pack` | SatAdmin pack membership. `/settings/report-pack` redirects here |
| `/settings/policies#letterhead` | `GET/PUT /api/hotel/profile`, `GET/POST/DELETE /api/hotel/profile/logo` | Print letterhead on every report PDF/Excel and the HK floor sheet. Prefer Sync `orgProfile` for address/phone/email/website/logo (CP-ORG-PROFILE-01); `printName` / bed capacity stay local. When CP cache has those fields, UI/API lock them and logo upload/delete returns 400. Logo file under `HOTEL_DATA_DIR` (default `./data`). Write = `MASTER_DATA_MANAGE`. PUT is partial: an omitted field keeps its value, an empty string clears it. First save without a profile takes the active room count as `roomCapacity` and `HOTEL_PROPERTY_CODE` as the property code |

## Settings / RBAC (HOT-RBAC-01)

| Route | API | Notes |
|-------|-----|-------|
| `/admin/audit` | `GET /api/admin/audit?entityType&entityId&action&dateFrom&dateTo&userId` | SatAdmin mutation audit (`api:reports.read` / `screen:reports` — **not** `SCREEN_ADMIN`). Layer A `HTTP_MUTATION` + Layer B. UAT open — not SHIPPED. ADR era-mutation-audit-standard |
| `/admin/links` | `GET/PATCH /api/admin/links` → CP `/v1/internal/channels` | Integration channels vitrine (money routing + inbound ACCEPTOR disable). CP-CHANNELS-01; UAT open |
| `/settings/access` | `GET/POST /api/admin/roles`, `GET/PATCH …/[code]/permissions`, `PATCH/DELETE …/[code]`, `POST /api/auth/session/refresh-permissions`, `GET /api/internal/v1/workforce/roles` | Role×permission matrix plus a searchable extra-action field. `api:reservations.agency_pick` and `api:reservations.company_pick` open the booking name lists without `api:reports.read`. `admin:access_manage`; system seed `ensureSystemHotelRoles`; role code+name pushed to CP catalog (ADR cp-workforce-satellite-role-catalog) |
| `/settings/users` | `GET/POST /api/admin/users`, `PATCH …/[id]` | Local logins; workforce (`cpEmploymentId`) name and password stay on provision. Position is `User.positionTitle` |
| `/settings/logins` | `GET /api/admin/user-logins?q&from&to` | Successful staff and SSO sign-ins (`UserLogin`). `q` matches login, name, or IP; `from`/`to` are Asia/Baku days (swapped if reversed) |
| `/settings/integration` | integration settings API | `?view=events` outbound, `?view=gl` revenue→GL + system role per code (`PUT /api/master/revenue-gl-mappings` `{ revenueCodeId, glAccountCode?, systemRole? }`; active flag via `PATCH /api/master/revenue-codes/:id` `{ active }`; `RevenueCode.allowManualCharge` / `allowManualPayment` gate Extra charge / prepay pickers; roles in `src/lib/revenue-code-match.ts`, lookup `requireRevenueCodeByRole` / `findRevenueCodeByCode` in `src/lib/revenue-code-token.ts`), `?view=journal` outbound journal (external ERP webhook, default off). |
| `/settings/import` | `GET/POST /api/import*` | `api:import.elektraweb` ∩ `hotel_migration_pro` (not role-name allowlist) |
| Elektraweb bridge | `/api/integrations/elektraweb-bridge/*` | Staff: DB grant `api:integration.elektraweb_bridge` ∩ policy; S2S `role=bridge` |
| `/settings/ops-wipe` | `GET/POST /api/admin/ops-wipe` | Platform super-admin only (`PLATFORM_SUPER_ADMIN_EMAILS`); session org only; checkboxes, unchecking a child clears parents it references (server reapplies); confirm `WIPE` deletes the checked rows. CLI `scripts/ops/wipe-hotel-ops-transactional.ts` calls the same service with no selection and wipes the whole bucket. Keeps master data; audit `OpsWipe` |
| Role clone / matrix Save | `POST /api/admin/roles`, `PATCH …/permissions` | Stamp `permissionCatalogVersion` so ensure does not restore stripped Wave-1 keys |
| Staff `/login` / SSO | JWT `permissions[]`; ensure system roles + `permissionCatalogVersion`=3 (`screen:*` + `api:*`) | Hotel_Admin does **not** bypass matrix; page middleware fail-closed inventory |

**Page map:** `src/lib/auth/page-route-permissions.ts` — every staff `app/**/page.tsx` must map (test: `hotel-page-route-inventory.spec.ts`).

## Master data / concierge catalog (2026-10)

| Route | API | Notes |
|-------|-----|-------|
| `/settings/master-data` | `/api/master/{room-types,inventory-caps,lookups,rate-plans,revenue-codes,room-views,bed-types}` (+ `[id]`) | Tabs: room types → dictionaries → rooms → rate plans → revenue → lookups. Room types carry `overbookAllowance`; `GET/PATCH /api/master/inventory-caps` is the house allowance and the quota-change journal. Optional `nameAz/nameRu/nameEn` on all six catalogs; UI labels via `catalogLabel(row, locale)` (`src/lib/catalog-label.ts`). NATIONALITY seed names come from `@era/satellite-kit/catalog/iso-countries` |
| `/concierge` | `GET /api/concierge`, `POST` `action: createProduct` | Product catalog + orders; category = `CONCIERGE_CATEGORY` lookup (`CatalogField`); write needs `RESERVATIONS_WRITE` |
| Elektraweb revenue / sell path | `src/lib/integration/elektraweb-revenue.ts`, `elektraweb-sell-path.ts` | One adapter each for Excel import + live bridge; channel rate codes → BAR + OTA source + channel agency. Reclass: `scripts/ops/reclass-elektra-rate-channels.ts` |

## Related docs

- `doc/nafta/B2B-GATE.md` — Nafta P4 gate defaults
- `docs/adr/hotel-b2b-sales-contracts.md` — contract + allotment ADR
- `docs/adr/hotel-city-ledger-and-fo-money.md` — FO money + CL ops vs Finance AR
- `docs/adr/hotel-bar-accounting-vs-package-sell.md` — BAR vs package sell
- `docs/adr/hotel-domain-permissions-and-rbac.md` — Variant A RBAC
- `doc/BACKLOG-PRODUCTION.md` § P5
- `doc/UAT-SMOKE.md` §15 (BEO), §18 (B2B contracts), §27 (P5 FO money), §45 (RBAC)
- `doc/MANAGEMENT-REPORTS-CATALOG.md` — EW Management Reports catalog + Nafta nightly ZIP

## Platform billing status

`GET /api/platform/billing-status` — `app/api/platform/billing-status/route.ts` re-exports `@era/satellite-kit/billing/status-route` (banner in `EraAppRouteShell`). Staff calls the orchestrator denies (SOFT_BLOCK export, HARD_BLOCK write) get 402 from kit `readSatelliteStaffSession`; `handleRouteError` returns `{ error, code, billingStatus }`. ADR `docs/adr/billing-enforcement-satellites.md`.
