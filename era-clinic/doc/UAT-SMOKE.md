# UAT smoke — era-clinic





## SSO paths (platform entry � v1.0)

### Owner path (Orchestrator)
1. Login at Orchestrator web: `http://localhost:3000` ([QUARTET_UAT.md](../../docs/QUARTET_UAT.md)).
2. Home → industry tile → **Open** → satellite `/sso/callback` session.
3. Smoke: `node scripts/sso-launch-smoke.mjs` (`ERA_SSO_SHARED_SECRET` aligned).

### Ops path (local)
1. Use this app's `/login` and seed users in sections below.
2. Billing, team, register → Orchestrator only (no satellite `/register`).



## Platform

- [ ] `GET /api/health` → 200
- [x] Home page loads — **`/`** ops day dashboard: live tiles (overdue/labs/diagnostics + period visits when Owner KPI); **TOP-20** by type; change date (Asia/Baku); **Tez keçidlər** 4-up. Owner: **Owner KPI** first — three tinted cards (Prosedurlar/Diaqnostika/Analizlər) each with **hero cash paid (paidAt)** + completed AZN + awaiting-pay AZN + free/paid qty + **status×paket×əlavə**; skeleton while `/api/executive/summary` loads; visits tile in İndi; no wide period status table; no 1455 tile
- [x] **Clock:** queue ticket numbering, appointments/sanatorium calendar defaults, executive summary, and EOD no-show sweep use **Asia/Baku** day bounds (`bakuDayBounds` / `parseBakuDateTime`) — not host `setHours(0)` / UTC slice. After 20:00Z previous UTC day = still current Baku calendar day until 20:00Z.
- [ ] `POST /api/events/dispatch` (with orchestrator running)

## K2 — Lab order lifecycle

1. `POST /api/lab-orders` with `visitId`, `testCodes[]`, patient ref → status `ORDERED`
2. Open `/lab-orders/[id]` — stepper UI loads
3. `POST /api/lab-orders/[id]/collect` → `COLLECTED`, `collectedAt` set
4. `POST /api/lab-orders/[id]/results` with `{ lines: [{ code, value }] }` → `RESULT_READY`
5. `POST /api/lab-orders/[id]/publish` → `PUBLISHED`, `publishedAt` set; if patient `phone` is email-shaped → orchestrator notification (EMAIL) when `CONTROL_PLANE_URL` + token configured
6. `POST /api/lab-orders/[id]/complete` → `COMPLETED` + `SATELLITE_CLINIC_LAB_ORDER_COMPLETED` event
7. **`/lab-orders`** — DATA_TABLE list (services Name (CODE) / patient / modality / status / amount / date=`collectedAt`), filter bar order: **patient free-text (q)** → status → modality → date from/to; critical only; `ListPaginationFooter`. Delete (trash) only while `ORDERED`. Create: OPEN duplicate → message + no create; COMPLETED duplicate → Yes/No repeat (`confirmRepeat`). Row opens workflow modal.
8. **`/lab-orders/[id]`** / workflow modal — title `Name (CODE) — patient`; structural results table; cancel if ORDERED; results re-editable while `RESULT_READY` (before publish); read-only once `PUBLISHED`/`COMPLETED`; Print lab **and** USM use Name (CODE); step chips show role hint

## K2b — Appointment notifications (Nafta W0)

1. `POST /api/appointments` with patient phone → SMS notification via orchestrator when entitled (`ERA_NOTIFICATIONS_PACK` on control plane).

## K3 — Admin

- [ ] `/appointments` — practitioner day matrix from `GET /api/appointments/calendar?date=`
- [ ] CLI-36 shifts: `/admin/master-data` → practitioner **Shifts** → add a WEEKLY rule (Mon–Wed 09:00–14:00), Save; on `/appointments` that doctor's Thu/Fri + afternoon cells are blocked (off-shift); booking an off-shift slot returns 409; a doctor with no rules stays fully available
- [ ] `POST /api/visits/[id]/discount` — `CLINIC_ADMIN` or `BUSINESS_OWNER` only; audit row created
- [ ] **Mutation audit Layer A (CLI-19 belt — open):** after any successful admin mutation, open `/admin/audit` (`GET /api/admin/audit`) → filter **HTTP mutations (Layer A)** (+ entityId / action / user / dates) → row shows method + path; ProcedureOrder / Visit still show Layer B; **Cashier receipt** SETTLE/VOID and **Cashier shift** OPEN/CLOSE filter after a settle or Z-close. Login must not appear.
- [ ] Home `/` (owner, `canViewExecutive`) — **Owner KPI** first: 3 money cards with **three AZN signals** (paid / completed / pending) + status×paket×əlavə (`GET /api/executive/summary`) + signal strip (`GET /api/ops/clinic-kpis`); İndi includes Aralıqdakı vizitlər; TOP-20 (`day-summary`); Tez keçidlər 4-up
- [ ] Home `/` (non-owner role) — no Owner KPI card; ops live + TOP (pending-pay live tile may show); no visits-in-range tile
- [ ] `GET /api/executive/summary` — 403 for non-owner roles

## Product modules (v1.0)

- [x] M6: `GET /api/catalog/services` + `POST /api/catalog/sync` seed cache; `/admin/catalog` Nafta import + package/paid filters
- [x] M5: `POST /api/lab-orders/:id/results` with out-of-range value → `CRITICAL` flag; `/lab-orders?criticalOnly=true`


## v1.1 - M10-M13 (DONE)

- [x] M10: visit CPOE fields on visit card
- [x] M11: POST /api/lab/import + `/lis/panel-templates` CSV import UI (`POST /api/lab-orders/import`)
- [x] M12: insurance eligibility proxy (Finance)
- [x] M13: inpatient ward UI — see steps below

## M13 — Inpatient ward UI

1. Sign in as clinic staff (`/login`, seed user with `CLINIC_ADMIN` or ops role).
2. Enable **`inpatient_day`** in **Admin → Settings** if nav link hidden.
3. Configure wards in **Admin → Wards & beds** (`/admin/wards`).
4. Open **`/inpatient`** — ward tiles show occupied/free; expand ward for bed actions; **`/inpatient/census`** grid for transfer/discharge.
5. API smoke (optional): `GET /api/inpatient?view=census`; `POST /api/inpatient` `{ action: "admit", bedId, patientRefId }`; `POST /api/cron/inpatient-daily-charges` with cron Bearer token.

## Presets + MDM (P1)

1. **Admin → Settings** — toggle product lines; disabled routes redirect from `/sanatorium` / `/inpatient`.
2. **Patients** — FIN + MDM lookup; masked `globalPersonId` badge on list.
3. **Appointments** — Cancel visit from selected appointment panel (K-15).

## Admin master data (2026-06-15) — UI paths (no curl)

Prerequisite: `shirinov.chingiz@gmail.com` / bootstrap password, `CLINIC_ADMIN`. Droplet / compose: `CLINIC_RUN_SEED` / `RUN_SEED` stays **false** (ADR clinic-catalog-template-overlay). Do **not** run full `npm run db:seed` after cutover. Local empty DB: `npm run db:seed` (ICD + satellite templates only) then Sync/bind so copy-if-empty fills the org; kitchen-sink demo = `npm run db:seed:demo` only.

1. **`/admin/master-data`** — practitioner card: name, staff kind, skills as a scrolling list. FIN or passport+country (country is a list) only when the person is not linked; a linked card shows “linked” and Change. No specialty field and no personal slot. No plaintext FIN/passport on the practitioner row.
2. **`/admin/wards`** — create/edit/delete ward and bed via modals.
3. **`/patients`** — identity registry (full base, `episodeStatus=ALL`): filter bar sex (no Other) / blood / age min·max inclusive ≥/≤ / MDM filter·column **only platform Super-Admin**; grid shows clinic-native **`P-######`**, sex **K/Q**, thin **Open course** badge (no room/package/check-in columns); one server paginator. **MDM soft fill on list load:** only rows on the current page with `globalPersonId` **and** a hole (sex UNKNOWN / no DOB / missing Ad or Soyad) get one `ops-profile/batch`; reception-filled fields are never overwritten (fill-not-clear). **Register patient**: Ad / Ata adı / Soyad (`firstName` / `middleName` / `lastName`); save composes `fullName`; nationality empty default; sex M/F/unknown only; **FIN or passport+country required** (phone alone rejected). Re-save without middle name → MDM fill-not-clear. **Open card** modal — identity + episode selector; contraindications title **inside** amber box; complaints `+ Şikayət` / ICD `+ Diaqnoz` outside cards; results print **per row only** (no header checkup print); intake checklist has **no** block print; **Klinik tarixçə** — type (All / Appointments / Visits / Exams / Labs) + period default 30d; compact cards + print. Course room/program ops live on **`/sanatorium`**. **`/patients/[id]`** via shared `PatientCardBody`.
4. **`/appointments`** — practitioner day matrix uses the clinic grid step; click free cell → **New appointment** with duration (from the visit service, otherwise the clinic default); occupied → check-in / cancel; DnD reschedule keeps that duration. Grid step and default reception length are on `/admin/settings`.
5. **`/lab-orders`** — **New lab order** modal from patient list.
6. **`/visits/[id]`** — complete confirm modal; issue prescription modal; discount modal.
7. **Home `/`** (owner) — Owner KPI (3 tinted cards: hero=paidAt cash, completed + awaiting-pay lines, status×paket×əlavə + signals); İndi has visits-in-range; TOP-20; Tez keçidlər 4-up; no wide period status table; no 1455 tile.
8. **`/cashier`** — open shift (optional KKM / bank POS when catalog synced); **To pay** table (filters date/patient/origin/channel); row opens settle modal (unified lines: visit + lab + procedures). Channel actions: local pay (split CASH/CARD), folio charge, or send to hub. Local pay uses `@era/fiscal` (empty catalog = recorded_no_device; mock driver when a KKM row exists). Deep link `/cashier?visitId=` opens modal.
9. **`/cashier` History** — reprint; VOID local PAID receipt with reason.
10. **`/cashier` Over-quota** — see sanatorium over-quota / folio logs; **Collect locally** for standalone `LOCAL` rows.
11. **Settlement hub:** walk-in with hub policy → channel `SETTLEMENT_HUB` in queue (not a hard UI block); hotel `/front-cash/pending` after settle.

