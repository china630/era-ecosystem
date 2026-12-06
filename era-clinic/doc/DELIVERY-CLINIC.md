# DELIVERY-CLINIC

PRD: [../PRD.md](../PRD.md)

## K0 (done)

- [x] PRD v1.1, scaffold, SSO, `/appointments` placeholder

## K1 — MVP приём

- [x] Patient ref API + `/patients` registry UI (M1)
- [x] Practitioner + room models; SatAdmin CRUD `/admin/master-data` (M2)
- [x] Schedule + check-in (K-02) — `/appointments`
- [x] Appointment create UI (K-01) — modal on `/appointments`
- [x] Visit services + close → `SATELLITE_CLINIC_VISIT_COMPLETED` E2E

## K2 — Лаборатория

- [x] LabOrder model — `visitId`, `collectedAt`, `resultJson`, `publishedAt`
- [x] Status lifecycle — `ORDERED → COLLECTED → RESULT_READY → PUBLISHED → COMPLETED`
- [x] K-06 — `POST /api/lab-orders` with `visitId`, `testCodes[]`
- [x] K-08 — `POST /api/lab-orders/[id]/collect`
- [x] K-09 — `POST /api/lab-orders/[id]/results`
- [x] K-10 — `POST /api/lab-orders/[id]/publish`
- [x] K-11 — `POST /api/lab-orders/[id]/complete` → `SATELLITE_CLINIC_LAB_ORDER_COMPLETED`
- [x] K-06…K-11 UI — `/lab-orders/[id]` stepper workflow; step chips carry role hints (nurse/lab tech/doctor/cashier); structural results table (`items[].results`, fallback `resultJson`) replaces raw JSON dump; Print stub
- [x] Lab orders list — `GET /api/lab-orders` paged (`{data,total,page,pageSize}`; status/criticalOnly/modality/patientRefId/dateFrom/dateTo on collectedAt); DATA_TABLE columns (services, patient, modality, status, amount, date); `GET /api/lab-orders/[id]` for the detail page

## K3

