# Hotel — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Hotel-Product-Readiness-Matrix.md`](./Hotel-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Hotel-Implementation-Matrix.md`](./Hotel-Implementation-Matrix.md)

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ · BE ✅ · UI ✅ · Demo ✅ · Sell: mvp showable — do not claim GA; Pilot open; KKM STUB  
**Nest API safety net (2026-12-06):** login host probe, import/ops-wipe session, agency token vs staff cookie, folio/tour pay audit, IBE CORS, empty checkout, S2S 401, default-deny, placement 423. No new Scaffold ✅. HOT-06 stays HEADLESS. Does not change the rollup. `hotel.yaml` untouched. `era-readiness-matrix` N/A.
**Overbook (2026-10-31):** type and house allowances default 0. HOT-FO-01/02 stay SHIPPED. AC-HOT-FO stays ✅. Does not change the rollup. `docs/editions/hotel.yaml` unchanged.
**Opera inventory + Avl (2026-11-15):** unassigned=charged / assigned=door; matrix Avl may be negative vs base + Sold/Phys; last-slot assign OK; sell still base+overbook. HOT-FO-01/02 SHIPPED deepen. AC-HOT-FO stays ✅. Does not change the rollup. `hotel.yaml` untouched.
**Night audit → finance (2026-10-31):** queue accepts the night-audit correlation id. HOT-NA-01 stays SHIPPED. Does not change the rollup.
**Baku stay nights (2026-11-26):** card, group booking, tariff, guest total, contract consumption, booking report, analysis length of stay, plan daily split, legacy quote, and the commission fallback count Baku civil nights. Does not change the rollup. `hotel.yaml` untouched.
**Nest query URL (2026-11-26):** reservation list and the other hotel handlers that read `requestUrl` build it from the Express URL. HOT-UI-01 stays SHIPPED. AC-HOT-FO stays ✅. Does not change the rollup. `hotel.yaml` untouched. Not on the droplet until the next hotel image.
**FO business-day CI/CO (2026-11-14):** Stay stamps + realized queues / FO Status align (same status sets); Giriş/Çıxış on reservations + in-house + Status prefer stamps; FO Status + reservation-times default to open business day. HOT-UI-01 / HOT-NA-01 SHIPPED deepen. AC-HOT-FO stays ✅. Does not change the rollup. `hotel.yaml` untouched.
**Stage1 F6.H (2026-12-03):** HOT-CASH-02 pending multi-tender + EXTERNAL card + PAID closed-actions PIN+audit shell. SHIPPED deepen / Cash SHOW rollup unchanged. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` skipped.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | 🟡 | [ ] | `reports/hotel-stage-W0-signoff.md` scaffold-gate-pass |
| W1 P5 FO money | gate[x] | 🟡→✅ code | [ ] | COVERAGE SHIPPED for the signed cashier. 2026-10-27 MOVE_PAYER_CL + unsettled; room payer + gross/net; corp contract→COMPANY; HOT-CL-07 API; HOT-AG-01 contracts UI; folio signed ledger + open-debt payment gate (HOT-CASH-01 deepen; HOT-FOLIO-DESK still API). 2026-10-28 `ensureOpenCashShift` + pending receipt (HOT-CASH-02/06); NA stop-step reservation refs (HOT-NA-02); CL audit HOT-CL-06. 2026-10-29 HOT-AG-COMM-01…04 agency commission payable; folio Debit\|Credit + stay-wide lodging pay + Nafta revenue v2 remap scripts (HOT-CASH-01 deepen; HOT-FOLIO-DESK/HOT-REV-01 API); folio UI polish shipped #368/#369 (drop Sətir, Bu sətri ödə GUEST-only, EraMenu portal, short labels, PKG i18n) + staging label cleanup; AC-HOT-AG-COMM 🟡. 2026-11-01 paymentCategory pay + pocket + mid-stay category-refund + `__tests__/payment-category-pay.spec.ts`; Gate/Pilot/edition unchanged. **2026-11-03** FO corp+medical: keep Volkin/Merikl beside contract; allotment missing row → `NO_ALLOTMENT_BAR` hotel Avl; HOT-BOOK-02/FO-02/CL-01/AG-01 SHIPPED deepen; second-pass GroupBooking + package-switch clear + medical toast suppress + ADR; Gate/Pilot/edition unchanged. Pilot lab still needs UAT §27 1c re-sign / §29 1a–1b / §27c artifact |
| W2 BE scaffold green | gate[x] | ✅ (INT excl.) | [ ] | `reports/hotel-stage-W2-signoff.md` — negative-path suites |
| W3 UI / Demo | gate[x] | ✅ | [ ] | `reports/hotel-demo-te-signoff.md` — UI/Demo ✅; lab open. 2026-11-02 HOT-UI-01 FO reservations/in-house list polish (children, departed strike, Res.ID copy, party in-house); **2026-11-03** party channel + company in `q` + in-house Res.ID copy; **2026-11-14** realized chips / FO Status on business-day Stay stamps + Giriş/Çıxış prefer stamps + business-day defaults (ADR hotel-fo-business-day-checkin-out); **2026-11-15** HOT-FO-01/02 Opera inventory + Avl negative vs base + Sold/Phys (ADR hotel-fo-screen-chain); **2026-11-26** Nest `requestUrl` on the reservation list; **2026-12-05** HOT-UI-01 guest-column icons deepen (cake per guest with DOB tooltip; transfer icon per affected guest with pickup tooltip). Gate/Pilot/edition unchanged |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [x] | W0 + W2 signoffs |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-hotel-pms/doc/UAT-SMOKE.md` §27 + FO |
| S-3 | Field / customer sign-off | [ ] | — |
| S-4 | BE deepen → Scaffold ✅ (excl. INT stubs) | [x] | IM + `__tests__/*-negative.spec.ts` |
| S-5 | UI deepen → UI/Demo ✅ | [x] | `reports/hotel-demo-te-signoff.md` |
| S-6 | SHARED hotel pool isolation | [~] | AC-HOT-TENANT 🟡 — schema+filter; live pool / field UAT open |
| S-7 | Management reports catalog + Nafta nightly ZIP | [~] | W1–W3 API/SCREEN (P0 pack + P1 catalog + cubes/3-year + email ZIP link HEADLESS); HOT-RPT-01/02 not SHIPPED — no UAT evidence; **2026-12-04** Nest `sendBytes` for ZIP/PDF/XLSX + NA hub fetch+blob (lift residue; needs hotel image) |
| S-8 | Agency portal P0–P1 | [~] | ADR hotel-agency-portal; AC-HOT-AGP 🟡; HOT-AGP-01/02/03 API |
| S-9 | Early checkout unused-nights refund (HOT-CO-04) | [x] | ADR Accepted; preview+apply+UI; UAT §33; AC-HOT-CO-EARLY 🟡 |
| S-10 | Nafta HK deepen (roster, floor sheet, `/hk/rooms`, laundry) | [~] | Engineering SCREEN — soft sort+room#; void IN_PLANT; laundry catalog + nullable/express unit prices + intake/due policy (`/settings/laundry-catalog`, policies#hk); FO amount; stay linen edit-only; maids edit/unlink; discrepancy create modal; playbook filter+one grid+one PRIMARY; kit `DATA_TABLE_SHELL` / `CARD_CONTAINER` on secondary HK (incl. consumption/minibar/mobile); i18n trio; [`HK-NAFTA-OPS.md`](../../era-hotel-pms/doc/HK-NAFTA-OPS.md); UAT-SMOKE §34 open; not SHIPPED. **2026-12-04** floor-sheet PDF Nest `sendBytes`. Does not move Gate, Pilot, or edition |
| S-11 | Nafta medical SKU dual-run (Wave A) | [~] | HOT-PKG-02 API; AC-HOT-PKG-NAFTA 🟡; leisure gate + FO notes/explicit codes; agency-name / `Agency.medicalPackageCode` SoR retired (→ S-35 catalog); **2026-11-03** FO keeps medical package beside corp Infotur contract + meal-agnostic OTAXHP list (HOT-BOOK-02 deepen; does not lift PKG to SHIPPED); **pilot punch open** |
| S-14 | Nafta composed package sell (Wave D) | [~] | HOT-PKG-03 API; AC-HOT-PKG-COMPOSE 🟡; save, night audit, and the open card share the compose; unfixed nights replaced; UAT §40 open |
| S-15 | Nafta per-pax lifecycle (Wave E) | [~] | HOT-PKG-04 API; check-in fan-out; outbox retries until ack; companion MDM id stays on that row; **pilot punch open**. Gate/Pilot/edition unchanged |
| S-16 | Reservation card IA D7 W1 | [~] | HOT-BOOK-04 API; ADR hotel-reservation-card-and-party-ops |
| S-17 | Depart guest (D7 W2) | [~] | HOT-FO-05 API; closed folio on a departed guest is not recreated; stay save keeps `departedAt`; UAT §43 open |
| S-18 | Family booking navigator (D7 W3) | [~] | HOT-BOOK-05 API |
| S-19 | Move guest / Swap rooms (D7 W4–W5) | [~] | HOT-FO-06/07 API; move dialog copy az/ru/en; UAT §44 open |
| S-20 | Keys / HK pickup polish (D7 W6) | [~] | HOT-FO-08 STUB — reissue-key task on Depart/Move/Swap |
| S-21 | Hotel RBAC Variant A + custom roles | [~] | AC-HOT-RBAC 🟡; `/settings/access` clone; system seed; UAT open — not Pilot |
| S-22 | Card right-pane Guests density | [~] | HOT-BOOK-06 API; **2026-11-03** party attach harden on HOT-BOOK-02 (guest-save no wipe; clicked-row place; party PATCH; second-pass refs/hydrate+counters/persist-fail toast) — UAT §45 open; AC-HOT-CARD-PANE 🟡; Gate/Pilot/edition unchanged |
| S-23 | Card Rate Grid + Folio chrome | [~] | HOT-BOOK-07/08 API |
| S-24 | Card Notes feed + alert | [~] | HOT-BOOK-09 API |
| S-25 | Category revenue code + day document v2 | [~] | AC-HOT-REV 🟡; HOT-REV-01 API; Nafta v2 + SatAdmin manual flags + seed PROCEDURE; one-shot remap scripts removed 2026-10-31; 2026-10-27 SQL seeds archive-only; not SHIPPED; out of BE and SHOW rollup |
| S-26 | e-qaimə hold on night audit | [~] | FIN-EQAIME-DAY-01 API; rule off by default; HOT-NA-01 stays SHIPPED; not SHOW |
| S-27 | Transfers/Tours boarding-first + Airport fold | [x] | HOT-XFER-01 / HOT-TOUR-01 SHIPPED SCREEN; AC-HOT-XFER/TOUR Scaffold ✅ out of BE rollup; UX closeout (list+modals, icon toolbar, bare print+letterhead). **2026-12-05** HOT-XFER-01 deepen: trip header + passenger manifest, one payer stay, booking-time vehicle type, dispatch-time concrete vehicle, board/driver sheet rooms+names, whole-trip ASK on amend / early-out; edition `mvp` unchanged |
| S-28 | Transfer+tour stay lifecycle | [x] | Cancel/no-show auto; date ASK; early-out OUT C (UI only when early); RESERVED tour drop; card chips; room live; ADR hotel-transfer-tour-stay-lifecycle; second-pass stay-open read grant; UAT §14/§14b; edition `mvp` unchanged |
| S-28 | Mutation audit Layer A belt (ecosystem standard) | [~] | Kit + `jsonOk` + `/admin/audit`; CI fail-closed; Wave B DAY_CLOSE; Wave E compound `(organizationId, createdAt)` 2026-10-29; HOT-AUD-01 / AC-HOT-AUD 🟡; hash-chain deferred; next = UAT. Industry HTTP is Nest as of 2026-11-12; that move is not a hotel Scaffold ✅ ([industry-satellite-api-nest-migration](../adr/industry-satellite-api-nest-migration.md)) |
| S-29 | Department duty schedules (reception / security / engineering) | [~] | HOT-DUTY-01 / AC-HOT-DUTY 🟡; Schedules last before Settings; Workforce picker; UAT open — not SHIPPED/SHOW; out of BE/SHOW rollup; Gate/Pilot/edition unchanged |
| S-30 | Guest phone app (cycles 2–10) | [~] | HOT-GUEST-APP-01…08 API/SCREEN; AC-HOT-GUEST-APP + AC-HOT-GUEST-APP-REQ 🟡 out of BE rollup; Nest + `/fo/guest-requests` + Guests stay-orders/family Ops + `apps/guest-app`; SMS/WA STUB; `KIND_DISABLED`; not SHIPPED; gate/sell/`hotel.yaml` unchanged |
| S-31 | Guest phone harden + orch preview (waves A–J) | [~] | 2026-11-11 — Care/clinic, offline, alarm/bio, bell, folio/board, notify adapters, MRZ/EAS, store runbook, UAT template; HOT-GUEST-APP-01…10 + Ops send-to-phone; AC-HOT-GUEST-APP-HARDEN 🟡; evidence `reports/guest-app-uat-smoke.md` unsigned; not SHIPPED/SHOW; hotel.yaml untouched; readiness-matrix N/A |
| S-32 | Guest phone product polish | [~] | 2026-11-11 — `apps/guest-app` screens/chrome/theme; trip-phase Today; auth/lists/i18n; HOT-GUEST-APP-01…10 SCREEN deepen; still AC 🟡; UAT unsigned; not SHIPPED/SHOW; hotel.yaml untouched |
| S-33 | Guest phone exchange on the hotel image | [~] | 2026-11-13 — Nest tenancy import + public Location rewrite, image `dev-8ebca44`. Overlay chrome not in this image. HOT-GUEST-APP-01/09 stay API/SCREEN; AC 🟡; UAT unsigned; not SHIPPED/SHOW; hotel.yaml untouched; readiness-matrix N/A |
| S-34 | Guest stay surface (laundry, tours, transfers) | [~] | 2026-11-13 — Today stay/board/folio/transfers; Trip laundry + tour seats on guest token. HOT-GUEST-APP-01/04/10 API/SCREEN; AC 🟡; not in image `dev-8ebca44`; not SHIPPED/SHOW; hotel.yaml untouched; readiness-matrix N/A |
| S-35 | Hotel sellable package catalog + sanatorium gate + pricing hub | [~] | 2026-11-27 — HOT-PKG-05 API/SCREEN; AC-HOT-PKG-CATALOG 🟡 out of BE rollup; `HotelSellablePackage` + clinic sync; FO from catalog (no hardcode/agency-name SKU); Room no. = Given\|\|Room type; Infotur missing-grid explicit; policies#pricing hub (yield default off); **2026-11-28** second-pass: catalog compose + sole MEDICAL stamp + FO min/max nights; UAT open — not SHIPPED/SHOW; Gate/Pilot/edition/`hotel.yaml` untouched; `era-readiness-matrix` N/A |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`