## Workforce local login (CLI-WF-01 / CLI-WF-PWD-01)

1. CP Workforce grant or Reprovision for a clinic binding → clinic `/login` with `emp-{staffCode}` and PIN **`0000`**.
2. **SHARED pool:** enter the 6-digit **ERA ID** (`orgNo`) on `/login` (field or `?org=104221`). Copy from Control Plane → Super-admin → Organizations or Workforce → Login & access. Do **not** paste the UUID.
3. After sign-in: profile menu → **Change password** (`/account/password`). Current = `0000`, new password ≥ 8 characters. Re-login with the new password.
4. SSO owner accounts have no local password (the form returns 403).

## Sanatorium clinical day

Prerequisite: preset `sanatorium_clinical`; hotel guest with medical rate plan checked in; `programSchedulingMode=AFTER_CHECKUP`.

1. **`/sanatorium`** — open courses table with **ListPaginationFooter** (server page/pageSize; **no** page echo from API; footer stays visible while loading) + search + origin + **hotel room** + **program/package** filters; episode visible; **1 click** selects the row (blue ring), **2 clicks** open the patient card on **Guest** (hotel FO reservations pattern); row action icons stay one-click (chart / plan / diagnostics / Eye / close walk-in). **no** procedures until checkup (complaint + ICD). Search ICD in **one** searchable field (`I10` / гипертенз) → add diagnosis → then schedule program. Treatment chart: delete complaint/diagnosis rows; delete lab only if ORDERED; adding a duplicate COMPLETED lab shows Yes/No repeat confirm. Quota bars show **Name (CODE)** not raw `WO-TR-*`. **Register walk-in**: Ad / Soyad / Ata adı; nationality SEARCHABLE empty (not AZ); FIN or passport required; allocates `P-######`.
2. **Complete checkup & schedule program** → FIFO chart with 5-min slots; same procedure not twice same day. Slots require free **cabin/equipment** AND **skilled HARD staff** (Pattern A allocations).
3. **`/nurse`** — four columns (Queue / In progress / Late / Done) once the board is about 1000px wide; fullscreen overlay always uses four, hides the app header and the filters, and stretches the columns to the bottom (date stays in the overlay header). No countdown line and no lifecycle paragraph above the columns. Queue holds today's slots that are still ahead, soonest first. Seated unpaid extras show a red unpaid block (no check-in) and move to Late after their deadline, same clock as overdue `SCHEDULED`. Slot times via `bakuTimeLabel` (browser TZ ignored). **Check-in** only on today, only on the queue card whose window is open (`endsAt`, +gap if next slot free) → `CHECKED_IN`; the button is absent on later queue cards and everywhere else. `NO_SHOW` stays in Late until today's `dayEndHour`; another date keeps that day's no-shows in Late. No nurse No-show button. Missed rows stay `SCHEDULED` until EOD sweep. Info icon sits under the status chip and opens the doctor order (sites, physio, note). Mine / All stays; a desk login opens **mine**. Staff filter (`GET /api/procedures/desk-staff`) is nurses, bath attendants, massage therapists, and doctors who perform a non-`VISIT-` procedure; lab techs and visit-only doctors stay out.
4. **`/sanatorium/resources`** — reception **Location day board**: Asia/Baku clocks (**UI labels** via `bakuTimeLabel` / `bakuDateTimeDisplay` — browser TZ ignored); lunch 13–14 shown as muted (not bookable); date + resource/patient filters + horizon (+1h/+3h); rows sorted by cabin **name** (then code); per-type `resourceGapMinutes` / `patientRestMinutes` on procedure types (tenant default = create default only). **Cabin rest:** after a guest bar, gap minutes paint as dashed rest cells (not free green); with gap=5 on a 5-min grid expect **one** rest cell between packed neighbours — white→white must not look like a double free gap. DEMO-WEEK from Randevular (~840 orders). Drag and modal Köçür stay on **this calendar day only** (no day chips; no Köçür/Ləğv et links on bars). A closed clinic day returns `closed: true` and an empty grid. Square click opens the order card (patient, room, code, status, interval, cabin, staff, package vs paid, quota) with modal **Check-in** when Settings → reception matrix check-in is on (Nafta default): blue when window open (same STRICT/SAME_DAY as nurse), red disabled unpaid for `PENDING_PAY`, no button after check-in/done/no-show. Platform SuperAdmin sees a **second footer row** of A-actions: green **A check-in** (`POST …/admin-plan-check-in`, fact=plan; cabin; past end → COMPLETED); amber **A NO_SHOW** (`POST …/admin-no-show`, FIXED+cabin only); slate **A Restore** (`POST …/admin-restore`, CHECKED_IN|NO_SHOW→SCHEDULED; COMPLETED refused); purple **A-Pay** UI stub (not wired). Non-SA must not see the row; non-SA POSTs return 403. A new SKU past that package block's daily cap, or a day without a posted duty line, is 409, not a silent move. **Locale:** UI language az must not show Cyrillic commercial names on bars/open bands (e.g. `SVC-DARSONVAL` → catalog az `Darsonval`, not «Дарсонваль»); `GET …/calendar?locale=` overlays `ServiceCatalogCache`.
5. **`/sanatorium` care-team dot** — assigning the first care doctor turns the episode dot green without reloading the list. The last care doctor cannot be removed (`LAST_CARE_DOCTOR`).
6. **`/lab-orders`** — first-column dot and status text follow pipeline status (ORDERED red, collected/in progress/result ready yellow, published/completed green, cancelled grey) and update that row after collect/publish without a full reload.
7. **Hotel folio revenue code** — `/admin/settings` field (default `23` AMBULATOR). Empty setting refuses the folio post with a clear message. Caller `RETAIL` still wins. Pending settlement-hub lines stay on the hub enum.
8. **Guest nationality** — hotel check-in, sanatorium booking, and stay-product events carry guest nationality (ISO). Clinic writes `PatientRef.nationality` only when the field is empty.
9. Dispute path: audit on ProcedureOrder (`checkedInAt/By`, `checkInChannel`, `completedAt/By`, `noShowAt/By`).
10. Reschedule procedure time on chart → conflict rules enforced (cabin + staff).
11. **New course** menu on `/sanatorium` (CLI-69): one primary button → Ambulatory / Group / Staff. Ambulatory modal (not “Walk-in”): identity + **course days** → `POST /api/sanatorium/episodes` stamps `AMBULATORY` + `plannedEndsOn` + no-package; extras only on the card (package assign hidden). Group → `/sanatorium/walk-in-parties`. Staff → Workforce CatalogField only (`GET /api/sanatorium/workforce-picker`); free name/FIN refused; `POST …/staff-course` opens `PKG-STANDART` + package assign visible. Not SHIPPED / not SHOW until field punch.
11a. **Register a group** (`/sanatorium/walk-in-parties`, CLI-61): list only; **Create group** opens a modal (name + visit date). Row click opens the party modal (no audit journal). **Add guest** / **Edit guest** / **Add service** / remove confirms are nested modals (sex + country required and empty by default; name optional → Guest N). Add service: kind empty until picked; doctor sticks for that guest; procedures use physio chips; line grid shows parameters; Eye opens patient card or line detail. **To cashier** sends one hotel pending line per service under one receipt. The hotel pending list shows one basket; Cash/Card writes one fiscal receipt. Unpaid procedures follow the extra-procedure route. Guest open stamps `AMBULATORY` + same-day window. Not a hotel group booking. Not SHIPPED / not SHOW.