- [x] CLI-05 practitioner day matrix — `/appointments` + `GET /api/appointments/calendar`; legacy `/scheduling` page + `GET /api/scheduling/slots` + `getAvailableSlots` **removed** (no redirect stub)
- [x] CLI-35 sidebar cleanup — Setup split into **Catalogs** / **Rules & data**; `/admin/wards` moved under Inpatient module; `/executive` merged into Home for owners (`canViewExecutive`) and route deleted; `/admin/catalog-favorites` merged into `/admin/diagnostic-catalog` favorites tab and route deleted; catalog labels disambiguated (Service prices vs Diagnostic catalog)
- [x] 2026-11-30 SatAdmin nav IA — Catalogs · Facility & staff×4 · Rules · Templates · Platform; ADR [clinic-admin-nav-ia.md](../../docs/adr/clinic/clinic-admin-nav-ia.md); supersedes the two-bucket CLI-35 setup labels
- [x] CLI-36 practitioner shift rotation — `PractitionerScheduleRule`/`PractitionerScheduleException`; rule engine (WEEKLY / WEEK_PARITY / MONTH_DAY_PARITY / CYCLE) + per-day hours + exceptions; matrix blocks off-shift slots; create/reschedule guard (409 off-shift); SatAdmin **Shifts** modal on `/admin/master-data` (`GET/PUT /api/admin/practitioners/[id]/schedule`); ADR [clinic-practitioner-shifts.md](../../docs/adr/clinic/clinic-practitioner-shifts.md)
- [x] CLI-37 UI list/filter standard — global `EraListFilterBar` instant filters (no Apply; Reset inline; `useDebouncedValue` 300ms); clinic home full-width + shared date; ops/SatAdmin tables name-first + Lucide icon row actions; DESIGN + UI_PLAYBOOK updated
- [x] CLI-38 staff kind + monthly duty roster — `Practitioner.staffKind` (DOCTOR/NURSE/LAB/BATH/MASSAGE); procedure chart lists doctors, nurses, bath attendants, and massage therapists; several people per procedure SKU; `StaffDutyRoster`/`StaffDutyLine`/`StaffAbsence`; optional `StaffDutyLine.homeResourceId` (person×procedure home cabin); `/sanatorium/nurse-roster` (head doctor); Saxla seats the pair only; Approve/Təsdiqlə/Saxla-on-approved reseats future STAFF + LOCATION with home-pair-first + in-pass cabin+staff simulation, miss summary toast, Layer B `roster_reseat` audit; creates STAFF on orphan OPEN day-buckets; SA `GET /api/procedures/:id/trace` journal (matrix + guest plan + nurse info); SA `GET …/episodes/:id/procedure-journal` course feed (Course history → Procedures → Trace drill-down); dual-post / mixed-home warnings; matrix staff-missing hint + check-in confirm; clinic-local absences (Finance HR later); ADR [clinic-staff-duty-roster.md](../../docs/adr/clinic/clinic-staff-duty-roster.md)
- [x] CLI-38b duty roster dual view + day substitution — by-nurse table (same SoT as by-procedure); `StaffDutyDayOverride`; planner: override → posted → **no** silent skilled-pool substitute when posted absent; head doctor only; ADR amend 2026-09-03
- [x] CLI-39 sanatorium ICD-10 search/picker — WHO ICD-10 2019 `IcdCode`; `GET /api/icd`; `IcdPicker` (`CatalogField` SEARCHABLE) on `/sanatorium`; selectable CATEGORY/LEAF only
- [x] CLI-40 visit + inpatient + print + favorites — `VisitDiagnosis` / `AdmissionDiagnosis`; `/visits/[id]`; `/inpatient` diagnoses modal; print checkup diagnosis block; `/admin/icd-favorites` (pin + retire, no title CRUD)
- [x] CLI-41 platform ICD-10 gateway — orchestrator `GET /platform/v1/catalog/icd10` in-process from shared generator (not data-hub); clinic optional sync
- [x] CLI-42 diagnosis report — `/reports/diagnoses` + `GET /api/reports/diagnoses`
- [x] CLI-49 physio S catalog + order sites — SatAdmin `/admin/physio-sites` (incl. Unmatched queue); `sites[]` + doctor chips + `note`; type-gated fields; `#23` nahiye matcher; coarse `bodyPart` derived
- [x] Discount audit (K-13) — API + visit card modal UI
- [x] Executive dashboard (K-14) — `ExecutiveDashboard` on Home `/` for owners (`canViewExecutive`) + `GET /api/executive/summary` (`BUSINESS_OWNER`); standalone `/executive` route removed (nav cleanup)
- [x] Multi-room schedule (drag reschedule) — см. Product modules M9 (v1.0)

## K4

- [x] LIS file import — **v1.1** (M11)
- [~] Patient portal (M8 PARTIAL) — `/portal` + `/api/portal/session` lab results only; not full booking/docs/pay

## K5 — Sanatorium bridge (Wave 3 Nafta)

- [x] `ClinicalEpisode` — `reservationId`, `hotelStayId`, `globalPersonId`, org scope
- [x] `ClinicalComplaint`, `ClinicalDiagnosis`; `LabOrder.clinicalEpisodeId`
- [x] `POST /api/sanatorium/episodes/from-stay` — hotel check-in bridge (public path + `X-Clinic-Bridge-Secret`)
- [x] `/sanatorium` — in-house guest list + episode detail (US-06, US-07); list **1-click** select / **2-click** open Guest (FO reservations pattern); icons stay one-click
- [x] Treatment chart — `GET /api/sanatorium/episodes/[id]/schedule`, program quota on episode detail, `POST ?action=instantiate-program`
- [x] `/sanatorium` treatment chart UI — date picker, procedure slots, quota summary (Wave C Nafta)
- [x] Lab results API — `refMin`, `refMax`, `flag` on result lines
- [x] UAT: see [UAT-SMOKE.md](UAT-SMOKE.md) § K5 (if present) or README smoke below

**Migration:** `20260528110000_k5_sanatorium`

**Hotel hook env:** `CLINIC_API_URL`, `CLINIC_BRIDGE_SECRET`, `HOTEL_ORGANIZATION_ID` on era-hotel-pms.

## K6 — Platform add-ons (v1.0)