**2026-11-05:** HOT-DUTY-01 department schedules closeout — COVERAGE API/SCREEN; IM AC-HOT-DUTY 🟡 out of BE rollup; PRM UI SCREEN 🟡 not SHOW; Gate/BE/Demo/Pilot/Edition/Sell unchanged; `hotel.yaml` `mvp` / `pilot_ready: false` untouched. Second-pass RBAC/i18n/binding harden — same statuses. `era-readiness-matrix` skipped (no consumer API/% flip).

**2026-11-06:** HOT-DUTY-01 UX deepen (chip assign, week chrome, copy week, axes settings) — still SCREEN / AC 🟡 / not SHOW; Gate/Pilot/edition/Sell unchanged; second-pass copy/axis harden — same statuses; `era-readiness-matrix` skipped.

**2026-11-10:** Schedules IA — section last before Settings; HK roster only under Schedules; P2002-safe binding/axes/week; settings collapsed; sidebar best-href. Still SCREEN / AC 🟡; Gate/Pilot/edition/Sell unchanged; `era-readiness-matrix` skipped.

**2026-11-11:** Guest phone cycles 2–3 (desk link, offline trip pack, questionnaire, live MRZ). HOT-GUEST-APP-01/02 API/SCREEN; AC-HOT-GUEST-APP 🟡; not SHIPPED/SHOW; Gate/Pilot/edition/Sell unchanged; `hotel.yaml` untouched; `era-readiness-matrix` skipped.