11b. **Open attendance + SAME_DAY** (CLI-62): Admin → procedure type → enable **Open attendance** on a soft SKU. Two different OPEN codes may share one working day; the same code is once that day and then the next working day through the day before checkout. Checkout day is only after the package dialog agrees. A paid extra past the stay is not kept (message, no minute-stamp pile). Package Saxla → plan/print shows «open attendance» first that day (no matrix bar; plan has no reschedule/matrix DnD for unseated OPEN) **and** writes plan STAFF from the nurse roster post for that day (no post / no skill → miss `staff_missing`). `/nurse` + tablet `mine=1` shows that nurse’s OPEN queue **before** guest check-in (including unpaid OPEN with STAFF). Nurse check-in seats a free cabin → bar appears → auto-complete by duration; board shows open label until seated; plan STAFF is kept. Guest who does not arrive: no auto-NO_SHOW burn for OPEN. Platform SA on past Late/list/matrix OPEN: **Was** / **Was not** (dmin-past-attend) — Was→COMPLETED without cabin; Was not→CANCELLED without NO_SHOW burn. Nafta Ozonterapiya is open-attendance (seed + ops convert script). Nurse SA filter: one-line staff∪procedure autocomplete (no DEMO banner). Settings → **SAME_DAY** (+ until date): timed row check-in any time that clinic day **only if already seated**; occupancy rebases to now; unseated FIXED refuses; after until date STRICT again. Matrix shows the open queue as a morning band and an afternoon band on that procedure's cabins (waiting shared, arrivals split at lunch; not a timed bar); DnD of unseated OPEN refused. Not SHIPPED / not SHOW until field punch.
11c. **Courses without room (CLI-69):** Ambulatory 5-day course → extras prescribe across days (`staySeatMax` > 0 from `plannedEndsOn`); Staff from Workforce → Standart package assign visible; terminated/`cpEmploymentId` missing → 409/400; card Course end DatePicker (`PATCH …/course-window`) extends ambulatory/staff window; hotel IN_HOUSE refuse → `409 HOTEL_OWNED_WINDOW` (no DatePicker when reservation owned). Not SHIPPED / not SHOW.
12. Early hotel check-out → past/today unattended **FIXED** `SCHEDULED` → **NO_SHOW** (matrix bar kept on `/sanatorium/resources` even though the course is `CLOSED`; room number still shown); **OPEN** day-buckets and future `SCHEDULED` / unpaid drafts → **CANCELLED** (no OPEN auto-NO_SHOW burn; lifecycle consumer `closeEpisodes`). Overnight: in-process **HH:30 Asia/Baku** (Settings Cron hour picker, default **00:30**; and `POST /api/cron/procedure-no-show-sweep`) closes the **previous** civil day’s FIXED misses **only when** Settings → **Cron / night jobs** → `noShowNightSweepEnabled` is on (tenant default **off** — safe after deploy). With the flag off, timer/HTTP skip the org (`night_sweep_disabled`); in-process timer at wrong wall hour → `hour_mismatch` (HTTP does not hour-filter). Open courses with older days still `SCHEDULED` → SuperAdmin `/admin/settings` **Procedure no-show day-close** (`POST /api/admin/procedure-day-close`, dry-run then run with backfill) still works. Non-SA must not see the day-close panel; non-SA POST → 403. SHARED cron still needs orch pool (else 503 `pool_registry_empty`). Migrations `20261204200000_no_show_night_sweep` + `20261204210000_no_show_night_sweep_hour`.
13. Hotel stay product change from date (`SATELLITE_HOTEL_STAY_PRODUCT_CHANGED`) → remaining **PROPOSED** and **SCHEDULED** orders from the effective date are cancelled; completed/checked-in stay. Clinic rebuilds a new **PROPOSED** plan for the new program when a matching template exists. The same event fills an empty patient nationality.
14. **`/admin/master-data`** — practitioner **skills** (procedure types); procedure type **requirements** on **Add and Edit** (resource dropdown + STAFF HARD/SOFT); single Save; optional catalog code pick on create; resource ↔ room link. Opening the list backfills missing requirements (SVC-* get SOFT staff by default) and drops an empty EQUIPMENT row plus a second STAFF row.
15. **`/admin/catalog`** — Import Nafta prices; filter package vs paid; department column.
16. **SOFT staff** — with STAFF=SOFT, planner/available-slots/reschedule do **not** require exclusive nurse time; multi-capacity resources (e.g. ozone capacity=3) can fill while nurses are shared. With **two+ people posted** on one SOFT SKU and several cabins in the same slot (naftalan Kişi/Qadın or 4-chamber), staff names on the matrix / nurse-sheets must **split** (least type-load), not all land on the first posted person; 4-chamber uses the full posted bath pool.
17. **`/sanatorium/nurse-roster`** (DOCTOR / SatAdmin) — pick month; toggle **Procedures | Nurses**; assign one or more people to a procedure (doctors, nurses, bath attendants, massage therapists) or assign procedures to a person; optional **home cabin** on each assignee chip (from that procedure’s LOCATION pool); mark stable; add vacation overlapping the month → warning on the row; dual-post / mixed-home soft warnings on the page; **Approve** / **Təsdiqlə** (and **Saxla** on an already approved month) reseats future `SCHEDULED` STAFF + home LOCATION with home-pair-first + in-pass cabin simulation + Layer B `roster_reseat` audit, and creates STAFF on orphan OPEN day-buckets that had none (cabin stays null); toast shows reassigned staff/cabin counts and miss counts; HARD clash or busy home → STAFF null, cabin not moved, explicit miss (not a silent “ok”); day substitute inherits monthly home (shown read-only in the modal); `PENDING_PAY` / checked-in staff block HARD; past and checked-in stay; lab roster does not move these rows. On **`/sanatorium/resources`**, empty staff shows a roster hint; check-in confirms when staff is missing. Platform SuperAdmin: History icon on the procedure card header, guest Plan row, and nurse info modal opens **procedure journal** (`GET /api/procedures/:id/trace`) — origin, Saxla green/red outcome, seating tone, lifecycle. Course history (Guest / patient card) shows tab **Procedures** (`GET …/episodes/:id/procedure-journal`) — chronological feed; row History drills into the same Trace. Non-SA sessions hide the Procedures tab and get 403 on the feed API. Day substitute is the arrow icon on the chip. Master-data practitioners show Doctor / Nurse / Bath attendant / Massage therapist / Lab. Tables have pagination footers. ADR `clinic-staff-duty-roster.md`.
18. **Sollyuks one code** — master-data and the nurse roster show `SVC-SOLLYUKS` only. Package Saxla for Solyuks uses that type (same row as Esmira). `SVC-SOLYUKS` is gone. Partial Saxla uses ≤2 list toasts (§6b: green `N × name` / red `N × name — reason`); seated siblings in the same save stay. Doctor confirm on `/sanatorium` is the same: seated rows stay, unplaced stay Proposed.
19. **Bath Saxla without calendar** — package modal has no mini bath grid. Saxla start date/hour is the first bath: Monday 11:00 → Mon from 11:00, Tue–Wed from 09:00, rest Thursday (mode `3`). Start Tuesday 11:00 qty 4 → Tue 11:00, Wed–Thu 09:00, rest Friday, Sat 09:00. Clinic day 09:00–17:00. `/admin/settings` shows default mode `3`, closed-day rest flags, and weekly naftalan cap 5.

### ICD-10 catalog (CLI-39…42)

1. **`/sanatorium`** — single ICD searchable picker for `I10` or «гипертенз»; add diagnosis (selectable category/leaf only) + optional note; delete diagnosis from chart (confirm; cannot remove the last ICD on the course); then **Complete checkup & schedule program**. Chapter/BLOCK codes must not save. Empty chapter list must not block search (catalog must be seeded: `node prisma/load-icd10.cjs`). Search `M42` → only `M42`, `M42.0` (Юношеский остеохондроз позвоночника), `M42.1`, `M42.9`; no `M42.2…M42.8`.
2. **Patient card** (`/patients/[id]` or sanatorium patient modal) — contraindications body map **collapsed** (title + expand **inside** amber box); ICD-10 list below with `+ Diaqnoz` on the header row; complaints `+ Şikayət`; add/remove against the **open** episode (trash asks confirm; last ICD on the course cannot be deleted — `LAST_DIAGNOSIS`). Course history icon opens the episode audit journal; **platform SuperAdmin** also sees tab **Procedures** (course procedure feed → Trace drill-down). Without an open episode the add path is hidden (409 `NO_OPEN_EPISODE` if posted).
3. **`/visits/[id]`** — add primary/secondary visit diagnoses; list updates.
4. **`/inpatient`** — admission diagnoses modal (admission/discharge + role).
5. **Print checkup** — patient print form shows recorded diagnoses.
6. **`/reports/diagnoses`** (DOCTOR) — date range + source/chapter; table totals episode/visit/admission.
6a. **`/reports/diagnoses-by-doctor`** — same filters + doctor; rows are doctor × ICD; unknown author shows «—». SCREEN deepen — not a sell lift.
7. **`/admin/icd-favorites`** — pin a favorite; Sync catalog; retire a code (`active=false`); titles are not editable.

### Procedures / revenue / bonus / country (reports pack)

1. **`/reports/procedures`** + **`/reports/procedures-by-doctor`** — period + filters; sortable column headers (↕/▲/▼); paging. By-doctor keeps doctor×SKU pivot.
2. **`/reports/diagnoses`** (+ by-doctor) — same filters; all data columns sortable; paging.
3. **`/reports/patients-by-country`** — from–to; nights prefer hotel stay when reservation linked (else episode dates); extras = clinic paid out-of-package; sortable. Walk-in page nights stay 0.
4. **`/reports/paid-punches`** + **`/reports/revenue`** — sortable headers; revenue footer grand total.
5. **`/reports/bonus`** — subtitle says COMPLETED×Settings (≠ procedure Yekun / ≠ Owner KPI cash); header COMPLETED turnover → fund → payout; empty category cells show `0`; reconcile line vs procedure extras; columns staff → Pay % → categories → Dövriyyə → Bonus; Settings = wide modal. SCREEN — not SHIPPED.
6. **`/reports/insurance`** — visible on OUTPATIENT preset only; sortable; empty state + SCREEN/manual ITS honesty. Sanatorium nav must not list it.

### Patient assignment ledger (CLI-64)

1. **`/reports/patient-assignments`** — pick patient → one episode; table shows kind/code/name/status/package/assigned/completed/when/room/amount; unpaid incomplete rows count as assigned only; footer totals; Print opens `/print/patient-assignments/[episodeId]` (same filters). SCREEN — not SHIPPED.