- [x] Notifications + booking cron (T-24h) — Live
- [x] Portal link on lab publish — `createPortalLink` MVP
- [x] Billing snapshot consumer — `GET /api/platform/billing-snapshot`
- [x] Payment link on visit/lab complete (MVP)
- [x] Delivery/loyalty/domains on lab publish

Client: `@era/satellite-kit`.

## Platform session (v1.0)

- [x] Platform session via SSO — `PlatformSessionBarServer`, executive `canViewExecutive`
- [x] Local operational RBAC unchanged; no local Orch RBAC API (N/A); MDM N/A on satellite

## Operations (v1.0)

- [x] Lab lifecycle + executive summary
- [x] Sanatorium bridge (hotel integration)
- [x] Admin settings UI `/admin/settings` — persisted via `/api/admin/settings`

## Admin master data (2026-06-15)

Coverage: [COVERAGE_MATRIX CLI-*](../../docs/COVERAGE_MATRIX.md#era-clinic-cli)

- [x] `/admin/master-data` — practitioners ops catalog (staff kind, skills); hire via CP Workforce when `cp_workforce` (`GET /platform/v1/workforce/policy`); POST practitioners **403** when CP hire active
- [x] `/admin/wards` — ward/bed create+edit+delete modals
- [x] `/patients` — registry list + create modal (M1)
- [x] `/admin/catalog` — service cache + Finance sync + Nafta price import (`POST /api/admin/catalog/import-nafta`, one price, department / kind filters)
- [x] `/admin/diagnostic-catalog` — single form SoT (incl. visit + field designer); `/admin/program-templates` — sanatorium packages; `ClinicalTemplate` table dropped
- [x] Visit exam print — `/print/visit-exam/[cpoeEntryId]` from CPOE history (one entry); FHIR + whole-visit print = debt in CLINICAL_AND_PROGRAM_TEMPLATES.md
- [x] `/admin/procedure-rules` — compatibility + FIFO sequence rules (modal)
- [x] `/admin/audit` — satellite audit log viewer (CLI-19); Layer A via `jsonOk` + fail-closed CI; Wave B ClinicReceipt SETTLE/VOID + ClinicShift — HTTP_MUTATION UAT still open
- [x] Docker `CLINIC_RUN_SEED=false` on droplet; `db:seed` = ICD + satellite templates; kitchen sink = `db:seed:demo` (never entrypoint fallback)
- [s] HL7 LIS prod adapter — CSV only until vendor

## Product modules (v1.0)

Source: [MODULES_CATALOG](../../docs/MODULES_CATALOG.md)

- [x] M6: Service catalog cache API + SatAdmin `/admin/catalog` + sync + Nafta import; catalog-driven procedure pricing on create/complete (`resolveProcedureAmount`); `ServiceCatalogKind` (PROCEDURE/DIAGNOSTIC/LAB/VISIT/OTHER) — procedure-type picker uses `kind=PROCEDURE` only
- [x] M5: Critical lab flag UI on publish (beyond refMin/refMax)
- [x] M9: Multi-room drag reschedule
- [s] M14: Telehealth STUB — module key + lab publish `telehealthUrl` only; no `/telehealth` UI

## Planned — v1.1

- [x] M10: EHR templates / CPOE lite
- [x] M10 pack: standard diagnostic + lab templates v1.2 — [DIAGNOSTIC_AND_LAB_CATALOG.md](./DIAGNOSTIC_AND_LAB_CATALOG.md) + `prisma/seed-data/diagnostic-lab-catalog.json` (85 studies, 48 lab panels, ~362 analytes, 13 visits, 7 packages)
- [x] Diagnostic catalog UI — picker on `/lab-orders`, template result form on `/lab-orders/[id]`, favorites tab on `/admin/diagnostic-catalog` (`Tenant.catalogFavoriteCodes` + mode; standalone `/admin/catalog-favorites` route removed)
- [x] Diagnostic catalog **DB source of truth** (CLI-32) - Modality/DiagnosticService/DiagnosticAnalyte; seed from JSON; SatAdmin `/admin/diagnostic-catalog` CRUD. Unscoped `AnalyteDictionary` (310 codes) fills the add-analyte modal; panel norms stay on the panel - ADR [clinic-diagnostic-catalog-db.md](../../docs/adr/clinic/clinic-diagnostic-catalog-db.md)
- [x] Lab order normalization (CLI-32) - `LabOrderItem` + `LabResult`; dual-write legacy `testCode`/`resultJson`; backfill; results read-only after PUBLISHED; `/lab-orders` DATA_TABLE + filters/pagination
- [x] Patient card clinical sections — `/patients/[id]`: contraindications (collapsed by default) → ICD-10 (open episode) → now/next (incl. pending labs ORDERED/COLLECTED/IN_PROGRESS) → results preview → plan preview; history/plan modals; `GET /api/patients/:id/card-summary` + `…/card-feed`; diagnoses `GET/POST/DELETE /api/patients/:id/diagnoses`; admin card limits in settings
- [x] Patient clinical demographics — sex, birthDate→age, blood group, emergency contact on `PatientRef` ops cache; register + card UI (CLI-28 / ADR clinic-patient-clinical-demographics)
- [x] Ops home (Ana səhifə) — `/` day dashboard + `GET /api/ops/day-summary` (appointments, procedures by status/type, queue, labs, overdue; inpatient beds when preset) (CLI-29)
- [x] Patient clinical timeline API (legacy feed) — `GET /api/patients/:id/timeline` (Baku day groups; still available). Linked Appointment+Visit collapse to one visit row (slot `scheduledAt`, href `/visits/[id]`); appointment-only rows remain for slots without a visit.
- [x] Procedure day-ops (CLI-26) — ADR [clinic-procedure-day-ops.md](../../docs/adr/clinic/clinic-procedure-day-ops.md): check-in → `CHECKED_IN`; auto-complete by `endsAt`; `NO_SHOW` burns quota + may charge; MANUAL channel + `checkInRequiresQr`; cron auto-complete / no-show sweep (**HH:30 Asia/Baku** via `noShowNightSweepHour`, default 00:30 — closes **yesterday** only when `noShowNightSweepEnabled`; SA `POST /api/admin/procedure-day-close`); nurse board (queue / in progress / late until day end / done, fullscreen; seated `PENDING_PAY` ages to Late after deadline); resource matrix modal Check-in when `receptionProcedureCheckIn` (Nafta default on) + `calendar?locale=` catalog names; SA **second-row** matrix actions: green **A check-in** → `POST …/admin-plan-check-in` (fact=plan; cabin required; past end → COMPLETED); amber **A NO_SHOW** → `POST …/admin-no-show` (FIXED+cabin); slate **A Restore** → `POST …/admin-restore` (CHECKED_IN\|NO_SHOW→SCHEDULED; COMPLETED refused); green/amber **Was/Was not** → POST …/admin-past-attend (OPEN past; nurse Late+list+matrix); purple **A-Pay** UI stub (not wired); bonus = `checkedInAt` + status in CHECKED_IN/COMPLETED
- [x] Multi-resource scheduling (CLI-30) — ADR [clinic-multi-resource-scheduling.md](../../docs/adr/clinic/clinic-multi-resource-scheduling.md): Pattern A sanatorium (`ProcedureTypeRequirement` + `PractitionerSkill` + `ProcedureAllocation`); Pattern B outpatient optional `Appointment.resourceId`; SatAdmin skills/requirements on `/admin/master-data` (Add+Edit: resource + STAFF HARD/SOFT; backfill missing reqs); planner honors SOFT (shared nurse pool)
- [x] Scheduling time layers (CLI-26/30/31 follow-up) — ADR [clinic-scheduling-time-layers.md](../../docs/adr/clinic/clinic-scheduling-time-layers.md): per-type `resourceGapMinutes` + `patientRestMinutes`; occupying-tail; matrix paints gap as dashed **cabin rest** (not free emerald); day board rows sorted by `Resource.name`; Nafta gel 10/0/15; laser/darsonval gap 0; paraffin cycle 20; baths follow tenant 09–17 (SatAdmin may extend a type); SOFT nurse ≠ cabin gap
- [x] Doctor-confirmed FIFO planning (CLI-31) — ADR [clinic-doctor-confirmed-fifo-planning.md](../../docs/adr/clinic/clinic-doctor-confirmed-fifo-planning.md): package → `PROPOSED`; doctor `POST /api/procedures/confirm` → `placeConfirmedProcedures`; incremental context from existing orders; `bodyPart` + rotation/substitution rules; peak `extendedEndHour`; cabins, body part, rotation, and substitution are master data (`planning-rules` import does not rewrite them); bulk-cancel+replace; external lab >90d block; fasting next-morning labs
- [x] Clinic→hotel capacity foresight (CLI-27) — ADR [clinic-hotel-capacity-foresight.md](../../docs/adr/clinic/clinic-hotel-capacity-foresight.md): remaining% slot inventory (tenant warn/critical %); guest-eq mode default **off** (Nafta-safe); SatAdmin `/admin/settings`; critical blocks medical booking; `SATELLITE_CLINIC_CAPACITY_CHANGED`
- [x] M11: LIS analyzer import
- [~] M12: Insurance / DMS eligibility — PARTIAL Finance proxy (not full policy/limits product)
- [x] Ops UX wave (2026-07-19) — Tenant working hours in `/admin/settings`; patient registry paginated filters + anamnesis gate; inpatient ward tiles + `/inpatient/census`; matrix horizon/patient filters
- [~] M13: Inpatient / bed management — **PARTIAL** ward-lite (ADT-light + `/admin/wards` + daily charge + census); not full HIS

## vNext — Clinic + shared fiscal (2026-06)

ADR: [sanatorium-vnext.md](../../docs/adr/clinic/sanatorium-vnext.md). Migration: `20260603120000_clinic_vnext`.

### Foundation

- [x] `@era/contracts` — `globalPersonId` envelope; `SATELLITE_CLINIC_PROCEDURE_COMPLETED`, `PRESCRIPTION_ISSUED`; hotel `GUEST_CHECKED_IN/OUT`, `ROOM_CHANGED`
- [x] Orchestrator guest QR issue/verify + `satellite-kit` helpers; clinic `PatientRef.globalPersonId`
- [x] Finance `AccountingAdapter` + dispatch handlers for new clinic/hotel events
- [x] `patientOrigin` / `billingTarget` on Visit/Episode; enums for appointment/visit status

### `@era/fiscal`

- [s] `@era/fiscal` NBC/Cybernet — mock/stub until prod cert

### Clinic UX

- [x] Appointment create/reschedule conflict check (`detectSchedulingConflict`); id-based drag reschedule on `/appointments` matrix
- [x] Procedure inventory matrix — `/sanatorium/resources` + `available-slots` (hotel-like free/blocked)
- [x] Reception Location matrix UX + nurse mine filter — sticky day board (`ResourceDayMatrix`), calendar `endsAt`/status/procedureCode; `GET /api/procedures?mine=1` STAFF allocation filter on nurse queue
- [x] Visit card + CPOE on `/appointments`; ICD catalog `GET /api/icd`
- [x] `/doctor`, `/nurse`, `/cashier` + nav; clinic role guards
- [x] CLI-33 cashier ops — queue + shift X/Z + unified bill settle (LOCAL/FOLIO/HUB) + receipt history VOID/reprint + over-quota tab (`ProcedureChargeLog`); fiscal remains `[s]` CLI-24
- [x] Catalog sync — Finance URL with local fallback
- [x] Portal token scope; public `/portal`, `/booking`
- [x] Web booking widget → orchestrator `createBookingAppointment` + local appointment

### Sanatorium cross-satellite

- [x] Billing router: `WALK_IN` → finance event; `IN_HOUSE` → hotel `room-charge` MEDICAL
- [x] Nafta dual-run extra tickets: `/reception/extra-tickets` + hotel Elektraweb outbox at issue (not `COMPLETED`); nurse `TICKET_REQUIRED`. HOT-06 remains HEADLESS.
- [~] CLI-58 SCREEN: day series (`/admin/procedure-rules` tab: per-series `modeCode`/`weeklyCap`/`afternoonPinRetry`/`fillsRestDays` + clinic defaults) + joint Saxla seat for all day-series SKUs; pin miss → afternoon (if series allows) then `nextLegalSeriesDay` fact-replan capped by stay end (not last+21); bath minutes and closed weekdays share `listClinicDays` with physio; manual matrix move stays same-day; the plan card may change the day through `evaluateCandidateSlot` (block cap, bath rest, weekly cap, checkout until 12:00; no snap); `/admin/settings` reseat overlaps + move off closed days (super-admin); Settings «Baths» chip removed (link to Day series); package modal has no mini calendar; bath rest is the series rhythm from the first remaining bath, plus stored `physioFields.restYmds`; `planning-rules` import creates missing series only (HYDRO/IODINE fills-rest); UAT open — not SHIPPED
- [~] CLI-59 SCREEN: clinic calendar day open/close (`/admin/settings`) + super-admin schedule recalc preview/apply; UAT open — not SHIPPED
- [~] CLI-60 SCREEN: Word lab blanks (`/lis/panel-templates` mapper; lab order reads a filled `.docx` into result lines); `LAB-CBC` + `LAB-URINE` on every package apply; urine U-SG 1010–1030, U-PH 6.0–7.4; UAT open — not SHIPPED
- [~] CLI-57 SCREEN: package balance assign modal + extras `PENDING_PAY`; org route `PLAN_BEFORE_PAY` (default, legacy `SHOW_ON_PLAN`) seats each unpaid extra on its own day and cabin, nurse red block, day-end `UNPAID_MISSED` (today seated + overdue + unseated before today); `/reception/extra-tickets` date `DD.MM.YYYY HH:mm` when `scheduledAt` set; checkout closes all remaining unpaid; `HOLD_UNTIL_PAY` hides them until pay; Pay keeps a held cabin or seats then ticket×3; storno of one cheque line; `inPackage` flag; walk-in extras-only; Replace+FO manager; per-block daily cap (physio 3 / bath 1 / paraffin 1, paid extras in the block share it); bath Saxla pin miss afternoon/next-day (CLI-58); `package_assign` audit `startOn`/`startHour`; over-quota lab/visit → paid `LabOrder`/`Visit` (Diagnostics tab + pay-gate); UAT open — not SHIPPED. ADR `docs/adr/clinic/clinic-paid-diagnostics-from-episode.md`
- [~] Paid diagnostics from episode SCREEN: package burns `amountNet=0`; heal; DiagnosticsAssignModal = package lanes (assignedStudies lock, accordion, Ödəniləcək, no Pay); auto LAB analyses+diagnostics stamp inPackage like visits + studyBalances heal (assign GET + day-1 linkExisting; remaining quota); Extra tickets labs+visits; `QUOTA_REMAINING`; UAT open — not SHIPPED. ADR `docs/adr/clinic/clinic-paid-diagnostics-from-episode.md`
- [~] CLI-64 SCREEN: patient assignment ledger `/reports/patient-assignments` + print; one episode; procedures/labs/visits; room+kind filters; amount after payment acceptance; UAT open — not SHIPPED. ADR `docs/adr/clinic/clinic-patient-assignment-ledger.md`
- [~] Walk-in groups (CLI-61 SCREEN): `/sanatorium/walk-in-parties` — list + ModalShell CRUD; empty selects; sticky doctor; physio on procedure add; line grid + Eye; no journal in ops modal; hotel cashier basket (`basketRef`). Not SHIPPED. ADR `docs/adr/clinic/clinic-walk-in-party.md`
- [~] Open attendance + SAME_DAY (CLI-62 SCREEN): `ProcedureType.openAttendance` → `schedulingMode` OPEN day-bucket (different codes share a day, same code once); Saxla/confirm/reseat via `placeOrPinOrders` writes plan STAFF from nurse roster (miss `staff_missing`); Approve creates STAFF on orphan OPEN; nurse seat-on-arrival keeps plan STAFF; SAME_DAY rebase seated FIXED only; matrix foresight; settings STRICT|SAME_DAY+until; `orderCountsForWallClockRest` — OPEN unseated day-anchor out of FIXED restGap / overlap / compatibility. UAT §11b open — not SHIPPED. ADR `docs/adr/clinic/clinic-open-attendance.md`
- [~] Courses without room (CLI-69 SCREEN): `/sanatorium` **New course** menu (Ambulatory / Group / Staff); ambulatory `courseDays` → `plannedEndsOn` + no-package; Workforce picker + `POST …/staff-course` → `PKG-STANDART`; `PATCH …/course-window`; package assign on WALK_IN only with `ProgramInstance`. UAT §11c open — not SHIPPED. ADR `docs/adr/clinic/clinic-course-without-room.md`
- [x] Hotel lifecycle emit on bus only (no direct hotel→clinic HTTP); orchestrator fan-out → clinic `POST /api/integration/hotel-lifecycle` (entitlement `industry_clinic` + `SatelliteEndpoint` registry); program templates + scheduler service
- [~] Wave A dual-run (CLI-50 SCREEN): episode always opens without hotel `programCode`; staff Select `PKG-STANDART|PREMIUM|DERMO|DETOKS` on `/sanatorium`; `?episode=` opens the patient card Package tab; ADR [nafta-medical-sku-dual-run.md](../../docs/adr/clinic/nafta-medical-sku-dual-run.md)
- [~] Wave B PDF quota knots (CLI-51 SCREEN): `ProgramTemplateQuotaKnot` + `quotaFor` interpolate; `ProgramTemplateBlockMember` whitelist; **template versioning** + `entitlementSnapshot` pin; `recalcProgramQuotas` night-only keeps pin; super-admin package apply adopts the current version and cancels excess future `SCHEDULED`/`PROPOSED`; `/admin/program-templates` entitlement blocks + knots matrix (`max-w-4xl`); ADR [nafta-program-quota-knots.md](../../docs/adr/clinic/nafta-program-quota-knots.md)
- [~] W1 entitlement usage: LabOrderItem/VisitServiceLine `inPackage`+`packageQuotaCode`; single COUNT SoT (`entitlement-usage.service`); charge uses `packageQuotaCode`; intake stamps balances when ProgramInstance matches; UI UAT deferred
- [~] W2 block axes + auto-apply: `assignMode`/`fulfillment`/`quotaBasis`/`requiresDoctor` on template blocks; `applyPackageAutoBlocks` (course save calls `CARE_TEAM`; episode open does not; OPEN/DAY1/MANUAL_RETRY remain); `packageSignal` + confirm-no-package; intake blocks on import `#23` PKG-* (optional `npm run db:seed:intake-blocks` / `db:seed:demo` only); admin matrix PER_STAY + auto badge; UI UAT deferred
- [~] W3 entitlement charge: one catalog price; `resolveEntitlementCharge` for labs/visits/procedures; intake/lab create priced from entitlement; admin `?missingListPrice=1`; cashier skips zero package lines
- [~] W1–W3 audit fixes: `noPackageConfirmedAt` reversible (`DELETE …/confirm-no-package` + auto-clear on new instance); `recalcProgramQuotas` re-syncs codes it creates; `applyPriceMissingFallback` for labs/visits (no paid line at 0); episode-less lab orders priced from catalog; `awaiting_package` written to `ProcedureChargeLog` (`forceLog`); charge instance resolved from the order's episode; VISIT blocks always wait for a doctor; `CANCELLED` lab no longer blocks retry; over-quota labs honor `procedureOverQuotaPolicy` (`LAB_OVER_QUOTA_BLOCKED`)
- [x] Plan 2.9: `notifyClinicCheckIn` removed; `ProcessedEvent` idempotency on lifecycle ingress
- [x] `PRESCRIPTION_ISSUED` / `PROCEDURE_COMPLETED` + retail reserve/write-off endpoints

### Hotel / retail enablers

- [x] Lifecycle dispatch on check-in/out/relocate; orchestrator-gateway mappers for lifecycle events
- [x] `programCode` from resolved medical SKU (notes/agency) — **not** EW `medicalFlag` / Rate Code as SoT (HOT-PKG-02)
- [x] `SATELLITE_HOTEL_SANATORIUM_BOOKING_CREATED` when resolved package present (early path); check-in always opens episode
- [x] `ProcedureType` / `ProcedureRule` / `PatientContraindication`; FIFO `treatment-planner.service`; `useProcedureQuota` on procedure complete
- [x] Capacity risk: `GET /api/capacity/summary`, Home executive band 120–125 guest-equiv/week
- [x] Patient card `/patients/[id]` — body-map contraindications UI

## UI / design tokens (Wave C)

- [x] 3-tier design tokens (L1/L2/L3) + Field* sweep — SatAdmin, patient/lab, sanatorium, ops chrome, remainder ([FIELD_SYSTEM_MODAL_WAVES.md](../../docs/FIELD_SYSTEM_MODAL_WAVES.md) wave **C**; ADR [era-design-tokens-3tier.md](../../docs/adr/era-design-tokens-3tier.md))
- [x] `lint:design-tokens` — era-clinic `raw-input-no-token` = 0

### Env (prod example)

- `ERA_FISCAL_PROVIDER`, `CLINIC_API_URL`, `CLINIC_BRIDGE_SECRET`, `POS_BRIDGE_SECRET`, `HOTEL_PMS_URL`, `RETAIL_POS_URL`, `ORCHESTRATOR_EVENT_URL`, `ERA_GUEST_QR_SECRET`


### 2026-07-22 — CLI-34 print forms

Trilingual print routes (lab/USM/checkup/procedures), tenant branding, qualitative analyte options, ImagingPhrase library, PrintLanguageDialog on patient card and lab workflow.

### Planned — CLI-47 procedure TTK

Docs only (2026-08-21): [clinic-procedure-consumable-ttk.md](../../docs/adr/clinic/clinic-procedure-consumable-ttk.md). Dummy `PROC-*` on complete remains until W1.

### W3 — type-gated physio order fields (CLI-49)

2026-08-27: `ProcedureOrder.physioFields` + per-site laterality; `ProcedureType.needsSite` / `physioOrderFields` seeded from SKU; doctor form shows only those fields (`CatalogField`); extra field → 400.

### W4 — unmatched nahiye queue (CLI-49)

2026-08-27: domain matcher (`nahiye-match.ts`) golden-locked to `nahiye-s-match.cjs`; `#23` slots carry `nahiye` (card join via `patientProcedureId`); import copies WO text into `note` (never wipe) and fills `sites[]` / `physioFields`; leftover → `PhysioNahiyeQueue`; SatAdmin Unmatched tab aliases an existing S or marks not-anatomy. Does not auto-mint S. Electro 2/4-pad routing still out of scope.

### Nafta dual-run extra tickets (HOT-06)

2026-08-27: Issue ticket at `/reception/extra-tickets` enqueues hotel `ElektrawebFolioOutbox`; widget `SP_SPA_SAVE`; 3-copy print; nurse gate. Not SHIPPED.

### CLI-55 episode as care course — SCREEN

[clinic-episode-as-clinical-course.md](../../docs/adr/clinic/clinic-episode-as-clinical-course.md). Waves W1–W5 landed; keep SCREEN until field punch (not SHIPPED).

- [x] Anamnesis + contraindications on `ClinicalEpisode` (not demographics gate)
- [x] `clinicalEpisodeId` on procedures, visits; labs stamped when OPEN exists
- [x] Patient card episode select (default latest); CLOSED read-only
- [x] `ANAMNESIS_REQUIRED` on procedure assign/confirm
- [x] Walk-in close: reception + weekly cron; refuse if live procedures or open labs
- [x] Intake idempotency per episode (not lifetime patient)

### CLI-WF-PWD-01 local password

- [x] Profile → `/account/password`; first workforce PIN `0000`; `PATCH /api/auth/password`; SSO accounts 403

### MED-P1-06…11 foundations (2026-11-25) — SCREEN

- [~] CLI-65 ambulatory care plan — `AmbulatoryCarePlan` + `/api/visits/[id]/care-plan` + visit panel
- [~] CLI-66 diets — `DietTable` / `DietAssignment` migration `20261125150000_diets`; portion list API/print
- [~] CLI-67 waitlist — `WaitlistEntry`; `/api/waitlist`; appointments panel + `/admin/waitlist`
- [~] CLI-68 KPI — `noShowRate` on day-summary; `GET /api/ops/clinic-kpis`
- [~] CLI-23 — `src/integration/lis/README.md` adapter port; stays STUB
- [ ] P1-08 — CLI-55/57/58/62 UAT → SHIPPED; hotel medical dual-write freeze (ADR note only)