**2026-11-11:** Guest phone cycles 4–10 (booking request, stay orders, Care proxy, family, phone OTP STUB, catalog). HOT-GUEST-APP-03…08 + CP-GUEST-APP-02 API/SCREEN; AC-HOT-GUEST-APP-REQ 🟡; not SHIPPED/SHOW; Gate/Pilot/edition/Sell unchanged; `hotel.yaml` untouched; `era-readiness-matrix` skipped (N/A).

**2026-11-11 (second-pass):** Stay-orders Ops on Guests tab; family phone grant + party `id` in trip pack; orch `enabledOrderKinds` → `KIND_DISABLED`. Statuses unchanged (API/SCREEN / AC 🟡); Gate/Pilot/edition/Sell unchanged; `era-readiness-matrix` N/A.

**2026-11-11 (harden A–J + second-pass):** HOT-GUEST-APP-01…10 deepen; Ops send-to-phone; AC-HOT-GUEST-APP-HARDEN 🟡; UAT template `reports/guest-app-uat-smoke.md` open; not SHIPPED/SHOW; Gate/Pilot/edition/Sell unchanged; `hotel.yaml` untouched; `era-readiness-matrix` N/A.

**2026-11-11 (product polish):** `apps/guest-app` screen modules + trip-driven Today + product copy az/ru/en. HOT-GUEST-APP-01…10 stay API/SCREEN; AC-HOT-GUEST-APP* 🟡; not SHIPPED/SHOW; Gate/Pilot/edition/Sell unchanged; `hotel.yaml` untouched; `era-readiness-matrix` N/A.