### Diagnostic catalog DB + lab registry (CLI-32)

1. **/admin/diagnostic-catalog** — create/edit modality and service; analytes for a lab panel; list refreshes. **Favorites tab** — pin modalities/categories, choose first/only, Save; picker order on `/lab-orders` reflects it. (`/admin/catalog-favorites` route removed.)
2. **/lab-orders** — table with modality/patient/date filters + pagination; Complete only on PUBLISHED.
3. **/lab-orders/[id]** — enter results → RESULT_READY; edit while RESULT_READY; after Publish results are read-only; Print stub shows coming soon.

### Doctor-confirmed FIFO planning (CLI-31)

1. **Patient card confirm proposed** — open `/patients/[id]` after program instantiate; proposed procedures listed; **Confirm selected** / **Confirm all** → orders become `SCHEDULED` on `/sanatorium/resources` matrix (not before confirm).
2. **Bulk cancel + replace** — on `/sanatorium` course detail, select procedures → **Bulk cancel** with reason and optional replace code → cancelled lines + replacement proposed/scheduled as configured.
3. **External lab >90d blocked** — create lab order with external result date older than 90 days → UI/API rejects with clear error (not accepted).
4. **Peak mode settings** — `/admin/settings` enable peak mode; modalities with `extendedEndHour` (laser/infrared/darsonval/sollyuks/ultrafonophoresis) may book past day end; disable peak → those slots blocked again.

### Design tokens visual (Wave C)

1. **/admin/settings** + **/admin/procedure-rules** — Field*/kit buttons; no raw hex chrome; save works.
2. **/patients/[id]** — proposed confirm + body-part selects use Field*; muted/danger text via kit classes.
3. **/nurse** + **/sanatorium** — nurse day board is the four-column board with fullscreen; the resource matrix keeps its own board. Primary/success/danger/muted match DESIGN.md via kit tokens.
4. **/lab-orders** create (external) — DatePicker + FieldSelect; no native date-only chrome.

### Pattern B outpatient (practitioner matrix)

1. **`/appointments`** — rows = doctors; click free slot to book; DnD to move (optional other practitioner row). A closed weekday (default Sunday) or a non-working production-calendar day returns no board rows. Booking or rescheduling a visit onto that day returns 409 `CLOSED_DAY` (patient card shows the closed-day message).
2. Create/reschedule with `resourceId` still 409 if resource booked (API).

Coverage: [COVERAGE_MATRIX.md](../../docs/COVERAGE_MATRIX.md) CLI-*.

## Platform catalog gateway (Wave 2)

Prerequisite: orchestrator `:4000` + data-hub `:4200`; `SATELLITE_EVENT_SERVICE_TOKEN` + `ERA_SATELLITE_ORGANIZATION_ID` on clinic container.

1. **`/appointments`** — pick a known non-working day (public holiday in hub seed); new appointment on that date is blocked or warned per clinic rules.
2. Follow-up date suggestion respects business-day calendar (orchestrator `/platform/v1/catalog/calendar/az/add-business-days` via satellite-kit).

## Workforce single path (Wave 3 / Plan C)

### Smoke — CP workforce hire (`cp_workforce`)

Prerequisite: org with `platform_workforce` + `industry_clinic`; orchestrator fan-out + clinic running.

1. Orchestrator → **`/workspace/workforce/security`** → confirm Therapist → clinic **DOCTOR** in role matrix (or seed via `scripts/nafta-onboard-departments.mjs`).
2. **`/workspace/workforce/employments`** → hire MDM person → Med Block → Therapist → **Clinic** checkbox → submit.
3. Clinic **`/admin/master-data`** — **Add practitioner** hidden; banner points to CP Workforce; edit staff kind and skills only.
4. Local login as provisioned ops user → `/appointments` accessible per role.
5. (Optional) Security Admin manual grant **CLINIC_ADMIN** → admin routes; revoke → admin blocked, doctor OK.

## Role access matrix (CLI-RBAC-01 / Variant A)

1. Sign in as **CLINIC_ADMIN** → **`/admin/access`** opens; matrix lists roles and permission groups.
2. Save or Reset → session refresh toast; **this** admin session JWT updates without re-login. Other logged-in users still need re-login for **page** middleware.
3. **RECEPTION** role — uncheck `screen:sanatorium.nurse_roster`, save; re-login as reception user → nurse roster nav hidden and `/sanatorium/nurse-roster` redirects forbidden.
4. **DOCTOR** role — uncheck `screen:sanatorium.resources`, save; re-login as doctor → resource matrix hidden; sanatorium list still visible if `screen:sanatorium` checked.
5. **Reset to defaults** on RECEPTION → sanatorium split matches seed (reception: resources yes, nurse roster no).
6. `PATCH /api/admin/roles/RECEPTION/permissions` without `admin:access_manage` → 403 for non-admin ops roles.
7. Without `api:sanatorium.episodes.read`, `GET /api/sanatorium/episodes` and `GET /api/sanatorium/episodes/[id]` return **403** (API uses DB, not stale JWT). Without `api:procedures.reception`, `POST /api/procedures` returns **403**.
8. **Wave 2 — CLINIC_ADMIN matrix:** uncheck `screen:admin.catalog` for **CLINIC_ADMIN**, Save (session refresh). Catalog nav item hidden; `/admin/catalog` forbidden after refresh; `GET /api/admin/catalog` returns **403**. Re-check + Save → access restored. OrgOwner SSO still sees all admin screens.
9. **Wave 3 — staff APIs:** uncheck `screen:patients` / `api:patients` for RECEPTION → patients nav hidden; `GET /api/patients` **403**. Uncheck `api:appointments.write` → `POST /api/appointments` **403** (session required). Queue/lab/confirm similarly gated by matrix.
10. **Gap closeout:** role without `api:catalog.read` → `GET /api/imaging-phrases` **403**. Without `api:lab_orders` → `POST /api/lab/import` **403**. Legacy `/api/templates` and `/api/admin/clinical-templates` **removed**. After upgrade, customized matrices: **Reset to defaults** (or grant `screen:admin.program_templates`) so new keys appear. Legacy `screen:admin.templates` expands to diagnostic_catalog + program_templates on parse.
11. **Data scope:** DOCTOR without `scope:episodes.all` (default) → `GET /api/sanatorium/episodes` returns only episodes with a visit / prescription / allocation for that doctor’s Practitioner; detail of another doctor’s episode → **404**. Grant `scope:episodes.all` → full list. Same for labs with `scope:lab_orders.all`. After upgrade: **Reset** RECEPTION/NURSE/LAB_TECH/CLINIC_ADMIN so they gain `scope:*.all`.
12. **Custom role (chief doctor):** Create role `CHIEF_DOCTOR` clone from `DOCTOR`; set **staffKind=DOCTOR** if needed; enable `scope:episodes.all` + `screen:patients`; Save. On the same page **Staff role assignment** — pick a user → `CHIEF_DOCTOR`. Chief sees another doctor’s episode (**200**); plain DOCTOR still **404**. Delete custom role only when `userCount=0`.
13. **FO manager permission (no role-name bypass):** Uncheck `api:procedures.fo_manager` on **CLINIC_ADMIN**, Save + refresh. Package assign modal must **not** show out-of-package Replace solely because role is CLINIC_ADMIN. Re-check permission → Replace returns.
14. **Ops:** after image/DB upgrade run clinic Prisma migrate so `Role.is_system` / `staff_kind` / `clone_from_code` exist; first login or `/admin/access` runs `ensureSystemClinicRoles`.
15. **Empty matrix (Wave 3 hole-close):** Uncheck **all** grants on **CLINIC_ADMIN**, Save + refresh. Admin screens and APIs **403** — access must **not** fall back to the full role template. If pre-upgrade the UI showed an empty matrix but access still worked, use **Reset to defaults** after this wave. JWT without `permissions[]` (legacy session) → re-login (fail-closed pages).
16. **Print gates:** role without `screen:reception.extra_tickets` → `/print/extra-ticket/…` forbidden. Without `screen:lab_orders` → `/print/lab-order/…` forbidden. NURSE with `screen:reports.procedures` (no `screen:doctor`) may open `/print/procedures/…`; with `screen:lab_orders` may open `/print/usm/…`. Course summary `/print/episode/…` any-of `screen:doctor` \| `screen:sanatorium` \| `screen:patients` (reception via sanatorium). Visit-exam print still any-of `api:visits` \| `api:patients`.



## Print forms (CLI-34)

1. Admin -> Settings -> Print branding: set AZ clinic name + phone; save.
2. Lab order workflow -> Print -> three language chips (UI locale selected) -> Print opens the form and the print dialog. Empty / dash / catalog-range-echo analyte rows are absent; № is contiguous on filled rows only (blood, urine, any lab panel — not USM). Same chips on the episode summary, the procedure sheet, and the visit exam. Guest **procedure sheet** Qeyd must not show planner day-block text («2 gün» / «3 gün» / «5 gün» / günaşırı) even when `physioFields.dayBlock` is set on the order.
3. Patient card stay strip **printer** → language dialog → `/print/episode/…?episode=` (stay, anamnesis, complaints, ICD, labs, exam notes, seated procedures). OPEN course still prints (interim note). Results **per-row** print (lab/USM) and Plan **Print schedule** stay separate. Check-up form remains at `/print/checkup/...` (no header button on Results/intake).
3a. **CLOSED course archive (CLI-25):** Admin → Settings → archive cancelled/no-show **on** (default). Open a checked-out guest (e.g. room 503). Plan lists cancelled procedures with status (not `package_assign_adjust` duplicates) plus completed labs; Print schedule / studies / episode match Plan. Toggle **off** → Plan and those three prints show executed only.
4. Qualitative analyte (if configured): enter via select; reprint in another language shows translated label.