**2026-11-13 (hotel image exchange):** Nest imports tenancy from the kit root. The image front rewrites internal redirects to the public host (`dev-8ebca44`). Overlay chrome is not in this image. HOT-GUEST-APP-01/09 stay API/SCREEN; AC 🟡; not SHIPPED/SHOW; Gate/Pilot/edition/Sell unchanged; `hotel.yaml` untouched; `era-readiness-matrix` N/A.

**2026-11-13 (guest stay surface):** Today shows stay, board, folio lines, and open transfers. Trip adds guest laundry and tour seats. HOT-GUEST-APP-01/04/10 stay API/SCREEN; AC 🟡; not SHIPPED/SHOW; Gate/Pilot/edition/Sell unchanged; `hotel.yaml` untouched; `era-readiness-matrix` N/A. Routes are not in image `dev-8ebca44`.

**2026-11-27 (sanatorium catalog / door filter / pricing hub):** HOT-PKG-05 API/SCREEN; AC-HOT-PKG-CATALOG 🟡; S-35 [~]. Door filter deepen on HOT-FO-04 / HOT-BOOK-02 (stays API / SHIPPED). HOT-OCC-01 hub deepen stays SHIPPED. Gate/BE/UI/Demo/Pilot/Edition/Sell unchanged (`mvp`, `pilot_ready: false`); `hotel.yaml` untouched; `era-readiness-matrix` N/A.