## Reception nurse day sheets

1. `/reception/nurse-sheets` — pick a date; table lists nurses with sessions and/or a duty-roster home cabin (full list, no pager). Default: **no** checkboxes selected. **Procedures** column shows **procedure names** (hover = name + code); session modal **Status** uses colored chips; board titles follow UI language (`lang=`).
2. Sort by name / home cabin / session count (header arrows). **Select all visible** / **Clear all**; **Print selected** is enabled only for selected nurses with sessions, confirms when printable N>1, opens `/print/reception-day?bundle=staff&ids=…` (one page break per nurse; print header shows home cabin when set).
3. **Prosedur** filter: picking a procedure keeps only nurses who have that session; Select-all / Print selected apply to the **filtered** list only.
4. Row **printer icon** → one staff sheet (`slice=STAFF`). Row click → modal with that nurse’s sessions for the date (status column shows translated labels via `receptionSheets.orderStatus`, not raw keys) → **Print sheet**. Changing the date closes the modal.
5. Secondary: choose a procedure → **Print procedure sheet** (`slice=PROCEDURE`).
6. Role without `screen:reception.extra_tickets` cannot open the page or `/print/reception-day`.

## Extra tickets (Nafta dual-run, HOT-06)

**Lab (Wave 6):** CI `saas-wave6-hot06-lab` (clinic + hotel) + Super-Admin policy / Issue-ticket UI path — see [`reports/hot06-lab-signoff.md`](../../reports/hot06-lab-signoff.md). Lab unlocks **SHOW** for Super-Admin policy + this Issue-ticket screen. Extension SPA Insert stays **HEADLESS** / field-open. **Not SHIPPED**.

**Field runbook:** [`reports/hot06-field-runbook.md`](../../reports/hot06-field-runbook.md) — do not mark HOT-06 SHIPPED until field checklist is pass.

Prerequisite (ops): clinic cutover policy `elektrawebDualRun` + Sync; hotel org `writeEnabled` + Sync; pool kill switch; extension on **sanatorium** desk with Write ON and SPA open.