**2026-11-28 (HOT-PKG-05 second-pass):** catalog compose (no FO hardcode filter); sole MEDICAL auto-stamp; FO min/max nights; agency `medicalPackageCode` cleared on write. HOT-PKG-05 stays API/SCREEN; AC 🟡; S-35 [~]. Gate/Pilot/edition/Sell unchanged; `hotel.yaml` untouched; `era-readiness-matrix` N/A.

**2026-12-04 (Nest binary exports):** HOT-RPT-01/02 + HOT-HK-03 + HOT-NA-03 deepen — Express `sendBytes` for ZIP/PDF/XLSX/HK sheet; POS `204`; cron `401`; NA hub ZIP fetch+blob. Statuses API/SCREEN/SHIPPED unchanged; S-7/S-10 [~]. Gate/Pilot/edition/Sell unchanged (`mvp`, `pilot_ready: false`); `hotel.yaml` untouched; needs hotel image; `era-readiness-matrix` N/A.

**2026-12-05 (transfer manifest + FO guest icons):** HOT-XFER-01 stays SHIPPED/SCREEN with `TransferOrder` as trip header plus passenger rows across one person/family/group, one payer stay, booking-time vehicle type, dispatch-time concrete vehicle, board/driver sheet rooms+names, and whole-trip ASK on amend / early-out. HOT-UI-01 SHIPPED deepen: cake per guest with DOB tooltip; transfer icon per affected guest with pickup tooltip. Gate/Pilot/edition/Sell unchanged (`mvp`, `pilot_ready: false`); `hotel.yaml` untouched; `era-readiness-matrix` N/A.

**2026-12-05 (transfer manifest second-pass):** HOT-UI-01 deepen — fallback segment keeps primary `guestId` for passenger-level transfer icons; HOT-XFER-01 deepen — driver sheet prints trip blocks by room + names. Gate/Pilot/edition/Sell unchanged; `hotel.yaml` untouched; `era-readiness-matrix` N/A.