1. Doctor assigns a paid extra (`PENDING_PAY` on Müalicə kartı / extras modal — price shown).
1a. Admin → Settings → **Paid extra before payment**. Default **On the plan, marked unpaid**: doctor and reception see the row on the Plan tab with status Unpaid and no clock. Guest procedure print and the episode summary include it with an unpaid mark and empty time and room. Nurse, QR, and the resource matrix do not list it. **Hold until payment** hides it from the plan and those prints until pay or folio. Pay / folio still seats the row and drops the mark.
2. **`/reception/extra-tickets` (Extra tickets)** — pick a room or a name first (the list is empty until then; days before today are hidden for procedures; today's already-paid rows stay, amber, without Pay); then filter by patient/name/origin. List includes unpaid **procedures + paid labs + paid visits**. Row **Banknote** or select rows → **Pay**. ERA posts each line to the hotel folio (procedures also schedule); labs/visits stamp `settledAt`. Procedure cheques still open 3 print copies when issued.
3. Confirm hotel health `writeEnabled` and outbox not stuck `FAILED`. Unknown SPA product must fail enqueue (do not guess).
4. **`/nurse`** — extra without ticket → check-in blocked (`TICKET_REQUIRED`).
5. Walk-in extra lands on Elektraweb **Tibbi Ambulator** house folio / hotel cashier path, not clinic cashier (field).
6. Explicit guest decline → delete `PENDING_PAY`; episode close / hotel check-out auto-purges unpaid pending.

```bash
cd era-clinic && npm test -- --testPathPattern=saas-wave6-hot06-lab
cd era-hotel-pms && npm test -- --testPathPattern=saas-wave6-hot06-lab
```

## Episode procedure assign (CLI-57)

**Status:** SCREEN — not SHIPPED / not Pilot. ADR `docs/adr/clinic/clinic-episode-procedure-assign-modal.md`.

1. **In-house** patient card **Package** tab: **Procedures in package** `+` → left remaining / right assigned (one card per SKU); leftover draft icon +/−; physio form overlay aligned with the left list top; **Save** places. **Saxla** seats new lines **top-to-bottom in add order** (first row claims the day first). Daily free cap is **per package block** (`ProgramTemplateProcedure.dailyDistinctCap`; empty = 1). A new SKU past that block's limit toasts **this package block's daily limit is used up** (`day_full`, not “no staff”). A paid extra does not share that cap and does not burn quota. Bath and paraffin lines have **Əvəz et** before Hamısı; a replacement spends the predecessor block's daily cap. **Plan** tab lists every still-open procedure of the episode (no 25-row page). Reschedule from the plan card can change the day; the resource matrix stays on the same day. The move uses the same slot door: block daily cap, bath rest day, weekly naftalan cap, and a checkout day only when the procedure ends by 12:00. A later day is refused. **Print** shows the checkout day even when it has no procedures, and its last line is **12:00** check-out. Plan chips + print stay in the same card frame. Language picker must sit **above** the card. Print **Doctor** = episode care team (not cabin/roster nurse).
2. **Walk-in:** package block hidden; **Additional procedures** only; reception Pay requires payment receipt/cheque ref.
3. Extras modal shows unit price + muted total; Save → seat/pin then `PENDING_PAY`. **Plan before payment** (default) seats each FIXED extra on its own day and cabin (OPEN: day pin). Plan/guest print show FIXED unpaid only with a cabin; OPEN day-pin may have none. A second Save of the same SKU cannot stack on a day that already holds that code; a seat miss leaves no today-placeholder on Plan. Never-seated unpaid cancel hard-deletes (no `CANCELLED` ghost). Double-click Save must not fire two POSTs. An aborted Save must not leave a mid-seat `PROPOSED` burning stay after ~90s (or after day-end / checkout). **Wait for payment** keeps the row off the plan and those prints, with no cabin.
4. `/reception/extra-tickets` → pick a room or a name; date/time column as `DD.MM.YYYY HH:mm` from `scheduledAt` (cabin optional); nearest first; days before today stay off the list, except today's already-paid rows (amber, no Pay or trash). Due lists only seated/day-pinned unpaid `PENDING_PAY` — never a raw mid-seat `PROPOSED`. Row money icon or ticked rows → Pay. A seated row stays on its cabin. One cheque lists every paid line, 3 copy windows. Trash on a row cancels that unpaid procedure only.
4a. After clinic `dayEndHour`, cron `procedure-no-show-sweep` (only when Settings Cron `noShowNightSweepEnabled` is on) marks today's seated unpaid extras `UNPAID_MISSED`, plus overdue `scheduledAt` and unseated rows created before today, and hard-deletes abandoned unpaid extras still `PROPOSED` (created before today). Future-dated seated stay. Hotel check-out / walk-in close clears every remaining unpaid on the episode (including unseated and abandoned `PROPOSED`).
5. Nurse `/nurse?mine=1`: a seated unpaid extra shows a red **Ödəniş edilməyib** block and no check-in (Queue while before deadline, Late after). QR and check-in stay closed until the ticket. Paid without ticket → check-in `TICKET_REQUIRED`.
6. **Bath replace:** Package modal **Əvəz et** on the bath or paraffin line (before Hamısı) — unused leftover (not completed/checked-in) → another SKU as **free package** quota (`XFER-{predecessor}--{sku}`). Reason required (label `*`, hint ≥7 chars; disabled Add explains why). Target qty obeys the same stay free-day refuse as card `+` (`refuseNoStayRoom` / clamp). XFER rows nest **under the parent** block (envelope own+children); unused rem can **Return** to parent (`transfer-return`). Middle `+` burns all XFER for that SKU before extras. Info shows date, qty, and reason. The replacement spends the predecessor block's daily cap. **Not** auto-seated. Folio/`PENDING_PAY` must not apply. Completing a legally seated package line does not flip it to paid because the day already has three package procedures.
6b. After **Saxla**: green toast lists what placed. When there are misses, the **heat strip is replaced** by an outcome panel (`placed / requested`, grouped reason + short tip, click focuses the lane; **Show load** restores heat). Red miss toast is omitted while that panel is open (quota still returns for unseated rows). When everything placed, green toast only and heat stays. Budget/attempt-cap misses stay in the panel (`packageAssignMissBusy`), not the checkout-morning dialog. Checkout-morning ask for stay-horizon leftovers `no_slot`/`no_day` **and** `same_day`/`day_full` when departure morning is soft-eligible (not Sunday / clinic-closed); while that ask is open those misses are not also red-toasted; otherwise noon-hold PROPOSED is released like ask→No. **Place** pins `endsOn` with `pinStrict` until 12:00 — package and held extras — only when soft-eligible. Hard-series pause/gap before `notBefore` zeros streak; today stays a legal new pin (no second skip). Package card: **one stepper** `N` (working total before Saxla; default = seated) + **gray seated circle** (package fact + unpaid + paid) by the trash + **blue Paketdən** = package fact only. Saxla seats `N−fact` only (`N>F`; `N<F` cuts). After Saxla (incl. partial miss): clear draft/laneTarget — board shows seated only; unseated holes do **not** reappear as goal (`preserveGoals` removed); outcome panel lists misses. Stay days still cap +. Package modal shell uses the near-viewport fill class (published kit does not export `MODAL_FULL_FILL_CLASS` yet). Trash on unlocked package **or** unpaid extras (locked package + unpaid still trashes unpaid); no trash when unpaid=0 and package locked/absent (negative). Hard-series continue: foreign bath day (hydro/iodine) **breaks** streak (no phantom rest). Care team trash asks confirm. `/lab-orders` create: guest picker + catalog chips; no Visit ID / create-modality.
6c. **Card / package-first / holes / load (2026-11-24; locked + 2026-12-02):** Card has **one** −/+ : while package rem > 0 burns package; rem = 0 burns paid extras (first paid + asks confirm once per code:regime). **Consumed/locked** card (no movable sessions): **+** still active while stay free days remain (no left-menu rebuild); **−** peels unpaid or package rem/draft above kept (stops at done/kept). **Paketdən** and **Əlavə** are numbers only (Əlavə unit·sum on one line). API still `QUOTA_REMAINING` if extras while rem>0. Day-series holes → after start-hour (if asked), continue vs fresh before Saxla (before checkout-morning): continue = after last seated bath; fresh = replan from today (pause already resets rhythm); fresh survives start dialog. Assign lane order = `addedAt`; stay grid rows follow **package block order** (same as left menu `procedureOrder`) with a dashed line between blocks; within a block first mark / add order; extras after package. **Əvəz et** collects target physio; transfer remainder never Saxla as `XFER-*` procedureCode (Hamısı opens SKU form). Empty plan right pane = procedure-load heat (cells **%** when capacity known; count/capacity on hover); with marks = stay grid + flush heat (**same** `windowDays` axis + month names in stay header only + **one** shared H-scroll; no gap/title between tables; heat+mark legends **below**). Stay dots: package / unpaid extra / paid extra / done (no heat underlay). After partial Saxla, outcome panel swaps heat until **Show load**. Modal visual fill (local near-viewport class). Pure unpaid lane shows trash; Saxla applies pending removals. Card params = UI locale only (no Latin echo). Open→close with no edits: Saxla disabled, no discard ask. `/sanatorium/resources/load` = heat page (default 21 days; filters; % of capacity).
6d. **Paid OPEN + stay qty (2026-11-24; tail fix 2026-12-02; stepper double-dip 2026-12-02; checkout soft sticky 2026-12-02; no fake-40 / no qty session restore 2026-12-02; card soft goal 2026-12-04):** Stay grid **paid-extra** colour only with `paidAt`; unpaid extras use a separate red mark (not package navy). Unpaid OPEN on plan = `PENDING_PAY`. OPEN that does not fit working days **errors and drops** (no `await_checkout_morning` on today; no checkout-morning ask for OPEN misses). **Miqdar**, **Say** (Əvəz et), fill-all, and card −/+ capped by **free days in the stay tail** today…checkout−1 **inclusive** (past seats outside the tail do not burn the cap; **unsaved package goal and unpaid extras share those free days** — no double-dip past room left; soft checkout +1 only while occupied ≤ tail — not sticky after overflow; checkout morning seating only after ask / `includeCheckoutMorning` on Saxla preflight). Card package `+` goal ceiling = `maxEditableStayGoalQty` (hard outside+tail + at most one soft when soft-eligible and marks not past the hard tail) — bath/paraffin with a full tail may go 3→4 like physio; hard `maxStayGoalQty` stays soft-free (no fake second checkout day / no 7→9). Soft-ineligible checkout (Sunday/clinic-closed / mark already on checkout) keeps goal at hard max. After soft draft fills morning, further `+` refuses (anti-sticky). `staySeatMax` starts at **0** until load (`resolveStaySeatMax` — never invent 40); F5/reopen does **not** restore package/extra qty from `sessionStorage` (keys wiped on open; in-memory draft only until Saxla/discard). One refuse gate (`refuseNoStayRoom` / `canAddOneStaySeat`) for + / form / fill-all / extras. `STAY_QTY_EXCEEDED` on package assign / replace / extras.
7. Print schedule: procedure name with params under title. Extra tickets: Pay opens **3 windows** for the batch (reception / nurse / guest), and each window lists every procedure on that receipt.
8. Package modal: CHECKED_IN / completed cards grey locked for package trash at kept floor; **+** stays when stay free > 0; `−1` peels unpaid or rem/draft above kept (not below done); laterality saved on sites.
9. **Package left menu** and the package-tab quota bars list a block only when it is in the course snapshot and **Show in procedures** is on, in procedure-list order. A block with the box off (typical lab or exam) is absent. `XFER-` nests under its predecessor parent (legacy/orphan XFER may still show under **Əvəz edilmiş**). `+` / **Hamısı** on a lab block creates a lab order; on an exam block, a visit; the physio form and the start-time dialog stay for procedure blocks. Save of a hidden code is `NOT_IN_PROCEDURES`. The quota editor has no block-code field; a new block stores `BLK-…`. Print shows the name, not the code. Quantity above lab/exam quota (or a paid study from the **Diagnostics** tab) creates a paid `LabOrder`/`Visit` awaiting payment — not a procedure cheque row. It stays off `/lab-orders` until Pay; then it is ordinary `ORDERED`. Ready results (package + paid) share the card results list and the course summary print. Patient-card **Tətbiq olunmamış** lives on **Diaqnostika** (not Həkim). Lab order **Düzəlt** writes via `writeLabResultsForOrder` (COMPLETED corrections persist). Procedure load heatmap capacity uses each clinic-day window (short Saturday), not weekday-only hours.
9a. **Diagnostics tab:** `+` opens `DiagnosticsAssignModal` like procedures (assignedStudies locked on the right; package remaining + catalog **group accordion**; dual package/extra steppers; footer **Ödəniləcək** from prices; **no Pay**). Auto package studies cannot be deleted. Package burns amountNet 0. Unpaid on card = **red scales** (aggregate by code) + trash; pay on **Extra tickets** → merge into **blue/green** package scale. Catalog paid while package remaining → 409 `QUOTA_REMAINING`. Intake İLKİN prefers inPackage. Unpaid priced lab GET/print 409; unpaid priced visit complete/CPOE/diagnosis/Rx → 409 `VISIT_AWAITING_PAYMENT`.
10. Opening package assign on an OPEN episode **without** `ProgramInstance` returns **200** + `blockReason` (`NO_PROGRAM_CODE` / `NO_PROGRAM`) — modal shows how to set/open the package (not a generic load failure). Mutations still 409 `NO_PROGRAM`.
11. **Naftalan vannası** overlay: title + **Miqdar** top-right (no duplicate Prosedur field); fill Tam / Oturaq (above navel) / Qurşaq (waist); no zone chips / Tətbiq; **Vanna ardıcıllığı** only if qty > 1. Overlay top aligns with **Paket qalığı** list.
12. Assigned card copy: `Name ×qty (draft)` then one param per line (`naftalanFill`, `bathSequence`, sites — **omit** planner `dayBlock` / «N gün» on cards, stay grid, tooltips; same as guest print). Same SKU must not split into multiple cards.
13. Guest / Doctor / Diagnostics / Plan / Package share one patient-card frame; assign is a modal inside that card. Assigned bath cards show the day-series calendar. Sanatorium list: green / yellow / red course mark and a status filter. Day series and Word blank upload use the procedure-rules and LIS screen permissions.

```bash
cd era-clinic && npm test -- --testPathPattern=cli57-package-assign
```

## Topology — two-org isolation (CP-TENANT-01 / SaaS Waves 5 + 9)

**Status:** **Lab** CI + **Live pool smoke** (opt-in); **Field** still **pending**. Does **not** unlock AC-CLI-TENANT Scaffold ✅, SHIPPED, or SHARED pool sell. Signoff: [`reports/two-org-isolation-signoff.md`](../../reports/two-org-isolation-signoff.md).

### Lab (CI)

```bash
cd era-clinic && npm test -- --testPathPattern=saas-wave5-two-org-isolation
```

Suite: `__tests__/saas-wave5-two-org-isolation.spec.ts` — real kit `mergeWhere` / ALS: Org B list excludes Org A patients/appointments; cross-org get-by-id empty; ALS stamp wins over process bind.

### Live pool smoke (Wave 9, opt-in)

One DB + Prisma tenant extension. Skip (exit 0) unless `ERA_WAVE9_POOL_SMOKE=1`.

```bash
cd era-clinic
# DATABASE_URL = migrated clinic DB
set ERA_WAVE9_POOL_SMOKE=1
node scripts/saas-wave9-two-org-pool-smoke.mjs
```

Record result in signoff **Live pool smoke** section. Live smoke ≠ field; still not Scaffold ✅.

### Field (pending)

### Prerequisites

- Clinic schema with `organizationId` on tenant roots + kit Prisma tenant extension.
- Two distinct org UUIDs (`ORG_A`, `ORG_B`) in one SHARED-ready DB (or sequential appliance binds with clear data ownership).
- Super-admin + clinic ops login with JWT/`organizationId` (Wave 2 request tenant).

### API outline

1. Login / bind as `ORG_A`; create patient / appointment tagged to `ORG_A`.
2. Session as `ORG_B`; `GET /api/patients` (and appointments list) must **not** return `ORG_A` rows.
3. Attempt cross-org update by id from `ORG_B` session → expect 404 / empty (not other org’s data).
4. Negative: raw SQL / admin without filter is out of scope — product path must use kit filter.

### UI outline

1. Ops login → `/patients` as `ORG_A` — list shows only A.
2. After org switch / second appliance → `/patients` shows only B; no A names/phones.
3. Record pass/fail in `reports/two-org-isolation-signoff.md` (field section — do not mark Scaffold ✅ from lab alone).

## Deny (Scaffold BE negative paths)

1. **Module off → 403:** With `industry_clinic` inactive for the session org, operational routes (module gate inside `getSatelliteSession()`) return **403** (`Industry module not active: industry_clinic`). Proof: `__tests__/cli-*-negative.spec.ts`.
2. **OPS:** Cancel COMPLETED appointment refused; double-book / off-shift → 409; reschedule on CANCELLED/COMPLETED denied.
3. **PT / MD:** Patient without FIN/passport/MDM identifier refused; inactive practitioner not bookable.
4. **SAN:** Doctor-confirm skipping earlier PROPOSED → **409** FIFO.
5. **LAB (ops):** Illegal publish/collect/complete status paths refused — **not** live HL7 (CLI-23 External).
6. **CASH:** Settle deny when visit missing / shift closed; live fiscal KKM refused — **not** NBC live (CLI-24 External).
7. **PRINT / CAP:** Missing print source / unsupported lang; critical capacity (slot remaining ≤ criticalPct, or guest-eq mode=`block` at criticalEq) blocks medical-package booking. With default guest-eq **off**, high guest-eq alone must **not** block while slots remain. SatAdmin `/admin/settings` can change thresholds; executive card shows remaining% + bookingAllowed.

## Procedure TTK → Finance (CLI-47)

**Status:** API landed (W1+W2). Sign-off required before SHIPPED. ADR: [clinic-procedure-consumable-ttk.md](../../docs/adr/clinic/clinic-procedure-consumable-ttk.md).

1. SatAdmin → `/admin/master-data` → Procedure types → edit type → **Procedure TTK**: search Finance product, set qty per session, save.
2. Empty BOM: complete a procedure → event `lines=[]`; Finance shows no stock movement for that order id.
3. With BOM: nurse check-in → wait/auto-complete (or complete) → Finance `/inventory` stock OUT for those SKUs (corr = procedure order id). Shortage does **not** block nurse (warn+post).
4. Replay same correlationId → Finance idempotent skip (no double write-off).
5. Out of this UAT: retail pharmacy, Rx reserve, guest folio line per pad.

## Nafta cutover import

**Nafta card wave (2026-08-30) — after deploy:** seed diagnostic + physio catalogs → re-Apply `#23` → optionally `#31` (skip `#32`/`#33`/`#34` for intake). See `NAFTA-CUTOVER-IMPORT.md` § Post-deploy.

1. Dry-run 01–04 in `/admin/import` (preview row counts, no writes). `#26` slots: select all files from `clinic/26-Slots/` (`26-Slots-p01.xlsx` …), not a single full book. Confirm `/api/import` keeps the session cookie (multipart Apply must not 401).
2. **/patients**: identity filters only; open-course badge; hotel room + program filters are on `/sanatorium`. After overlay + Re-Apply `#24`, agency/Həmkarlar (incl. September Reservation) and Extra/Res/CIn/Operator/Payment phrases show in **Proqram / paket** on the sanatorium board.
3. Confirm historical COMPLETED slots do not create folio lines or nurse bonus.
4. After catalog seed + Apply `#31` (skip `#32`): patient **2019** shows **three** USG rows (`USG-BREAST` / `USG-THYROID` / `USG-ABD`) with organ fields plus original Qeyd (`sourceNote`). `/lab-orders` date is clinical day (`collectedAt`), not Apply time. After this deploy: re-Apply `#27` so lab rows have `LabOrderItem` (not empty COMPLETED shells) and single-test Word files (Dimer/CRP/PRL/Insulin/Hormon) bind to catalog codes.
5. Intake checklist: after the first care-team doctor, the card section **İlkin diaqnostik prosedurlar** lists auto analyses and auto diagnostics from the current package template. It does not show a fixed four-row Nafta list. Check-up print form remains at `/print/checkup/...`.
6. Live check-in: opening an episode does not create ECG/USG by itself. Saving the course creates the template's auto analyses, diagnostics, and visits. With no care-team doctor yet, analyses are created and visits wait. The package opens only when anamnesis, one complaint, and one ICD-10 are all present.
7. After re-Apply `#23` (Baku `+04:00` slot parse): Yağmur — two Solyuks times both visible; compact PLAN date+time matches modal for the same `procedure:{id}`; **Növbəti** is nearest `scheduledAt >= now` in Baku (not a 2024 leftover). No 18:36↔10:36 jump after re-import.

## CLI-49 — Physio sites (W2–W4)

SatAdmin:

1. Sign in as `CLINIC_ADMIN`. Open **Catalogs → Physio sites** (`/admin/physio-sites`).
2. Tabs **Sites / Programs / Substances** list seeded rows (after Sync/login copy-if-empty from satellite templates, or `npm run db:seed` then bind; Nafta WO aliases via import / `db:seed:physio:nafta`).
3. Open a site: titles az/ru/en/la, kind Select, coarse MULTI, aliases textarea. Save.
4. Add a substance. Retire it (row stays, picker drops it).
5. `/admin/master-data` → Procedure types → Amplipuls: **Needs site chips** on; order fields include work-kind + electrodes. Ozone: chips off.
6. Tab **Unmatched**: after a slots import with leftover nahiye, a row shows sample + residue. Pick an existing S (`CatalogField` SEARCHABLE) → **Add as alias**. Confirm it does **not** create a new S. Mark a non-anatomy leftover **Not anatomy**. Re-open the same string — status stays resolved (hit count may rise).

Doctor card (no curl):

7. Open a patient with **Proposed plan**. Chips + autocomplete add two S (locale title + Latin on the chip).
8. With ≥2 sites, **Together / In turn** chips appear; pick In turn (`növbəli`).
9. Type a comment in **Note**; it stays after reload. Confirm the line — sites remain on the scheduled plan.
10. Ozone / inhalation: **Note** still shows; site chips hide (`needsSite=false`). Amplipuls shows work-kind I–V + electrode 2/4, not a substance picker.
11. On a laterality-enabled S (knee/shoulder), pick Left/Right/Both. A type without LATERALITY does not show side chips.
12. After cutover `#23` import (seed physio catalog **first**): Solyuks with `Belinə` / `Başına` shows lumbosacral / head chips; naftalan `Tam` shows full-body chip (+ fill `TAM` when gated). **Note** keeps unmatched residue only (not a duplicate of resolved S tokens). Empty catalog UI says catalog not seeded — not «No matches».
13. Compact PLAN on the card lists site chip titles (or «sites — open full plan» when none). BODY_PART contraindications map is **not** the zone picker.

## Medical package assign without hotel SKU (CLI-50 / Wave A)

**Status:** Engineering SCREEN — not SHIPPED.

1. Hotel check-in without resolved `programCode` → `/sanatorium` shows OPEN episode (patient not dropped).
2. **Complete checkup** → Select one of `PKG-STANDART` / `PKG-PREMIUM` / `PKG-DERMA` / `PKG-DETOKS` (empty allowed until submit; ICD/complaint still required).
3. Walk-in registration uses the same four-code Select.
4. Open `/sanatorium?episode=<id>` → patient card opens on the Package tab.
5. Patient card «Gün planını aç» href lands on that deep link.

## Visit CPOE / diagnostic SoT (CLI-10)

**Status:** SHOW — print + card entry; FHIR / whole-visit print remain debt.

1. [x] `/admin/diagnostic-catalog` → Services → **Visit templates** filter → edit fields via field designer (not raw JSON only).
2. [x] `/admin/program-templates` visible only with `screen:admin.program_templates` (not legacy templates key).
3. [x] Doctor: open `/visits/[id]` → pick visit template → fill fields → Save → history row appears.
4. [x] History row → **Print exam** → language dialog → `/print/visit-exam/[cpoeEntryId]` opens and print dialog appears (one entry; diagnoses block; snapshotted labels).
5. [x] Patient card → **Exam notes** section → print icon → same print route.
6. [x] Role without `api:visits` and without `api:patients` → `/print/visit-exam/...` redirects forbidden.
7. [x] Legacy `/api/admin/clinical-templates` and `/api/templates` routes are **gone** (404).

## Program quota knots (CLI-51 / Wave B)

**Status:** Engineering API — not SHIPPED.

1. `/admin/program-templates` — edit entitlement blocks (member SKUs) + knots matrix; composition save bumps version (open stays stay pinned). Empty list shows empty-state row. Print (next to the editor close control) opens a landscape sheet: block name, members (analytes for lab panels, procedure or exam names otherwise), assign mode, quota type, and one column for every night currently on the matrix (defaults 7/10/14/21 plus any added length such as 8 or 9). A stay-basis block repeats its stay quantity in each of those columns. No separate stay-qty column.
2. Instantiate Standart 12 nights → bath quota 9; Premium 13 nights interpolates.
3. Extend/shorten stay from hotel → clinic recalc totals; SCHEDULED procedures remain.
4. Standart→Premium: used baths count against new total; no SCHEDULED cancel.
5. In-quota procedure/lab/visit charge = 0 AZN; over-quota = the catalog price; walk-in without package paid; guest with `noPackageConfirmedAt` paid; missing price → `priceMissing` (admin `?missingListPrice=1`).
6. **W2 block axes:** set assignMode / quotaBasis / requiresDoctor on a block; **İcra is not shown** (LAB→lab order, EXAM→visit, treatment→procedure). Membership list follows block kind (labs from diagnostic catalog, not SVC physio). AUTO badge appears; PER_STAY shows one stay-qty cell.
7. Open episode with AUTO_ON_OPEN lab block → LabOrder created; requiresDoctor visit without care team → `PENDING_DOCTOR`; add care doctor → auto retry.
8. `/sanatorium` list shows packageSignal badge when not OK; Confirm no package stamps `noPackageConfirmedAt`; **Undo no-package** clears it, and assigning a package clears it automatically (guest stops being billed at list price).
9. `POST /api/sanatorium/episodes/[id]/package-apply` retries auto blocks (api:procedures.confirm).
10. Complete a procedure on a hotel episode **without** a package code: amount stays 0 (`awaiting_package`) **and** a `ProcedureChargeLog` row appears — delivered work must not vanish from the cashier backlog.
11. Order a lab for a code with no catalog price on a paid path (walk-in / confirmed no-package): line posts `DEFAULT_OVER_QUOTA_AZN`, never 0, and the code still appears in `?missingListPrice=1`.
12. Switch package on an open episode: codes added by the switch show `quotaUsed` matching already-created in-package fulfillments (not 0).
13. Cancel an intake lab, then `package-apply` → the lab is re-created (a cancelled order must not block retry).
14. With `procedureOverQuotaPolicy = BLOCK`, ordering an over-quota package lab returns 409 `LAB_OVER_QUOTA_BLOCKED`.

## Doctor first-day confirm (CLI-52 / Wave C)

**Status:** Engineering SCREEN — not SHIPPED.

1. After checkup, proposed list sorted with exam/intake first; default checkbox first 2–3.
2. **Confirm selected** only — **Confirm all** removed on `/sanatorium` and patient card.
3. Confirming a later ID while earlier PROPOSED exists still 409 (FIFO unchanged).
4. `/admin/settings` shows Program scheduling mode; Nafta stays **AFTER_CHECKUP** (do not enable ON_CHECKIN for Nafta). Blocks whose step is CHECKIN still run when the guest arrives. The rest of the package waits for the doctor. A CHECKIN lab that is not in the package stays on the extra-ticket desk at its list price. Opening the procedure screen does not move it onto the quota. Intake own-blank uses set/edit/clear modals (date on the row, no checkbox): set cancels the open infect order; clear restores it when no other order of that code exists; while the blank is active, a new order of that code is refused (`LAB_BROUGHT_IN_COVERS`).
5. Fourth same-day in-package procedure → list price; does not burn remaining knot.
6. Soft warn (not hard-block) if confirm batch >3 procedures.
7. Manual `POST /api/procedures` for in-quota package codes stays PROPOSED / 409 — nurse cannot SCHEDULE without doctor confirm.

## Doctor bonus extras (CLI-53 / Wave D)

**Status:** Engineering SCREEN — not SHIPPED.

1. Package-only day (all in-quota COMPLETED, amountNet 0) → doctor-bonus view **0** (bonusEligible false).
2. Over-quota / walk-in extra / 4th same-day paid → appears in IN_HOUSE or WALK_IN bucket.
3. `/admin/settings` doctor bonus % defaults **0**; report shows base AZN × % columns when set. FO must supply % before pilot — engineering does not invent (see `reports/nafta-pkg-pilot-punch.md`).
4. Confirming PROPOSED package lines does not add those lines to bonus.
5. PATCH doctorBonusPercentInHouse / WalkIn works; i18n en/az/ru present.

## One stay two episodes (CLI-54 / Wave E)

**Status:** Engineering SCREEN — not SHIPPED.

1. Mix card (Premium + Standart) → two `/sanatorium` rows, same room; two PatientRef / ProgramInstance.
2. Extra charge on wife does **not** burn husband’s quota.
3. Checkout closes both OPEN episodes.
4. Same-SKU couple (both Standart) still two charts.
5. Share rooms remain two reservations (regression).
6. **Idempotency:** duplicate `CHECKED_IN` / from-stay for the same reservation + pax (or primary without MDM) must **not** create a second `P-*` / OPEN episode — reopen the existing stay (`hotelStayId` + Serializable).

## Episode as care course (CLI-55) — SCREEN

**Status:** SCREEN (waves W1–W4 landed). Keep SCREEN until field punch — do not claim SHIPPED / SHOW / Pilot.

ADR: [clinic-episode-as-clinical-course.md](../../docs/adr/clinic/clinic-episode-as-clinical-course.md).

1. Patient card — episode CatalogField (default latest); anamnesis (+Anamnesis modal once per episode, then edit; author specialty + name under text) above CI → complaints/ICD (author under each row) → clinical blocks; CLOSED = read-only.
2. Empty OPEN anamnesis → confirm procedures disabled / API `409 ANAMNESIS_REQUIRED`; demographics save works without anamnesis.
3. Second OPEN walk-in for same patient → `409 WALK_IN_OPEN_EXISTS`.
4. `/sanatorium` Close on idle WALK_IN; refuse when live procedures or open labs remain (no silent cancel).
5. Returning guest intake creates ECG/USG on the **new** episode (does not skip last year’s labs).
6. Print checkup/procedures with `?episode=` for a past course does not mix the new stay.

## Episode care team (CLI-56) — SCREEN

**Status:** SCREEN. Not SHIPPED. ADR: [clinic-episode-care-team.md](../../docs/adr/clinic/clinic-episode-care-team.md).

1. Reception opens patient card from `/sanatorium` → sees identity + package + **Care team** only.
2. **+ Doctor** (therapist / gyn / uro …) → Save → doctor with assigned-only scope sees the course on `/sanatorium`.
3. Clinical blocks (anamnesis, CI, complaints/ICD, plan/confirm) appear only after ≥1 care-team doctor.
4. Empty care team → API `409 CARE_TEAM_REQUIRED` on anamnesis / complaints / diagnoses / complete-checkup / procedure assign.
5. Doctor already on team can **+ Doctor** peers; first assign requires RECEPTION/admin (`scope:episodes.all`).
6. Appointments linkage deferred (Pattern B `/appointments` unchanged).
7. `VISIT-SANATORIUM-INTAKE` checklist → **Keçdi/Passed** when OPEN episode has anamnesis + ≥1 complaint (diagnosis optional).
8. Same trigger **auto-opens** stay `programCode` as `PROPOSED` (`tryOpenProgramAfterTherapistStage`) — do not wait for labs. Then Confirm 2–3.
9. `/sanatorium` list rows: light sky tint when care team assigned; light red tint when not.
10. If episode has no `programCode`, proposed stays empty until package is set (walk-in Select / hotel product).

## Bath day series, clinic days, Word lab blanks (CLI-58 / 59 / 60) — SCREEN

**Status:** SCREEN. Not SHIPPED until these steps pass on a pilot org. Migrations `20261015120000_day_series_calendar_blanks` and `20261118120000_day_series_policy` must be applied first.

1. `/admin/procedure-rules` → **Day series** → modal create/edit: multi procedure picker + chips, mode, weekly cap, fills-rest help. Seed may create NAFTALAN / HYDRO / IODINE when missing; live orgs without HYDRO/IODINE must add fills-rest series here. Settings has **no** Baths chip (link under Procedures).
2. `/sanatorium` → patient card → package modal → **Saxla** joints all day-series SKUs in one calendar (fills-rest on hard-series rest). If the first hard pin misses (`same_day`), afternoon then **fact-replan** (never land on rest). Cabin bag shared with FIXED. No mini calendar. Measure clinic RSS on a full-package morning Saxla (expect under mem_limit).
2a. Hard-series rhythm beats qty / stay end (any mode N+R from Day series): short stay with excess qty must **not** densify (same rest gaps as a fitting qty; leftover stays unseated / PROPOSED). Plan-card day move that would break streak → 409 `SERIES_RHYTHM`. Schedule recalc keeps `continue` + illegal filter (does not skip rest to pack the horizon).
3. `/admin/working-hours` (or clinic days) → close one civil day → schedule recalc preview lists moved sessions → Apply (super-admin only). Recalc does not stack two sessions at 09:00 for one guest.

4. Super-admin: paste episode id → **Preview reseat** / **Reseat future plan**. Future `SCHEDULED` retimes; `CHECKED_IN` / `COMPLETED` stay. Do not delete orders.
4a. Default week template keeps Sunday closed. Saxla / matrix has no Sunday slots unless `/admin/settings` opens that civil day. Super-admin **Preview closed days** / **Move off closed days** shifts leftover Sunday `SCHEDULED` to the next working day (not a full stay recalc).
4b. Resource-matrix reschedule stays on the same day (409 `CROSS_DAY` when the day changes). The plan card can change the day through the same door: block daily cap, bath rest, series rhythm (`SERIES_RHYTHM`), weekly naftalan, closed clinic, and a checkout day only when the procedure ends by 12:00. The next day is 409 `PAST_CHECKOUT`. Paid same-day `POST /api/procedures` seats through the same pin-day grid; a closed day is 409 `CLOSED`.
5. `/lis/panel-templates` → **Word blank** mapper → upload a `.docx`, map analytes to cells → Save.
6. Open lab order → results step → pick the blank profile → upload a filled `.docx` from the lab → mapped analyte values appear in the result lines → Save.
7. Apply any package → the course has `LAB-CBC` and `LAB-URINE`; urine reference shows U-SG 1010–1030 and U-PH 6.0–7.4.

