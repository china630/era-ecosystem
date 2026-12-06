# UI Coverage Board (derived — not a fourth SSOT)

**As of:** 2026-08-18 (waves A–C snapshot)  
**Purpose:** one screen for «what is true about UI now» — join Product-Readiness UI, COVERAGE actors, and API-without-screen holes.

**Not this page:** sell / show / pilot / `ga` — still only [`*-Product-Readiness-Matrix.md`](./README.md).  
**Not this page:** Scaffold BE — still Implementation-Matrix. OPEN/TOPO BE return: [BE-OPEN-AND-TOPO-RETURN.md](./BE-OPEN-AND-TOPO-RETURN.md).

**Fact sources:** [COVERAGE_MATRIX.md](../COVERAGE_MATRIX.md) (capability × actors) · Product-Readiness `## UI (short)` · LOCAL_UAT §5 modal CRUD (confirm before treating as current).

```
Ask «можно показывать / продавать?»     → Product-Readiness (UI column + Sell)
Ask «есть ли экран у API / какой класс?» → this board
Ask «SHIPPED для какого актёра?»        → COVERAGE_MATRIX
```

---

## Classes

| Class | Meaning | Paints product UI rollup? |
|-------|---------|---------------------------|
| **NONE** | Human must show/edit; API exists; no screen | **Yes** |
| **PARTIAL** | List/path exists; modal CRUD / density incomplete | **Yes** |
| **SCREEN** | Path exists; no UAT-SMOKE UI (Status often `API` + actor Y) | **Yes** |
| **SHIPPED** | Declared actor + UAT without curl | Fact on COVERAGE; not auto-SHOW |
| **SHOW** | Product-Readiness UI ✅ (lab or mvp-showable) | Product already green on UI |
| **HEADLESS** | No human show/edit by design | **No** |
| **VENDOR** | Stub / blocked vendor; screen will not close it | **No** (disclose in Sell) |

**Do not call Status=`API` «no UI»** when an actor column is Y — that is **SCREEN**.

**Close ladder:** NONE → SCREEN (page in nav + COVERAGE path) → SHIPPED (UAT-SMOKE UI) → SHOW (PRM UI ✅ + Demo/TE). SHOW ≠ Pilot ≠ `ga`.

---

## Residual register (same honesty as Green BE)

| Type | In UI rollup? | Examples |
|------|---------------|----------|
| NONE (our screen) | Yes | *(cleared 2026-08-18 — OPEN/PLACE now SCREEN)* |
| SCREEN (no UAT) | Yes | Finance tax/stat, Platform workforce |
| PARTIAL CRUD | Yes | Thin-industry admin (LOCAL_UAT §5) |
| VENDOR | No | KKM, HL7, WhatsApp, live e-taxes |
| HEADLESS | No | Workers, bank-core, Data Hub ops, bind/cfg/tenant schema |

---

## 1. Product rollup

Worst **in-scope** class (NONE < PARTIAL < SCREEN < SHIPPED < SHOW). HEADLESS / VENDOR excluded.

| Product | PRM UI | Demo / TE | UI class rollup | NONE (holes) | Notes |
|---------|--------|-----------|-----------------|--------------|-------|
| Hotel | ✅ | ✅ | **SHOW** | HOT-RPT-01/02 **SCREEN** (out of Hotel SHOW rollup); HOT-REV-01 **SCREEN** (out of Hotel SHOW rollup) | HOT-06 **HEADLESS** (extension); KKM VENDOR; HOT-UE-01 SCREEN; HOT-CO-04 **SHIPPED** (unused-nights) |
| Bank | ✅ lab | ✅ | **SHOW** | — | BANK-REF-01 **HEADLESS** (file/env snapshot); rails VENDOR; ≠ full ABS |
| Bank DBO | ✅ lab | ✅ | **SHOW** | — | `/open-api` **SCREEN** (keys UI); AC-DBO-OPEN still Scaffold 🟡; ASAN VENDOR |
| Platform | 🟡 | 🟡 | **SCREEN** | — | Placement on platform; Control Home Structure + grace SCREEN; CP-SA-CONSOLE-01 platform-only after cutover redirects; AC-CP-TOPO still Scaffold 🟡 |
| Clinic | 🟡 | 🟡 | **SCREEN** | CLI-10 visit CPOE + print **SHOW** (UAT punched; FHIR/whole-visit debt); CLI-47 TTK **SCREEN**/API (UAT open → not SHOW); CLI-49 physio **SCREEN** (S admin + chips + empty-catalog + rematch; UAT open); CLI-25/32/34 intake checklist + checkup print **SCREEN** (UAT open); CLI-25/48 Baku slots **SCREEN**; CLI-50 Nafta package Select + `?episode=` **SCREEN** (NONE→SCREEN Wave A); CLI-51 program quota knots `/admin/program-templates` **SCREEN** (Wave B); CLI-52 first-day confirm **SCREEN** (Wave C; no Confirm all); CLI-53 doctor bonus extras **SCREEN** (Wave D); CLI-54 multi-episode sanatorium list **SCREEN** (Wave E); CLI-55 episode-as-course one card + legend boxes + tab-row icons + walk-in close **SCREEN** (UAT open → not SHOW); CLI-56 care team multi-doctor **SCREEN** (UAT open → not SHOW); CLI-57 package/extras assign modal **SCREEN** (UAT open → not SHOW); CLI-61 walk-in groups list+modal **SCREEN** (UAT §11a open → not SHOW); CLI-62 open attendance + SAME_DAY **SCREEN** (UAT §11b open → not SHOW); CLI-69 courses without room New course menu **SCREEN** (UAT §11c open → not SHOW); CLI-65…68 care plan/diets/waitlist/KPI **SCREEN**; CLI-23 LIS connectors/templates/labels admin **SCREEN** (Status=API); CLI-PORTAL-V2 / TELEHEALTH / INS-ITS / PRESCRIPTION / PATIENT-FORMS **SCREEN** (UAT open → not SHOW); CLI-RBAC-01 `/admin/access` **SCREEN** (UAT open → not SHOW); extra tickets `/reception/extra-tickets` **SHOW** (HOT-06 extension HEADLESS; Pay path CLI-57) | Fiscal VENDOR; live HL7 analyzers VENDOR (admin SCREEN); Demo 🟡 |
| Finance | 🟡 | ❌ | **SCREEN** | — (ERP paths exist) | tax/stat/contracts/PayApp/tenders/EQF = SCREEN; worker HEADLESS; e-qaimé VENDOR |
| F&B | 🟡 | 🟡 | **SCREEN** | — | Person card N/A (staff via HR); admin menu/tables/settings/daily-menu/buffet Done; KKM VENDOR |
| Retail | 🟡 | 🟡 | **SCREEN** | — | No customer `globalPersonId` SoR; admin replenishment + supplier-match/settings/stock-check done; fiscal VENDOR |
| CRM | 🟡 | 🟡 | **SCREEN** | — | Person card **Done** (Lead FIN); create-lead + import + selections/warranty ModalShell; WA VENDOR |
| Auto | 🟡 | 🟡 | **SCREEN** | — | VÖEN legal only; no person card; admin settings + appointments + work-orders modal flows done |
| Construction | 🟡 | 🟡 | **SCREEN** | — | VÖEN legal only; Wave 4 hub + BIM lite SKU-gate + staff-provision API; UAT open → not SHOW |
| Wholesale | 🟡 | 🟡 | **SCREEN** | — | VÖEN legal only; import-orders modal + pick-lists/settings done |
| Logistics | 🟡 | 🟡 | **SCREEN** | — | No person / VÖEN UI; trips create modal + detail/settings modals done |
| Data Hub | n/a | 🟡 | **HEADLESS** | — | API product; Swagger ≠ ops UI |

**Read:** most volume is SCREEN / PARTIAL, not missing pages. True curl-only holes are the NONE column.

---

## 2. Work queue (capability grain)

Only rows a human must show/edit, plus explicit by-design exclusions.

| ID | Product | Needs show/edit | API | Screen | Class | Next close | Do not confuse with |
|----|---------|-----------------|-----|--------|-------|------------|---------------------|
| AC-DBO-OPEN | Bank DBO | API keys + Open API | Y `/dbo/open/*` | `/open-api` | **SCREEN** | UAT-SMOKE UI + `dbo-open-negative.spec.ts`; Scaffold still 🟡 | DBO retail/corp already SHOW |
| CP-PLACE-01 | Platform | hop / freeze / slice | Y PlacementBatch | `platform…/orgs/{id}/placement` (+ legacy `app` `/super-admin/…/placement`) Start + banner + rollback + process log | **SCREEN** | code Start→DONE + OrgFullSliceV2 hotel/clinic; field UAT / blob copy / other sats open; Scaffold still 🟡 | BIND/CFG HEADLESS; not SaaS pool |
| CP-SA-CONSOLE-01 | Platform | vendor operator console | Y same admin APIs | `platform.era-365.online/*` org shell: card…placement via shared `OrgTabFrame` / list-row | **SCREEN** | App `/super-admin` redirects to platform; UI unify 2026-11-30; UAT open → not SHOW / not SHIPPED | Cutover ADR |
| CP-HOME-01 | Platform | Control Home zones + home org | Y home-organization | `/workspace` (+ structure summary; Platform apps shell; **2026-11-29** empty systems until Connect) | **SCREEN** | Lab strip; first-org empty grid; grouped switcher; UAT open → not SHOW | |
| CP-STRUCTURE-01 | Platform | topology + kill | Y `/v1/structure/*` (+ owner departments POST) | `/workspace/structure` hierarchical owner UX + Add department | **SCREEN** | Lab [`reports/platform-structure-owner-ux-signoff.md`](../../reports/platform-structure-owner-ux-signoff.md); field UAT open → not SHOW | CP→sat materialize open |
| ORCH-MDM-04 | Platform | person directory + dedup | Y resolve phone polish; `GET/POST …/persons/dedup` | `platform…/mdm/persons` and `…/persons/dedup` | **SCREEN** | UAT open; AC-CP-MDM-DEDUP 🟡; not SHOW | AC-CP-MDM token ✅ is not this queue |
| ORCH-ACCESS-01 | Platform | org access keys | Y `GET/PUT/POST …/orgs/:id/access` | `platform…/orgs/:id/access` | **SCREEN** | Check does not call out; AC-CP-ACCESS 🟡; not SHOW | Inactive banks refuse save |
| CP-DOC-01 | Platform | Document register | — | `/workspace/documents` (+ tasks, routes, archive, card) | **SCREEN** reply-to, file text, chain canvas, ALL waiting names (not SHOW/SHIPPED) | Layout drag does not change seats; reject badge is not a back-edge | ADR cp-document-register |
| CP-COMMS-01 | Platform | Comms Hub inbox (messaging) | — | `/workspace/comms-hub` | **SCREEN** server inbox + recipients + reply; IN_APP bell user-scoped (not SHOW/SHIPPED) | Not channels; no FOLIO/REVENUE | ADR cp-comms-hub-messaging |
| CP-CHANNELS-01 | Platform | Satellite integration channels | Y channels + snapshot + gates (peer-links parity money assert + retail POS edition) | `platform…/orgs/[id]/channels` Channels+Resync; kit `SatelliteAdminLinksPage` on 10 mesh sats / finance panels; retail `/pos` edition flags | **SCREEN** | Lab partial; UAT open (not wave goal); not SHOW; OPS_HANDOFF call-site TBD | ADR satellite-integration-channels |
| HOT-06 | Hotel | live bridge | Y ingest + MV3 outbox | extension **settings** HEADLESS; clinic `/reception/extra-tickets` **SHOW** (Wave 6 lab); Super-Admin org hub policy **SHOW** (Wave 6 lab) | **HEADLESS** (extension write) | Field UAT of SPA Insert before SHIPPED; do not claim SHIPPED/`ga` | HOT-05 import SuperAdmin SHIPPED |
| BANK-REF-01 | Bank | hub catalog snapshot | Y | file/env loader | **HEADLESS** | Owner: not a cashier workflow | BK-FX teller SHIPPED |
| IND-MDM-PERSON | Thin industry | person card | CRM only | CRM Done; others N/A or legal VÖEN | **N/A** / **PARTIAL** | Re-audit 2026-08-18: do not invent person SoR | Hotel / Clinic / Finance person UI SHIPPED |
| FIN-EMAS-01 | Finance | ƏMAS queue + convert-FIN + extension prefill | Y STUB | `/hr/emas-queue`, employee card convert-FIN | **SCREEN** | Live portal UAT open; Status=STUB | no auto-İmzala; S2S 503 |
| FIN-BOOK-MGMT-01 | Finance | MGMT labor delta | Y API | `/hr/mgmt-labor-delta` | **SCREEN** | Rebuild UI; not SHIPPED / not ga | OWNER/ADMIN/DIRECTOR |
| FIN-GL-02 | Finance | manual journal voucher | Y | `/accounting/adjustments` | **SCREEN** | Lab RT: preview, PDF, reverse, copy, basis links | wave 3 UX |
| FIN-BOOK-01 | Finance | accounting books + comparison | Y | `/accounting/books`, `/reporting/compare-books` | **SCREEN** | UAT-SMOKE § Accounting books + compare | slot upsell; arbitrary-pair mirror remains |
| FIN-AR-CRADJ-01 | Finance | invoice credit adjustment | Y | `ViewInvoiceModal` | **SCREEN** | UAT-SMOKE § Invoice credit adjustment | not PDF credit note |
| FIN-FA-DON-01 | Finance | FA in-kind donation | Y | `/fixed-assets` lifecycle | **SCREEN** | UAT-SMOKE § FA donation | GL template hint only |
| FIN-TCC-01 | Finance | trade credit lock + buyer cabinet | Y | `/crm/trade-credit`, counterparty facility (А–Г staff), `/buyer`, Orch `/buyer/login` | **SCREEN** | UAT-SMOKE § FIN-TCC; COVERAGE API until Lab RT | Phase 1 policy eng; А–Г finance-only; no Pilot |
| FIN-TCC-02 | Finance | trade credit mobile / PWA buyer | Y | `/buyer` responsive + grant QR + `/buyer/grants/:id`, notify opt-in | **SCREEN** | COVERAGE API; same SKU `trade_credit_control` | Phase 2a eng; no Pilot |
| FIN-TCC-03 | Finance | trade credit enrichment deep check | Y | facility **Deep check** panel (finance-only) | **SCREEN** | meter `TRADE_CREDIT_ENRICH`; no buyer/wholesale leak | Phase 2b eng; no Pilot |
| FIN-TCC-04 | Finance | trade credit pay-in-cabinet + factor lead | Y | `/buyer` open invoices Pay + Get paid today | **SCREEN** | SKU `trade_credit_factor_lead` referral; no GL | Phase 2c eng; no Pilot |
| FIN-TCC-05 | Finance | trade credit WC suggested limit | Y | facility suggested/proposed + kind; `/crm/trade-credit` decisions + org knobs | **SCREEN** | COVERAGE **API**; UAT-SMOKE § FIN-TCC Phase 3; no buyer leak | Phase 3 eng; no Pilot |
| FIN-EXT-01 | Finance | invoice extra fields | Y API | `/settings/extra-fields`, invoice create/view modal | **SCREEN** | COVERAGE API; not GL | W1; no Pilot |
| FIN-VIEW-01 | Finance | invoice saved views | Y API | `/sales/invoices` EraListWorkspace + EraSavedViewsBar | **SCREEN** | COVERAGE API; whitelist only | W2; no Pilot |
| FIN-PRINT-01 | Finance | commercial invoice print snapshot | Y API | `/print/invoice/:id`, ViewInvoiceModal Print, `/settings/print-placeholders` | **SCREEN** | COVERAGE API; vendor HTML; not fiscal | W3; no Pilot |
| FIN-RBAC-01 | Finance | CP JWT grant doors (no local matrix) | Y `PermissionsGuard` + `can()` | Finance ERP via `can()`; matrix = Orch `/settings/access` | **SCREEN** | AC-FIN-RBAC 🟡 out of BE rollup; UAT open → not SHOW | Wave 5 Variant A consumer |
| FIN-STAT-01 | Finance | Goskomstat | Y | `/reporting/statforms` | **SCREEN** | UAT-SMOKE UI | duplicate SHIPPED row in later COVERAGE block = engine+path, still Demo ❌ |
| FIN-CTR-01 | Finance | contract limits | Y | `/contracts` | **SCREEN** | UAT-SMOKE UI | |
| FIN-CON-01 | Finance | Contract SOV editor + amendments + estimate SOV seed | Y | `/contracts/[id]` ModalShell | **SCREEN** | AC-FIN-CON 🟡; UAT open → not SHOW; HEADLESS seed from CN-EST | playbook deepen; not SHIPPED |
| FIN-PAYAPP-01 | Finance | PayApplication lifecycle | Y | `/pay-applications`, `/pay-applications/[id]` | **SCREEN** | AC-FIN-PAYAPP 🟡; SKU `contract_payapp_ks`; UAT open → not SHOW | |
| FIN-KS-01 | Finance | KS-2 / KS-3 frozen print | Y print-html | `/print/ks2|ks3/[id]` + detail imprint | **SCREEN** | AC-FIN-KS 🟡; not fiscal; UAT open → not SHOW | |
| FIN-TENDER-01 | Finance | Tender open/award/cancel | Y | `/procurement/protocols` ENTITY_REF bids | **SCREEN** | AC-FIN-TENDER 🟡; SKU `procurement_tenders_pro`; UAT open → not SHOW | |
| FIN-PRC-01 / FIN-AP-01 | Finance | procurement / AP aging | Y | `/procurement/protocols`, `/reporting/ap-aging` | **SCREEN** | UAT-SMOKE UI | |
| FIN-EQAIME-02 / IN-01 | Finance | EQF + incoming | Y | registry / inbox | **SCREEN** | UAT-SMOKE UI | submit S2S = VENDOR/STUB |
| FIN-TAX-SCHEME-01 | Finance | simplified-tax watcher | Y | `/reporting/tax-export`, `/admin/data/tax-schemes`, org settings regime | **SCREEN** | COVERAGE **API**; no UAT | Package apply has no screen. Guest-card tag has no new hotel screen. Does not post; not SHOW / not SHIPPED |
| FIN-EQAIME-DAY-01 | Finance | e-qaimə day-close rule | Y | org settings checkbox, `/sales/invoices` list and invoice card, hotel `/night-audit` gap list and check-day stop | **SCREEN** | COVERAGE **API**; no UAT | Does not enable S2S; not SHOW / not SHIPPED |
| FIN-FACT-QUEUE-01 | Finance | fact queue before month close | Y | `/reporting/fact-queue`, close count, period-lock date | **SCREEN** | COVERAGE **API**; no UAT | Manual journal does not clear it; not SHOW / not SHIPPED |
| FIN-PROVISIONAL-VAT-01 | Finance | provisional VAT and filed amendment | Y | `/purchases`, purchase form document number, `/sales/invoices` create, `/reporting/tax-export`, period-lock date | **SCREEN** | COVERAGE **API**; no UAT | Create lists the scheme percent. An exempt line sent to the API is refused. No cash refund; not SHOW / not SHIPPED |
| FIN-MIG-01 | Finance | migration machine Upload + Assemble | Y | `/settings/migration` | **SHOW** | COVERAGE **SHIPPED**; AC-FIN-MIG ✅; UAT-SMOKE + signoff | PARTIAL advances / Evidence VAT; Pilot/`ga` unchanged |
| FIN-HR-PAY / FA / IA | Finance | payroll / FA / IA | Y | `/payroll`, `/fixed-assets`, `/intangible-assets` | **SCREEN** | UAT-SMOKE UI | |
| FIN-HR-MIN-01 | Finance | CP minutes → payroll premiums | Y | `/payroll` slip lines (existing) | **SCREEN** | UAT open; Status=API | Wave 11; not SHOW / not SHIPPED |
| CP-WF-SELF-01 | Platform | Employee phone cabinet | Y | `/workspace/me` + `/workspace/workforce/requests` | **SCREEN** | UAT open; Status=API | Wave 12; not SHOW / not SHIPPED |
| CP-WF-FIT-01 | Platform | Employment fitness files | Y | employments card + floor `FITNESS_ISSUE` | **SCREEN** | UAT open; Status=API | Wave 13; not SHOW / not SHIPPED |
| CP-WF-JOB-01 | Platform | Job architecture (grades/jobs, org chart, reporting, route kinds) | Y | `/workspace/workforce/job-architecture`, `/org-chart`, positions, employments (hire+card), hr-settings, org-structure | **SCREEN** | UAT open; COVERAGE **API**; AC-CP-WF-JOB 🟡; nav package `org` | no tree-depth rank; grade bands not edited; not SHOW / not SHIPPED |
| CP-WF-VAC/ORD/STAT/TS | Platform | vacation / orders / ştat / timesheets | Y | `/workspace/workforce/*` | **SCREEN** | UAT-SMOKE-PLATFORM | kit list chrome; timesheet = payroll fact vs roster plan; month grid CP master; Finance sidebar hides timesheet when CP master, direct `/hr/timesheet` is banner only; not SHOW |
| CP-WF-ATT-01 | Platform | FaceID / attendance → DRAFT | Y | `/workspace/workforce/attendance` | **SCREEN** | UAT field tablet open; Status=API | device token + rebuild; not SHOW |
| CP-WF-FLOOR-01 | Platform | Live floor + suspicious queue | Y | `/workspace/workforce/floor` | **SCREEN** | UAT open; Status=API | geofence accept; not SHOW / not SHIPPED |
| CP-WF-MIN-01 | Platform | Minute buckets on timesheet | Y | `/workspace/workforce/timesheets` read-only line | **SCREEN** | UAT open; Status=API | hours=normal only; not SHOW |
| CP-WF-EMP-01 / CP-WF-SEC-01 | Platform | employments hire/card + Login & access + security matrix/bindings | Y | `/workspace/workforce/employments`, `/security`, `/security/bindings`, `/security/audit` | **SCREEN** | UAT-SMOKE-PLATFORM | zoned hire/card `max-w-5xl` + MDM FIN search; grant-access; post-hire order bridge; per-person satellite checkboxes; uncheck/disconnect revokes linked + orphan grants for that key; matrix = position defaults; not SHOW |
| CP-ORG-PROFILE-01 | Platform | Org legal/branding profile (multi-contact, logo) | Y | `/workspace/organization` | **SCREEN** | UAT open; COVERAGE **API** | Sync `orgProfile`; Finance RO + bankLine; hotel/clinic locks; F&B/Retail `printChrome` + Outlet contacts; backfill ops; not SHOW / not SHIPPED |
| CP-GUEST-APP-01 | Platform | Guest app brand section | Y | `/workspace/organization` Guest app | **SCREEN** | UAT open; COVERAGE **API** | Not letterhead. Phone product shell is Hotel HOT-GUEST-APP. Not SHOW / not SHIPPED |
| HOT-GUEST-APP-01 | Hotel | Desk link phone + trip pack | Y | Reservation Guests → Link phone + phone Today/Trip | **SCREEN** | UAT open; COVERAGE **API** | Nest guest-app + product shell; not SHOW / not SHIPPED |
| HOT-GUEST-APP-02 | Hotel | Questionnaire + live MRZ frame | Y | Reservation Guests → MRZ live + phone Today (before) | **SCREEN** | UAT open; COVERAGE **API** | Red until check digits; not SHOW / not SHIPPED |
| HOT-GUEST-APP-03 | Hotel | Guest booking requests | Y | `/fo/guest-requests` | **SCREEN** | UAT open; COVERAGE **API** | Not live sale; not SHOW |
| HOT-GUEST-APP-04 | Hotel | Guest stay orders, laundry, tour seat | Y | Reservation Guests stay-orders + phone Trip laundry/tours | **SCREEN** | UAT open; COVERAGE **API** | Guest token, own reservation; not SHOW |
| HOT-GUEST-APP-05 | Hotel | Care timetable proxy | Y | phone Care tab | **SCREEN** | UAT open; COVERAGE **API** | Empty when clinic down; not SHOW |
| HOT-GUEST-APP-06 | Hotel | Care results / episodes | Y | phone Care tab | **SCREEN** | UAT open; COVERAGE **API** | Published only; not SHOW |
| HOT-GUEST-APP-07 | Hotel | Family grant | Y | Guests tab confirm + phone Care family link | **SCREEN** | UAT open; COVERAGE **API** | Desk confirm; not SHOW |
| HOT-GUEST-APP-08 | Hotel | Phone OTP / confirmation | Y | phone Today auth | **SCREEN** | UAT open; COVERAGE **API** | SMS/WA STUB; not SHOW |
| HOT-GUEST-APP-09 | Hotel | Guest bell inbox + Ops send | Y | Guests tab send-to-phone + phone bell | **SCREEN** | UAT open; COVERAGE **API** | Mute marketing only; not SHOW / not SHIPPED |
| HOT-GUEST-APP-10 | Hotel | Guest board / meals | Y | phone Trip tab | **SCREEN** | UAT open; COVERAGE **API** | Entitlements read; not SHOW |
| CP-GUEST-APP-02 | Platform | Guest app catalog / offers | Y | `/workspace/organization` Guest app | **SCREEN** | UAT open; COVERAGE **API** | Owner content; not SHOW |
| CP-GUEST-APP-03 | Platform | OrgOwner live phone preview | Y | `/workspace/organization` Guest app phone chrome | **SCREEN** | UAT open; COVERAGE **SCREEN** | Form-bound; no hotel Nest; not SHOW / not SHIPPED |
| CP-PAY-METHODS-01 | Platform | Org payment methods (KKM-adjacent catalog) | Y | `platform…/orgs/[id]/payments` ModalShell CRUD; hotel/clinic/F&B desks via Sync | **SCREEN** | UAT open; COVERAGE **API**; AC-CP-PAY-METHODS 🟡 | Finance PUT tenders 410; not SHOW / not SHIPPED |
| CP-WF-MIG-01 | Platform | Evrostar workforce migration wizard | Y | `/workspace/workforce/migration` | **SCREEN** | UAT open; COVERAGE **API** | nine steps + skip; not SHOW / not SHIPPED |
| CP-SA-ORGS/REF/LAND | Platform | org catalog / referrals / landing | Y | `/super-admin/*` + `platform…/{orgs,referrals,landing}` | **SCREEN** | UAT-SMOKE | |
| CP-SITE-01 | Platform | Public site v4.1 home/product/industry/calc + taxonomy + SuperAdmin Site catalog | Y public catalog+edges+industryPresets+industryGroups+page-meta; admin Edges/Presets/contentStatus | `/{locale}` home, `/satellites/[slug]`, `/industries` (+groups), `/calculator`, brand/SEO/llms; platform `/site-catalog` | **SCREEN** | UAT open; COVERAGE **API**; v4.1 + second-pass (`UAT-SITE-V4`); migrate+approve+ship pending | Taxonomy 7×20×37; draft gated; `/calc`→calculator; not SHOW / not SHIPPED |
| CP-SITE-02 | Platform | Demo request form → CRM Lead | Y demo-request → form_generic | `/{locale}/demo`, `/contact` (2-col) | **SCREEN** | UAT open; COVERAGE **API**; on staging (PR #484) | Needs form seed on CRM (`ensure-site-demo-form`); E2E CRM not verified; not SHOW |
| CP-BILL-OWNER-01 | Platform | invoices / orders + workspace module toggles | Y | `/settings/subscription\|invoices\|orders`; `/workspace` modules modal | **SCREEN** | UAT-SMOKE-PLATFORM § E-C.7 open; Status=API | TIER_3; auto-Sync; `synced:false` on modal/workforce/connect; F&B CP-first (array required); not SHOW / not SHIPPED |
| HOT-FO-03 | Hotel | shared twin assign | Y | card Assignment + `/fo/room-plan` + rack badge | **SCREEN** | UAT §30 not signed; Status=API on COVERAGE | In-house suggestions use today (Asia/Baku) through checkout. FO SHOW rollup unchanged |
| HOT-FO-04 | Hotel | stay amendment / in-house door move | Y | card, chessboard, `/fo/room-plan` | **SCREEN** | UAT §35 not signed; Status=API on COVERAGE | Clash is today through checkout. **Room no.** = Given\|\|Room type only (`WRONG_TYPE`). Card save, Elektra, and an OTA modify move the slice plan from the first open night. AC-HOT-AMEND stays 🟡. FO SHOW rollup unchanged |
| HOT-BOOK-04 | Hotel | reservation card IA | Y | header snapshot + Stay Details regroup | **SCREEN** | UAT open; Status=API | ADR hotel-reservation-card-and-party-ops |
| HOT-BOOK-06…09 | Hotel | card right-pane density | Y | Guests/Pricing/Folio/Notes tabs | **SCREEN** | UAT §45–§48 open | no Opera windows |
| HOT-FO-05 | Hotel | Depart guest | Y | Guests ⋮ + DepartGuestModal | **SCREEN** | UAT §43 open | stay IN_HOUSE; a closed folio on a departed guest is not recreated; stay save keeps the departure |
| HOT-FO-06/07 | Hotel | Move guest / Swap rooms | Y | move dialog on Guests; swap in the card ⋮ menu | **SCREEN** | UAT §44 open for move | Move stays inside one booking. Swap is any two in-house doors (no shared group, no empty room). Class difference asks who pays on the swap dialog. Copy az/ru/en. AC-HOT-AMEND stays 🟡 |
| HOT-FO-08 | Hotel | reissue key task | Y tasks create | FO task after Depart/Move/Swap | **STUB** | no encoder hardware | — |
| HOT-HK-02 | Hotel | Roster / rotation / maids | Y | `/hk/roster` `/hk/rotation` `/hk/maids` | **SCREEN** | UAT §34 open; Status=API | Filter bar; kit table shell; Propose PRIMARY; Accrue/Swap/unlink secondary. Out of Hotel SHOW rollup |
| HOT-DUTY-01 | Hotel | Department schedules (FO / security / engineering) | Y | Schedules (before Settings): `/schedules` + `/hk/roster` + reception/security/engineering | **SCREEN** | UAT §34b open; Status=API | chip UX; best-href opens Schedules for `/hk/roster`; not SHOW |
| HOT-MRZ-01 | Hotel | Passport MRZ scan | Y `POST /api/guests/mrz-match` | guest card + stay guest row | **SCREEN** | UAT open; Status=API; super-admin only | AC-HOT-MRZ 🟡. Photo/PDF + skew −45…+45; Docker worker copy + file-type/onError (2026-11-10). `mrzNameField` + translit/typo confirm-only. Not SHOW. Sell unchanged |
| HOT-GST-01 | Hotel | Guest card soft + phone polish | Y guests POST/PATCH + contacts | guest card Identity draft + contact modal | **SCREEN** | UAT open; Status=API | Phone E.164 polish (toast needs_region/conflict/invalid). AC-HOT-GST-PHONE 🟡. Not SHOW / not SHIPPED |
| FNB-CEDVEL-01 | F&B | Weekly staff cədvəl | Y | `/admin/cedvel` (last before Settings) | **SCREEN** | UAT FNB-CEDVEL-01 open; Status=API | WEEK_PERSON; settings collapsed; PIN StaffRoster separate; not SHOW |
| FNB-HALL-01 | F&B | Nafta hall till | Y pay LIMIT/IKRAM, journal, slips, X | `/floor` `/reports/journal` `/reports/x` `/admin/limits` | **SCREEN** | UAT FB-HALL-01 open; Status=API | Not SHOW. Gate/sell unchanged |
| FNB-STAGE1-01 | F&B (+ Hotel pending) | Stage1 pay/fiscal/hub/day-close | Y payments/close/fiscal-route/FnbSetting/modifiers/portions/split/PWA/Garson/CRM; hotel pending `tenders[]`+closed-actions | `/floor` · `/orders` · `/garson` · `/sales` · `/admin/settings` · `/admin/fiscal-status` · `/admin/menu` · `/reports/day-close` · `/reports/x` · `/print/adisyon/[id]` · hotel `/front-cash/pending` | **SCREEN** | UAT-FNB-STAGE1 open; Status=API | Not SHOW. Gate/sell unchanged |
| HOT-HK-03 | Hotel | Floor sheet + hotel cleanliness board | Y | `/hk` `/hk/rooms` `/hk/mobile` `/hk/laundry` `/fo/laundry` | **SCREEN** | UAT §34 open; Status=API | Soft sort + room#; laundry shell modal; mobile CARD_CONTAINER; money coerce; void IN_PLANT. Out of Hotel SHOW rollup |
| HOT-HK-04 | Hotel | Skip/Sleep + forecast | Y | `/hk/discrepancy` `/hk/forecast` | **SCREEN** | UAT §34 open; Status=API | Create modal + date filter; kit table shell; forecast 1/7/14/30. Out of Hotel SHOW rollup |
| HOT-HK-05 | Hotel | Linen/deep policy + stay override | Y | `/settings/policies#hk` linen/deep, `#laundry` intake rules, card Additional (edit) | **SCREEN** | UAT §34 open; Status=API | Hotel N + stay override on edit. Out of Hotel SHOW rollup |
| HOT-HK-06 | Hotel | HK consumption day document | Y | `/hk/consumption` | **SCREEN** | UAT §34.12 open; Status=API | Open/closed filter + add modal; kit table shell; not folio (vs minibar). Out of Hotel SHOW rollup |
| HOT-UE-01 | Hotel | unit economics | Y | `/executive/unit-economics` | **SCREEN** | deepen + UAT | Hotel SHOW rollup unchanged (core FO SHOW) |
| HOT-NA-01/02 | Hotel | Night audit EOD + polish checklist | Y preview `refs` + run | `/night-audit` stop-step Open reservation | **SHOW** | UAT §6 / §27.8; COVERAGE SHIPPED | Folio/price/due/arrival blockers list stay id + card; does not move Gate/Pilot/edition |
| HOT-RPT-01/02 | Hotel | management PDF catalog + nightly ZIP | Y Nest `sendBytes` for `/pdf` `/xlsx` pack ZIP | `/reports/*` hubs + cubes + `/night-audit/reports` ZIP | **SCREEN** | W1–W3 catalog + ZIP; email cron HEADLESS; out of Hotel SHOW rollup; **2026-12-04** Nest binary fix | HOT-NA-03 ops grids already SHIPPED |
| HOT-AGP-01/02/03 | Hotel | agency portal + FO inbox | Y | `/agency/*` + `/fo/agency-inbox` | **SCREEN** | P0–P1; AC-HOT-AGP 🟡; out of Hotel SHOW rollup | ADR hotel-agency-portal |
| HOT-AGP-04 | Hotel | portal own CL statement | Y session ledger | `/agency/ledger` | **SHOW** | HOT-AGP-04 SHIPPED; UAT §27.12 | ADR §7 read-only |
| CLI-50 | Clinic | Nafta package Select + deep-link chart | Y lifecycle + templates | `/sanatorium` Select + `?episode=` | **SCREEN** | UAT CLI-50 open; AC-CLI-SAN-PKG 🟡 | Wave A dual-run |
| CLI-51 | Clinic | PDF quota knots + versioned entitlement editor; DAILY_RATE per-block modes (ceil fractional / weekly / PER_STAY) | Y `quotaFor` (FIXED) / `resolveBlockQuotaTotal` (DAILY_RATE) / version bump + snapshot; preview/apply open-course recalc; publish FIXED→DAILY same `PKG-*` | `/admin/program-templates` wizard FIXED\|DAILY_RATE; knot grid FIXED; cutover rates on FIXED; blockQuotaMode + rates + Sunday + recalc | **SCREEN** | UAT CLI-51 open; AC-CLI-SAN-QUOTA 🟡 | Wave B; open stays pinned until adopt-current recalc |
| CLI-52 | Clinic | Doctor first-day confirm 2–3; no Confirm all; AFTER_CHECKUP; 4th same-day paid | Y exam-prefix + daily-cap + POST guard | `/sanatorium` + card + `/admin/settings` | **SCREEN** | UAT CLI-52 open; AC-CLI-SAN-DAY1 🟡 | Wave C; FIFO unchanged |
| CLI-42 | Clinic | Diagnosis report (+ by-doctor pivot) | Y `GET /api/reports/diagnoses` (+ `byDoctor=1`; DOCTOR self-scoped) | `/reports/diagnoses` + `/reports/diagnoses-by-doctor` | **SCREEN** deepen on pivot; base report SHIPPED in COVERAGE | UAT by-doctor open | Keep old screen; not SHOW lift |
| CLI-53 | Clinic | Doctor bonus extras-only + origin buckets | Y `bonusEligible` + % settings; fulfillment + doctor-fulfillment lab/diag side totals + care-doctor fallback; `GET/PUT /api/reports/bonus` (paid extras only; `turnoverByCategory`, `coefficient`, `completedTurnover`, Yekun-aligned reconcile) | `/reports/procedures` (+ lab/diag); `/reports/procedures-by-doctor` (+ lab/diag); `/reports/bonus` Tamamlanan card + category AZN footers + empty `0` + wide settings | **SCREEN** | UAT CLI-53 open; AC-CLI-BONUS 🟡 | Wave D; report chrome deepen — not SHOW |
| CLI-56 | Clinic | Guests / walk-in by country | Y `GET /api/reports/patients-by-country` (hotel stay nights; ISO→Baku YMD; default month→today) | `/reports/patients-by-country` + `/reports/walk-in-by-country` (from–to defaults) | **SCREEN** | UAT hotel window open | Matches COVERAGE CLI-56; care-team UI is CLI-55 |
| CLI-63 | Clinic | Paid-fact revenue by resolved code | Y `GET /api/reports/revenue` (+ BE `name`/`label`); `GET /api/reports/paid-punches` (care-doctor doctor fallback) | `/reports/revenue` (labels + footer total); `/reports/paid-punches` | **SCREEN** | UAT open; AC-CLI-REV 🟡 | No admin-only catalog fetch on the report page |
| CLI-64 | Clinic | Patient/episode assignment ledger | Y `GET /api/reports/patient-assignments?episodeId=` | `/reports/patient-assignments` + print (`screen:reports.procedures`) | **SCREEN** | UAT open; AC-CLI-ASSIGN-LEDGER 🟡 | status/inPackage columns; R0 chrome; not SHOW |
| CLI-PORTAL-V2 | Clinic | Patient portal token session | Y `GET /api/portal/session` | `/portal` (public) | **SCREEN** | UAT open; not SHOW | OTP/docs/pay deferred; ADR clinic-portal-v2 |
| CLI-TELEHEALTH-01 | Clinic | Video appointment join (Jitsi) | Y `POST /api/appointments/:id/telehealth` | `/doctor` enable/join; `/telehealth` public join | **SCREEN** | UAT open; not SHOW | ADR clinic-telehealth-jitsi |
| CLI-INS-ITS-01 | Clinic | ITS/DMS register + policies | Y policies/referrals + `GET /api/reports/insurance` | `/reports/insurance` (OUTPATIENT nav only) | **SCREEN** | UAT open; not SHOW | API mode OUT; hidden under sanatorium preset |
| CLI-PRESCRIPTION-CAT | Clinic | Prescription catalog + print | Y visit Rx + `GET /api/prescriptions/:id` | visit modal + `/print/prescription/[id]` | **SCREEN** | UAT open; not SHOW | Retail queue unchanged |
| CLI-PATIENT-FORMS | Clinic | Pre-visit form templates | Y templates + consent-check | `/admin/patient-form-templates` | **SCREEN** | UAT open; not SHOW | ASAN İmza OUT |
| CLI-65 | Clinic | Ambulatory care plan lite | Y `…/care-plan` | `VisitCarePlanPanel` on `/visits/[id]` | **SCREEN** | UAT open; not SHOW | Not sanatorium ProgramTemplate |
| CLI-66 | Clinic | Diet tables + portion list | Y diet-tables / assignments / portions | `/admin/diet-tables`; `/print/diet-portions` | **SCREEN** | UAT open; not SHOW | Kitchen/F&B export minimal |
| CLI-67 | Clinic | Appointment waitlist | Y `GET/POST /api/waitlist` | `/appointments` panel + `/admin/waitlist` | **SCREEN** | UAT open; not SHOW | Auto-offer deferred |
| CLI-23 | Clinic | LIS connector admin + label templates + profile catalog | Y raw-results + LabRawResult versions + board + unique testCount + device fallback + decimals + send-mode server SoR | **`/lis/*`** + agent **`0.4.5`** shell-frame / 3 settings (path/dirty) / tabs / Esc / login quit / About·Audit·Port / board value polish | **SCREEN** | UAT open (`UAT-APP-V0.4.5.md`); Status=API; not SHOW | Live Mindray OBX proof open; deploy clinic+exe together; does not lift SHOW |
| CLI-68 | Clinic | Clinic KPI / no-show | Y `GET /api/ops/clinic-kpis` (6 cells) | **Owner KPI** signal row on `/` (merged with CLI-17 tinted cash/completed/pending + status×paket; pending-pay/overdue/labs/capacity links; visits on İndi) + appointment no-show | **SCREEN** | UAT open; not SHOW | LTV/XLSX still deferred |
| CLI-54 | Clinic | One reservation → two episodes (per pax) | Y openEpisode + patient-scoped charge; exact-name legacy reuse; depart/move by stay id | `/sanatorium` one row per episode; 1-click select / 2-click open Guest; nationality is the 2-letter code; first care doctor; hotel checkout next to arrival | **SCREEN** | UAT CLI-54 open; AC-CLI-SAN-PAX 🟡 | Wave E; shared surname does not merge |
| CLI-55 | Clinic | Episode as care course (one course, children, walk-in close) | Y | Y | **SCREEN** | Card is one course: Personal + Course boxes; add above doctor boxes; tab-row icons; plan row is name, time, code, regime, icons; other courses on `/patients`; Close + cron; UAT open → not SHOW | not CLI-54 list rows alone |
| CLI-55-TEAM | Clinic | Episode care team (multi-doctor) | Y | Card identity+package+`+ Doctor` | **SCREEN** | UAT open → not SHOW | Part of CLI-55 (not COVERAGE CLI-56 country) |
| CLI-57 | Clinic | Package balance assign + extras seated before pay | Y package-assign / extras-prescribe / diagnostics-extras / Pay keeps cabin / OPEN unpaid day-bucket + Pay keeps pin / Saxla same-block unfinished redispatch / pin day-invariant abort + cabin jump then afternoon → next-day morning+afternoon / seatMiss / in-memory draft retain on network fail (no sessionStorage qty) / later Save remembered or current hour / package_assign audit startOn + full `misses[]` / unpaid cancel / storno / day-end cron `UNPAID_MISSED` (today seated + overdue + unseated before today) + abandoned mid-seat `PROPOSED` hard-delete; leftover `*_POOL` off the list is not `burnPoolCode` on Save or replace; over-quota lab/visit → paid `LabOrder`/`Visit`; Extra tickets MIXED_PATIENT across kinds; lab/visit search by code/title; repair unpaid SCHEDULED→PENDING_PAY; regime empty-physio fingerprint; `remainingUnifiedStayQty` (package+extras share stay; **2026-12-04** card + soft `maxEditableStayGoalQty`; **2026-12-02** no fake-40 / no qty sessionStorage + soft checkout stay>0 only; hard `maxStayGoalQty` helper; Saxla restYmds + no checkout plant); **2026-12-04** ask/`keepDespiteMiss` includes `same_day`/`day_full`; **2026-11-27** PROPOSED until seat + abandoned purge; **2026-11-27** after Saxla no preserveGoals + EPISODE_SCOPE/`EPISODE_SCOPE` care-team 404 code | Y Plan + **Diagnostics** tabs; stay grid by package `procedureOrder` + dashed block separators (extras after); stay marks package/unpaid/paid + done ring; gray=seated total / blue Paketdən=fact (not draft goal); paid amber badge beside one ±; Cancel clears draft; heat `%` + flush stay+load; `MODAL_FULL`; shared staySeatMax headcount + confirm first paid +; **2026-12-02** locked card `+` while stay free (not `pkgLocked`); − peels unpaid or rem/draft above kept; fill-all; OPEN miss no noon-ask; **2026-12-04** checkout-morning ask on `same_day`/`day_full` (red toast suppressed while ask open); guest print; package modal № 1…N (no order-hint banner); omit «N gün»; locale catalog names; weekday row under dates; **2026-12-04** `maxEditableStayGoalQty` card +; hard `maxStayGoalQty` helper; close/cancel asks to save (blue saves and closes, gray discards and clears draft, question X returns); daily cap from the package cell (empty = 1), paid extras do not spend it; guest procedure print sorts by calendar date; `/reception/extra-tickets` room or name required; only `OPEN` episodes (checked-out hidden); due = seated/day-pin `PENDING_PAY` today-forward (never raw `PROPOSED`) plus today's paid rows in amber (no earliest-200; other scopes use kit `DatePicker`), `DD.MM.YYYY HH:mm` + kind badge + kind-aware cancel; `/nurse` red unpaid when seated or OPEN+STAFF; SKU on a menu block burns that block (plus on an assigned row too), otherwise a paid extra; massage line can name one masseur; lab checkbox shows the block; Diagnostics tab assign only (**no Pay**); unpaid status+delete; pay on Extra tickets; clear lane-gate + care-team scope toasts; **2026-11-30** after Saxla `refreshBoard` (package + paid/pending extras) before parent onSaved — no close-reopen for paid rows | **SCREEN** | UAT open → not SHOW; check-in stays closed until pay; unpaid priced labs off `/lab-orders` until settled | ADR clinic-extra-procedure-route + clinic-episode-procedure-assign-modal + clinic-paid-diagnostics-from-episode |
| CLI-58 | Clinic | Day series + Saxla week rhythm | Y `ProcedureDaySeries` + `seatDaySeriesOrders` joint plan (**2026-12-02** stamps restYmds; checkout day non-working for plant); same-SKU kept/`continue` + `illegalHardSeriesBathYmds`; rhythm beats qty/stay end (any N+R); plan-card 409 `SERIES_RHYTHM`; `nextLegalSeriesDay` fact-replan; stay `endsOn`; per-series mode/cap/afternoonRetry/fillsRest; pin day-invariant abort + pin-clamped cabin jump; bath-calendar + schedule-recalc + slot-decision honor series | Y `/admin/procedure-rules` Day series (clinic defaults + multi/chips modal); Settings Baths chip → link only; package modal has no mini calendar | **SCREEN** | UAT open → not SHOW; AC-CLI-ASSIGN 🟡; migrate `20261118120000_day_series_policy` | ADR clinic-bath-week-rhythm |
| CLI-61 | Clinic | Walk-in groups → one hotel cashier basket | Y party/guest/line+physio/send (+`revenueCode`) + settlement notify; Nest `fail()` rethrows HttpException (no toast mask) | Y shared `WalkInPartyWorkspace`: list page + `/sanatorium` New course→Group create/detail ModalShell; physio chips; line grid + Eye; no journal in ops modal | **SCREEN** | UAT §11a open → not SHOW; AC-CLI-WALKIN-PARTY 🟡 | ADR clinic-walk-in-party; not hotel group booking; needs kit+clinic image |
| CLI-62 | Clinic | Open attendance + SAME_DAY check-in + foresight | Y day-bucket pin (Saxla + `prescribeExtras` OPEN; Pay keeps pin; **2026-12-03** pin writes plan STAFF from roster / miss `staff_missing`; Approve creates orphan OPEN STAFF; different codes share a day, same code once); OPEN unseated day-anchor excluded from FIXED restGap / overlap / compatibility; nurse seat; entitlement/NO_SHOW branches; foresight on calendar; OPEN-first day sort | Y type checkbox; plan/print label (OPEN first); `/nurse` (+ tablet) mine sees OPEN before check-in incl. unpaid+STAFF; matrix morning/afternoon queue bands (full counts on the first cabin); settings SAME_DAY+until | **SCREEN** | UAT §11b open → not SHOW; AC-CLI-OPEN-ATTEND 🟡 | ADR clinic-open-attendance; 0 new registration doors |
| CLI-69 | Clinic | Courses without room (ambulatory N-day + staff Standart) | Y `courseKind`/`plannedEndsOn`/`benefitEmploymentId`; `POST episodes`+`courseDays`; `GET workforce-picker`; `POST staff-course`; `PATCH course-window` | Y `/sanatorium` **New course** → Ambulatory · Group ModalShell · Staff (Workforce CatalogField); card Course end DatePicker | **SCREEN** | UAT §11c open → not SHOW; AC-CLI-COURSE-NOROOM 🟡 | ADR clinic-course-without-room; Group no longer router.push; not revenue CLI-63; no `PatientOrigin.STAFF` |
| CLI-59 | Clinic | Working hours + day calendar + peak journal | Y clinic-days + peak-rules (`screen:admin.working_hours`) + schedule-recalc/reseat (platform SA); procedure-day window on place/scan | `/admin/working-hours` Schedule / Day calendar / Peaks (Settings day chip links here; load-error banners on all three chips; SA-only bulk tools); matrix outside peak hours darkened like lunch | **SCREEN** | UAT open → not SHOW; CLI-59 SCREEN on COVERAGE | Calendar/peaks do not reseat; Saturday = short day; no clinic-wide 22 |
| CLI-RBAC-01 | Clinic | Role×screen/API matrix + custom roles | Y ops+admin permission catalog v4 (`screen:sanatorium`→`episodes.read`); system seed; clone; read keys split from write; role deny `FORBIDDEN`; Nest HttpException body preserved | `/admin/access` entity grid; missing grant → `/access-denied` | **SCREEN** | AC-CLI-RBAC 🟡; UAT open → not SHOW | Phase A + entity grid; CLI-RBAC-01 COVERAGE SHIPPED deepen |
| HOT-RBAC-01 | Hotel | Role×entity matrix + custom roles | Y catalog v8 entity keys; system seed; clone | `/settings/access` | **SCREEN** | AC-HOT-RBAC 🟡; UAT open → not SHOW | Variant A Wave 8 |
| FNB-RBAC-01 | F&B | Role×permission matrix + custom roles | Y catalog v7; audit, links, and limits are their own screens; master data key dropped | `/admin/access` entity grid | **SCREEN** | AC-FNB-RBAC 🟡; UAT open → not SHOW | Variant A |
| FNB-09 | F&B | Edition/presets + outlet caps + Elektra gate | Y outlets CRUD/caps/DELETE; `/select-outlet`; PIN outlet→PIN; nav `when` caps | `/select-outlet` · `/admin/settings` | **SCREEN** | UAT FB-OUTLET-01 open → not SHOW; `RESTAURANT` retired | ADR fnb-outlet-capabilities-and-gate |
| FNB-BUFFET-01 | F&B | Buffet Planner (per-outlet plans) | Y plans/lines/materials/publish/copy/templates list+modal/spawn; BuffetPageChrome; section PageHeader | `/admin/buffet/*` submenu + ModalShell | **SCREEN** | WP0–WP8 + second-pass; UAT FB-5 unsigned → not SHOW; module `fnb_buffet_planner` | Copy plan; second café via Settings outlets, not this screen |
| FNB-BUFFET-COST-01 | F&B / Finance | Buffet cost attribution (HYBRID/residual) | F&B `/admin/settings` + `/admin/buffet/*` chrome · Finance `/inventory/buffet-food-cost` | — | **SCREEN** | Waves 1–6 + Phase A–D + chef-ready + WP0–WP8 + second-pass (locale sync toasts); punchlist open/unsigned → not SHOW | [fnb-buffet-cost-attribution](../adr/fnb-buffet-cost-attribution.md) · [chef-ready backlog](../adr/fnb-buffet-chef-ready-backlog.md) |
| BANK-RBAC-01 | Bank | Role×permission matrix + custom roles | Y ops catalog; system seed; clone; BFF grant doors; entity grid, no new keys | `/admin/access` entity grid | **SCREEN** | AC-BNK-RBAC 🟡; UAT open → not SHOW | Variant A |
| RET-RBAC-01 | Retail | Role×permission matrix + custom roles | Y catalog v2; marketplace is its own key; links stay on settings | `/admin/access` entity grid | **SCREEN** | AC-RET-RBAC 🟡; UAT open → not SHOW | Variant A |
| CRM-RBAC-01 | CRM | Role×permission matrix + custom roles | Y leads/assign/import/pipeline catalog; system seed; clone; assign | `/admin/access` useCan + ModalShell clone/delete + mutate guards | **SCREEN** | AC-CRM-RBAC 🟡; UAT open → not SHOW | Variant A |
| CRM-USERS-01 | CRM | Local staff/bot users + workforce provision | Y `POST/PATCH /api/admin/users` + staff-provision; GET view grants; DISABLED login refuse | `/admin/users` | **SCREEN** | UAT open → not SHOW | Hotel/Clinic parity; catalog v4 |
| WS-RBAC-01 | Wholesale | Role×permission matrix + custom roles | Y orders/pick/import-orders catalog; system seed; clone; assign | `/admin/access` | **SCREEN** | AC-WHS-RBAC 🟡; UAT open → not SHOW | Variant A |
| AS-RBAC-01 | Auto | Role×permission matrix + custom roles | Y work-order/appointment/vehicle/tools catalog; system seed; clone; assign | `/admin/access` | **SCREEN** | AC-AUT-RBAC 🟡; UAT open → not SHOW | Variant A |
| CN-RBAC-01 | Construction | Role×permission matrix + custom roles | Y project/BOQ/site/acts catalog; system seed; clone; assign | `/admin/access` | **SCREEN** | AC-CON-RBAC 🟡; UAT open → not SHOW | Variant A |
| CN-ACT-LINES-01 | Construction | Progress act ops SOV lines | Y `GET/PUT /api/progress-acts/:id/lines` + approve `lines[]` | Y `/projects/[id]` MVP panel (sum + Finance bridge + lock) | **SCREEN** | AC-CON-ACT-LINES 🟡 out of BE rollup; UAT-SMOKE Wave-1 → not SHOW | Money stays Finance |
| CN-W3-DEPTH-01 | Construction | Wave 3 parties/CDE/field/RFI/change | Y project depth APIs + stub events | Y `/projects/[id]` hub Depth + `/field-ops` | **SCREEN** | AC-CON-W3-DEPTH 🟡 out of BE rollup; UAT open → not SHOW | Money ref-only |
| CN-W4-PRODUCT-01 | Construction | Wave 4 product hub | Y gantt/equipment/claims/structure + status PATCH | Y `/projects/[id]` hub tabs + `/field-ops` | **SCREEN** | AC-CON-W4-PRODUCT 🟡 out of BE rollup; second-pass FORBIDDEN/`apiJson`; UAT open → not SHOW | No Pilot/ga |
| CN-BIM-01 | Construction | BIM lite IFC / viewer refs | Y punch + RFI APIs | Y Ops + `/field-ops` + Depth (SKU-gated) | **SCREEN** | UAT open → not SHOW; SKU `construction_bim_lite` | no authoring |
| CN-STAFF-01 | Construction | CP hire → local `/login` | Y `/api/integration/staff-provision` | Y `/login` after hire | **SCREEN** | UAT hire→login open → not SHOW | fan-out `CONSTRUCTION_API_URL` |
| CN-EST-01 | Construction | Five-level estimate hierarchy + dual mode | Y estimate packages/docs/lines + approve + CSV + financeContractId | Y `/projects/[id]` hub Estimate (SOV banners) | **SCREEN** | AC-CON-EST 🟡; UAT-SMOKE Wave-1 → not SHOW; Finance SOV seed on approve | SKU `construction_estimate_hierarchy`; money stays Finance |
| CN-SMETA-RATE-01 | Construction | Smeta rate-engine MVP (SKU) | Y rate-bases + calc/apply | Y `/admin/rate-bases` + ops nav + Estimate apply | **SCREEN** | AC-CON-SMETA-RATE 🟡; UAT-SMOKE Wave-1 → not SHOW | SKU `construction_smeta_rate_engine` |
| FIN-BUDGET-COMM-01 | Finance | Commercial management budget + execution | Y gov-budget mode + reserve | Y `/gov-budget` | **SCREEN** | AC-FIN-BUDGET-COMM 🟡; UAT open → not SHOW | SKU `mgmt_budget_pro` |
| DH-MAT-CON-01 | Data Hub | Construction materials nomenclature | Y registry + gateway | n/a (API product) | **NONE** | AC-DH-MAT-CON 🟡; HEADLESS; not SHOW | kit `platformConstructionMaterialsList` |
| CN-W1-SCAFFOLD-01 | Construction | Wave 1 satellite skeleton shells | Y Nest list/create under `projects/:id/*` | hub Structure replaces empty shells | **SCREEN** | AC-CON-W1-SCAFFOLD 🟡 out of BE rollup; not SHOW | Legacy row |
| CRM-SEL-01 / CRM-WAR-01 | CRM | Selections + warranty on lead | Y selection/warranty APIs | Y `/leads/[id]` ModalShell | **SCREEN** | AC-CRM-SEL/WAR 🟡; UAT open → not SHOW | SKUs `crm_selections` / `crm_warranty` |
| CRM-INT-01 | CRM | External integrations admin | Y `/api/integrations/*` + subPath hooks + OAuth + ICS | Y `/admin/integrations` (+ OAuth callback, extensions) | **SCREEN** | AC-CRM-INT 🟡; vendor-06 kit; UAT open → not SHOW | AZ+RF adapters; P2 blocked |
| CRM-INBOX-01 | CRM | Bidirectional inbox | Y scoped + channel-strict + captcha anti-oracle | Y `/inbox` 3-col + filters + `?c=` | **SCREEN** | AC-CRM-INBOX 🟡; Meta sandbox UAT open → not SHOW | TG/WA/IG/email + Viber/VK/MAX/FB |
| CRM-TEL-01 | CRM | Telephony + extensions | Y calls + originate + recording resolve + VirtualATS/Gravitel/VATS | Y lead calls + admin extensions (incl. novofon/AZ) + RINGING toast | **SCREEN** | AC-CRM-TEL 🟡; keys/UAT open → not SHOW / not SHIPPED | asterisk bridge + Mango/Sipuni/RF |
| CRM-TASK-01 | CRM | Tasks + ICS | Y `/api/tasks` + ICS feed | Y home today/overdue widget | **SCREEN** | AC-CRM-TASK 🟡; UAT open → not SHOW | complete from home |
| CRM-PIPE-01 | CRM | Pipelines + Digital Pipeline lite | Y `/api/pipelines*` + PipelineRule | Y `/leads` board CatalogField + `/admin/pipelines` | **SCREEN** | AC-CRM-PIPECFG 🟡; UAT open → not SHOW | MESSAGE_IN + STAGE_ENTER |
| CRM-RPT-01 | CRM | Funnel reports | Y funnel + dwell + first response | Y `/reports` + goals DatePicker | **SCREEN** | AC-CRM-RPT 🟡; Demo open → not SHOW | — |
| CRM-UNSORT-01 | CRM | Unsorted inbound queue | Y `/api/unsorted` Accept/Link/Reject | Y `/unsorted` DATA_TABLE + ENTITY_REF link | **SCREEN** | AC-CRM-UNSORT 🟡; UAT open → not SHOW | Pipeline list hides unsorted by default |
| CRM-ACT-01 | CRM | Lead activity timeline | Y `/api/leads/:id/activities` + writers | Y `/leads/[id]` timeline | **SCREEN** | AC-CRM-ACT 🟡; UAT open → not SHOW | STAGE/SYSTEM on stage+convert |
| CRM-SCOPE-01 | CRM | Record-level lead scope | Y list ownerId-intersect + siblings scoped | — (filter / 403) | **NONE** | AC-CRM-SCOPE 🟡; API enforce; UAT open | own/group/all from grants |
| CRM-ENT-01 | CRM | Companies & contacts | Y `/api/companies|contacts` | Y `/parties` DATA_TABLE + ModalShell | **SCREEN** | AC-CRM-ENT 🟡; UAT open → not SHOW | MDM/Finance legal SoR |
| CRM-MERGE-01 | CRM | Lead duplicate merge | Y `POST /api/leads/merge` | Y `/leads/[id]` ENTITY_REF + confirm modal + kit toasts | **SCREEN** | AC-CRM-MERGE 🟡; UAT open → not SHOW | — |
| CRM-KPI-01 | CRM | Sales goals plan-fact | Y `/api/sales-goals` + fact | Y `/reports` goals | **SCREEN** | AC-CRM-KPI 🟡; UAT open → not SHOW | — |
| CRM-CF-01 | CRM | Custom fields + tags | Y CustomFieldDef/tags APIs | Y `/admin/custom-fields` + `/leads/[id]` | **SCREEN** | AC-CRM-CF 🟡; UAT open → not SHOW | MSM.az SMS still BLOCKED (spec) |
| CRM-PAY-01 | CRM | Payment status E5 | Y `/api/leads/:id/payment` | Y `/leads/[id]` payment | **SCREEN** | AC-CRM-PAY 🟡; UAT open → not SHOW | No PSP in CRM |
| CRM-BOT-01 | CRM | Bot lite auto-reply | Y PipelineRule `autoReply` + outbox | — (rule JSON) | **NONE** | AC-CRM-BOT 🟡; API only | No visual builder |
| CRM-PWA-01 | CRM | Field PWA shell | Y manifest + SW | installable shell | **SCREEN** | AC-CRM-PWA 🟡; UAT open → not SHOW | Minimal offline |
| LOG-RBAC-01 | Logistics | Role×permission matrix + custom roles | Y trip/fleet/hub/customs catalog; system seed; clone; assign | `/admin/access` | **SCREEN** | AC-LOG-RBAC 🟡; UAT open → not SHOW | Variant A |
| CLI-WF-PWD-01 | Clinic | Local staff change own password | Y `PATCH /api/auth/password` | `/account/password` | **SHIPPED** | UAT first login 0000 then change; SSO 403 | not CP password UI |
| HOT-PKG-02 | Hotel | Medical SKU resolve + notes | Y resolve + notes import (agency-name SoR retired) | import wizard / notes tab | **SCREEN** | UAT §38 open; AC-HOT-PKG-NAFTA 🟡 | Wave A; live FO list → HOT-PKG-05 |
| HOT-PKG-03 | Hotel | Composed nightly sell from per-pax SKUs | Y compose + dailyRates + night audit | `/folio/[id]` packageCompose | **SCREEN** | UAT §40 open; AC-HOT-PKG-COMPOSE 🟡 | Wave D; COVERAGE API until UAT signed |
| HOT-PKG-04 | Hotel | Per-pax check-in lifecycle events | Y fan-out + `paxKey`; companion MDM id is not the primary's | FO Guests tab SKU Select | **SCREEN** | UAT §41 / punch open | Wave E + polish FO SKU |
| HOT-PKG-05 | Hotel | Sellable package catalog + sanatorium gate + pricing hub | Y `HotelSellablePackage` + sync + FO list; catalog compose; sole stamp; min/max nights | `/settings/sanatorium-packages` + card Guests/Rate (gate; ≥2 column) + `/settings/policies#pricing` | **SCREEN** | UAT open; AC-HOT-PKG-CATALOG 🟡; COVERAGE API | not SHOW; second-pass 2026-11-28; Gate/Pilot/edition untouched |
| HOT-TOUR-01 | Hotel | Nafta weekend tours | Y | `/tours` (modals) bare print `/fleet` policies; card chip | **SCREEN** | Stay-lifecycle RESERVED drop; out of SHOW | ADR hotel-guest-tours |
| HOT-XFER-01 | Hotel | Transfer trip header + passenger manifest | Y | `/transfers` + card chips + board/driver sheet rooms+names | **SCREEN** | One trip may carry one person/family/group across rooms; one payer stay; booking-time vehicle type; dispatch-time concrete vehicle; whole-trip ASK on date/early-out; `?hasFlight=1` | ADR hotel-transfer-tour-stay-lifecycle |
| HOT-CASH-07/08 | Hotel | folio balances + folio journal | Y | `/front-cash/folio-balances` `/front-cash/folio-journal` | **SCREEN** | Balances are uncovered debt plus unused payments, not one net. UAT §42 open; Status=API | out of Hotel SHOW rollup |
| HOT-CL-06 | Hotel | Company profile + company CL statement | Y Company + ledger+lines | `/distribution/companies` + `/front-cash/company-ledger` | **SHOW** | UAT §27.11 / §42; Status=SHIPPED (COVERAGE row 2026-10-28) | Opera split; folio-only statement; Push via HOT-CL-04 |
| HOT-CL-01 | Hotel | Folio routing + room payer / gross-net | Y `roomPayer` + stay overrides; create keeps FO medical package beside corp contract; allotment missing → hotel Avl | reservation card strip + Folio routing modal | **SHOW** | Status=SHIPPED; UAT §29 1a deepen open for signed artifact | ADR hotel-room-payer-and-commission-basis; Hotel SHOW rollup unchanged |
| HOT-AG-01 | Hotel | B2B sales contracts + commission % | Y `commissionBasis`; Cancel/Expire; list `companyId`; terminal allotment 400; `NO_ALLOTMENT_BAR` when no quota row | `/distribution/contracts` + FO card Müqavilə | **SHOW** | Status=SHIPPED; UAT §18 + §29 1b; icon actions; no silent party default; terminal read-only allotments | SatAdmin; Open debts SC-REST/DEP/REL; FO medical package kept beside corp Infotur |
| HOT-AG-COMM-01…04 | Hotel | Agency commission payable (AP) | Y accrue/forecast/submit/hold/release | `/distribution/agency-commission` | **SCREEN** | COVERAGE SHIPPED; Finance CP snapshots + pay batch field; UAT §27c open; AC-HOT-AG-COMM 🟡; out of SHOW until Demo/TE | ADR hotel-agency-commission-payable; not City Ledger |
| HOT-CO-05 | Hotel | Unsettled CL departures | Y list + retry invoice | `/front-cash/unsettled-departures` | **SCREEN** | UAT §27 1b; shell Front Cash + debts link; open stay → Folio card; Demo/TE not refreshed → out of Hotel SHOW rollup | ADR deferred corporate; does not move Gate/Pilot/edition |
| HOT-CL-07 | Hotel / Finance | Finance payment → hotel CL settle | Y allocate + bank match + outbox | — (Finance screens; hotel unsettled side-effect) | **HEADLESS** | COVERAGE API; UAT Finance pay → hotel SETTLED | ADR satellite-peer-url-resolution; not SHOW |
| CP-PEER-01 | Platform | S2S peer satellite base URL | Y `peer-endpoint` + kit | — | **HEADLESS** | API; no ops card | same ADR |
| HOT-AUD-01 | Hotel | Mutation audit Layer A/B | Y Layer A fail-closed CI + Layer B stay/folio + CashShift + DAY_CLOSE; Wave E compound index | `/admin/audit` + `GET /api/admin/audit` + stay journal | **SCREEN** | AC-HOT-AUD 🟡; UAT open — not SHOW / not SHIPPED; hash-chain deferred | Out of Hotel SHOW rollup; Gate/Pilot/edition unchanged |
| FNB-AUD-01 | F&B | Mutation audit Layer A/B | Y Layer A fail-closed CI + Layer B PAY/DISCOUNT/ROOM_CHARGE/DEFER_HUB/VOID + PosShift; Wave E compound index | `/admin/audit` + `GET /api/admin/audit` | **SCREEN** | AC-FNB-AUD 🟡; UAT open — not SHOW / not SHIPPED; hash-chain deferred | Does not move F&B Gate/Pilot/edition |
| CLI-19 | Clinic | Admin mutation audit journal | Y Layer A fail-closed CI + Layer B ClinicReceipt/ClinicShift; Wave E compound index | `/admin/audit` + `GET /api/admin/audit` | **SHIPPED** | Viewer SHIPPED; HTTP_MUTATION UAT open; hash-chain deferred | Does not move Clinic Demo/Pilot/Sell |
| FIN-AUD-01 | Finance | Mutation audit Layer A (Nest interceptor) | Y `AuditMutationInterceptor` + hash-chain; Wave C kit deny-list/`isAuditPiiKey` | `/admin/audit` + OWNER `/admin/security-audit` (both CatalogField + EraListFilterBar + kit DatePicker) (+ matching APIs) | **SHIPPED** | COVERAGE SHIPPED; Wave D UI parity + security-audit sibling 2026-10-29; AC-FIN-AUD 🟡 AuthZ-negatives residual | Reference Layer A; does not move Finance Demo/Pilot/Sell |
| BANK-GL / PAY-APPR / LOAN-* / ECL / CAP | Bank | ops lab | Y | paths Y | **SHOW** lab | field / cert is VENDOR or Pilot — not a missing screen | Inventory OUT |
| BANK-LEASE-01 | Bank | Lease IFRS 16 lab | Y schedule/buyout/accrue | Y `/leasing` + DBO schedule read | **SCREEN** | CAP-LN-LEASE PARTIAL; lab ≠ certified; UAT open → not SHOW | gap P1-1 |
| BANK-MFI-01 | Bank | MFI collection + PAR30 | Y sheets/collect/PAR30 | Y `/mfi` sheets+PAR30 | **SCREEN** | CAP-LN-MFI PARTIAL; meeting date default Baku; BFF `LOANS_*`; UAT open → not SHOW | gap P1-2 |
| BANK-PRUD-01 | Bank | CBAR prudential + ümidsiz write-off | Y `/risk/prudential/*` + write-off | Y `/risk/prudential` + loans CBAR category | **SCREEN** | human maker≠checker SoD (no system/autoApprove); UAT open → not SHOW | gap P0-3 |
| BANK-LOAN-ACCR-01 | Bank | Loan accrual / prepay / APR | Y EOD DUE/OVERDUE + prepay | LoanModals prepay + DBO full schedule | **SCREEN** | Working-day dues; UAT open → not SHOW | gap P0-4 |
| CLI-* admin/ops | Clinic | catalogs / appts / cash | Y | `/admin/*`, `/appointments`, `/cashier` | **SCREEN** | Demo/TE sign-off | Nafta 2026-06 API-only master-data is closed |
| FNB/RET/CRM/AUTO/CON/WS/LOG surfaces | Industry | POS / orders / trips | Y | routes in PRM UI (short) | **SCREEN** | thin-industry modal CRUD wave closed: all listed products now have modal CRUD/admin surfaces; do not claim SHIPPED from route alone | do not claim SHIPPED from route alone |
| CP-BIND-01 / CP-CFG-01 | Platform | no ops card | Y | SuperAdmin plumbing | **HEADLESS** | — | not a cashier screen |
| CP-TENANT-01 | All | schema | Y | — | **HEADLESS** | — | out of BE rollup |
| ORCH-MDM-HR-01 | Platform | PII in MDM | Y internal | — | **HEADLESS** | — | |
| DH-* / era-bank-core | Data Hub / Bank | no hub web app | Y | n/a on the hub process | **HEADLESS** | Settings screen is orchestrator, not this row | |
| DH-POL-01 | Platform | hub fetch + FX codes | Y policy API | `/super-admin/reference` + `platform…/reference` | **SCREEN** | After MDM; UAT open → not SHOW / not SHIPPED | AC-DH-POL 🟡 |
| FC-REF-01 | Finance | org Excel copy | Y reference-manual | `/settings/reference-data` | **SCREEN** | Does not write the hub; UAT open → not SHOW | AC-FIN-REF out of BE rollup |
| HOT-03/04, FNB-02, AC-RET-FISCAL, AC-CRM-WA, AC-DH-VOEN, Clinic HL7/KKM | various | field vendor | stub | stub badge | **VENDOR** | vendor program | out of that product BE rollup |

---

## How to manage (same key as Green BE)

1. **Weekly / owner:** table 1 only.  
2. **Sprint:** table 2 NONE first, then SCREEN (UAT), then PARTIAL.  
3. **Same PR** when a class changes: this board + COVERAGE row + Product-Readiness `## UI (short)` + Implementation-Matrix if AC color changes.  
4. **PRM UI column** copies sell/show honesty; it does **not** hide NONE (DBO: UI ✅ lab **and** OPEN NONE called out).  
5. **Gate:** `npm run check:acceptance` — this file must exist; each Product-Readiness must link here.  
6. **Later (optional):** route scanner (list/mutate minus `/internal`, cron, events) → page/modal in nav. Catches NONE, not SHOW.  
7. **Forbidden:** answering sell from this board; marking SCREEN as «no UI»; flipping SHOW/`ga` from SHIPPED alone; excluding NONE from rollup without an owner line here.

---

## Changelog

| Date | Change |
|------|--------|
| 2026-12-06 | Clinic CLI-23 LIS v0.4.5 second-pass (path picker/dirty, About/Audit/Port/event-log, toolbar). Stays **SCREEN**/API; not SHOW. Live Mindray proof open. Gate/Pilot/`clinic.yaml` untouched. Needs clinic+exe together. |
| 2026-12-06 | Clinic CLI-23 LIS v0.4.5 UI polish (shell-frame, 3 settings, tabs, login quit, board M5/M8). Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image + agent rebuild. |
| 2026-12-05 | Clinic CLI-23 agent send-mode SoR (server policy; tighten-only local; CAPTURE Texnik). Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs agent rebuild. |
| 2026-12-05 | Clinic CLI-26 matrix cabin-rest + name sort (SHIPPED deepen); CLI-23 `/lis/*` list-shell + second-pass (dead-tab / labels draft). Stays **SCREEN**/API for CLI-23; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-05 | Clinic CLI-23 LIS v0.4.2…0.4.4: agent 0.4.4 shell/dialogs/CSV + 0.4.3 quit/URL/checkout-grace. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs migrate `20261205120000_*`+`20261205180000_*` + clinic image + agent rebuild. |
| 2026-12-05 | Clinic CLI-23 LIS v0.4.1: agent 0.4.1 home board + web unmatched/connectors/devices polish + versions/policy. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs migrate + clinic image + agent rebuild. |
| 2026-12-05 | Clinic ship closeout PR #517 (`add8efee71`): CLI-57/58 leftover park + CLI-23 register `session.sub` SCREEN/API deepen (not SHOW). Gate/Pilot/`clinic.yaml` untouched. Staging clinic image landed. |
| 2026-12-05 | Clinic CLI-57/58 day-series leftover PROPOSED park: create/park so leftovers cannot `same_day`-bite pins. Stays **SCREEN**; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging `add8efee71` (PR #517). |
| 2026-12-05 | Clinic CLI-23 connector self-register: Nest `session.sub` for `createdByUserId` (staging 500 fix). Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging `add8efee71` (PR #517). |
| 2026-12-05 | Clinic CLI-23 agent 0.4.0 rebuild: Parametrlər `listenersInService` i18n + SaveSettings null-safe; local exe verify-exe OK. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. |
| 2026-12-05 | Clinic ship closeout PR #516 (`c3632ce0d8`): lab-orders Open → workflow modal restore; patient-board stays LIS buffer. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image landed. |
| 2026-12-05 | Clinic CLI-23 / lab-orders: Open/Eye/create on `/lab-orders` lanes restore workflow modal (direct BL/`LabResult`); patient-board no longer primary open. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging `c3632ce0d8` (PR #516). |
| 2026-12-04 | Clinic CLI-57 card + soft goal second-pass: CLI-57 body + UI-short synced (`maxEditableStayGoalQty`). Stays **SCREEN**; not SHOW. Gate/Pilot/`clinic.yaml` untouched. |
| 2026-12-04 | Clinic ship closeout PR #513 (`9bc3dcd`): CLI-57 soft stepper SCREEN deepen; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image landed. |
| 2026-12-04 | Clinic CLI-57 card + soft goal: `maxEditableStayGoalQty` for package stepper (soft morning without hard-day inflation). Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging `9bc3dcd` (PR #513). |
| 2026-12-04 | Clinic ship closeout PR #512: CLI-23 **`/lis/patient-board`** SCREEN deepen (still API/not SHOW); CLI-57 XFER `transfer-return` UI; CLI-26 day-close Settings. Gate/Pilot/`clinic.yaml` untouched. Staging clinic `54bae419`. |
| 2026-12-04 | Clinic CLI-26 night-sweep opt-in second-pass: SatAdmin Settings Cron honesty. SHIPPED deepen; not SHOW. Gate/Pilot/`clinic.yaml` untouched. |
| 2026-12-04 | Clinic CLI-26 night-sweep hour second-pass: hour editable while flag off; day-close i18n; HTTP vs timer hour honesty. SHIPPED deepen; not SHOW flip. |
| 2026-12-05 | Hotel HOT-XFER-01 / HOT-UI-01 second-pass: driver sheet trip/room grouping; FO transfer icon still matches primary guest without `paxGuests`. Stays **SCREEN** / SHIPPED deepen; not SHOW flip. Gate/Pilot/`hotel.yaml` untouched. |
| 2026-12-05 | Hotel HOT-XFER-01 deepen: `/transfers` is still **SCREEN**, now as trip header + passenger manifest (one person/family/group across rooms, payer stay, booking-time vehicle type, dispatch-time concrete vehicle, board/driver sheet rooms+names, whole-trip ASK on amend / early-out). HOT-UI-01 FO reservations guest-column icons deepen: cake per guest with DOB tooltip; transfer icon before affected guest with pickup tooltip. Gate/Pilot/`hotel.yaml` untouched. |
| 2026-12-05 | Clinic ship closeout PR #515 (`b4c41c3786`): CLI-26 SA past-attend / A NO_SHOW / A Restore SHIPPED deepen; CLI-23 `patientRefCode` + `/lis/panel-templates` SCREEN deepen (still API/not SHOW). Gate/Pilot/`clinic.yaml` untouched. Staging clinic image landed. |
| 2026-12-05 | Clinic CLI-23 patientRefCode + LIS nav: board deep-link + **Panel şablonları** at `/lis/panel-templates`. (Lab-orders open later restored to workflow modal.) Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). |
| 2026-12-05 | Clinic CLI-26/62 SA past attend + Ozon OPEN: nurse Late/list Was/Was not + SA autocomplete; matrix OPEN past pair; ozone openAttendance. SHIPPED/SCREEN deepen; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). Staging ozone already had 0 movable FIXED rows. |
| 2026-12-05 | Clinic CLI-26 SA matrix A NO_SHOW / A Restore + second-pass: SuperAdmin second-row `admin-no-show` + `admin-restore` (A-Pay stub; OPEN hide). SHIPPED deepen; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). |
| 2026-12-04 | Clinic ship closeout PR #514 (`bf55ec99`): CLI-26 night-sweep opt-in + hour Settings Cron. SHIPPED deepen; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image + migrate landed. |
| 2026-12-04 | Clinic CLI-26 night-sweep hour: Settings Cron hour CatalogField (`noShowNightSweepHour` 0–23). SHIPPED deepen; not SHOW flip. Gate/Pilot/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). |
| 2026-12-04 | Clinic CLI-26 night-sweep opt-in: Settings Cron panel (`noShowNightSweepEnabled` default off). SHIPPED deepen; not SHOW flip. Gate/Pilot/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). |
| 2026-12-04 | Clinic CLI-26 second-pass 00:30/day-close/locale: load heat locale + SA allowlist + both dryRun. SHIPPED deepen; not SHOW flip. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-04 | Clinic CLI-26 no-show 00:30 + SA day-close + matrix locale: yesterday close / Settings panel / az catalog names. SHIPPED deepen; not SHOW flip. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-04 | Clinic CLI-26 matrix bar after stay close: NO_SHOW/COMPLETED stay on `/sanatorium/resources` when episode CLOSED; room kept. SHIPPED deepen; not SHOW flip. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-04 | Clinic CLI-53/57 second-pass: `stayFull` soft-success for `same_day`/`day_full`; `/reports/procedures-by-doctor` lab/diag; en/ru Yekun. CLI-53/57 **SCREEN**; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-04 | Clinic CLI-53/57 paid-extras bonus + checkout same_day ask: Yekun-aligned bonus + category AZN footers + procedures lab/diag; Saxla ask on `same_day`/`day_full`. CLI-53/57 **SCREEN**; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-04 | Clinic CLI-17/29/68/53 Owner KPI + bonus money honesty: hero=paidAt cash + completed/pending; bonus COMPLETED honesty + empty `0`. CLI-17/29 SHIPPED deepen / CLI-68/53 **SCREEN**; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-03 | Clinic reports R0 sort chrome: sortable headers on diagnoses / procedures / paid-punches (siblings already). Stays prior class (**SCREEN**/SHIPPED deepen); not SHOW. Gate/Pilot/edition/`mvp` unchanged. Needs clinic image. |
| 2026-12-03 | Clinic CLI-53 bonus turnover columns + Ayarlar + nurse-sheets i18n (+ second-pass): `/reports/bonus` category cols + Pay % + wide settings; nurse-sheets `receptionSheets.orderStatus`. Stays **SCREEN**; not SHOW. Gate/Pilot/edition/`mvp` unchanged. Needs clinic image. |
| 2026-12-03 | Clinic CLI-30/38 SOFT staff least-load (+ bath reseat + second-pass): seating/reseat logic only — no new screen; nurse-roster / matrix stay prior **SCREEN**/SHIPPED class (not SHOW). Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-03 | Clinic CLI-62 OPEN pin STAFF + CLI-38 orphan OPEN: still **SCREEN** (UAT §11b open → not SHOW). Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-03 | Clinic ops UI polish + home exclusivity (+ second-pass): CLI-12 nurse-sheets procedures codes + day `lang=` / filter / print icon / status **SCREEN** deepen; CLI-38 roster cabin name-else-code + preferred/home exclusivity SHIPPED deepen (not SHOW); CLI-56/29/17 month→today defaults stay prior class. Gate/Pilot/edition/`mvp` unchanged. Needs clinic image. |
| 2026-12-02 | Clinic home `/` + reports harden (+ second-pass): CLI-68 owner 6-KPI strip stays **SCREEN**; CLI-29/17 SHIPPED deepen (not SHOW flip); CLI-53/56/63 care-doctor / ISO nights deepen stay **SCREEN**. Gate/Pilot/edition/`mvp` unchanged. |
| 2026-12-02 | Clinic reports R0–R6 (+ second-pass): CLI-42 pivot / CLI-53 / CLI-56 country / CLI-63 / CLI-64 / CLI-INS stay **SCREEN** (BE revenue labels; DOCTOR self-scope; chrome deepen; not SHOW). Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-30 | CRM people + ops UI: CRM-USERS-01 **SCREEN**; PIPE/INBOX/UNSORT/ENT/RPT empty-state deepen. Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-30 | CRM UI deepen W0–W6: Class-A tables + CatalogField board/filters + inbox/access/reports/merge. Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-30 | CRM UI deepen second-pass: lead-card toasts + access mutate guards + i18n hygiene. Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-30 | Control Home deepen: Platform apps shell; Structure Add department; Home outlets hint. CP-HOME/STRUCTURE stay **SCREEN**. Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-29 | Platform first-org: CP-HOME-01 `/workspace` empty systems until Connect (Add modal). Class stays **SCREEN**. Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-25 | Clinic MED-P1 UI board rows: CLI-65…68 + PORTAL/TELEHEALTH/INS/Rx/FORMS **SCREEN** (nav + AuthZ second-pass). Not SHOW. Gate/Pilot/edition untouched. |
| 2026-11-25 | Bank Waves 2–4: LEASE schedule DBO+ops; MFI sheets; classes stay **SCREEN**. Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-25 | Bank audit-v3 remediations: BANK-LEASE/MFI/PRUD depth (accrue day-guard, collectSheet atomic, human SoD). Classes stay **SCREEN**. Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-25 | Bank Wave 1 closeout: BANK-PRUD loans+portfolio CBAR; BANK-LOAN-ACCR full DBO schedule; BANK-LEASE honesty; collateral `/risk/collateral-items`; CBAR templates CatalogField. Classes stay **SCREEN**. Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-25 | Bank audit-v2: BANK-PRUD-01 ümidsiz write-off on SCREEN (not SHOW). CAP-DBO-OB PARTIAL (Inventory). Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-25 | Bank CBS-gap second-pass: BANK-LEASE/MFI BFF `LOANS_*`; BANK-LOAN-ACCR prepay modal note. Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`mvp` unchanged. |
| 2026-11-23 | Construction Pilot W2–W4 second-pass: contract stamp + materials hub fallback. Classes stay **SCREEN**. Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-25 | CRM v4 second-pass: PIPE card+board stageId; pipelines GET for ops. Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-25 | CRM audit-v4 W0–W6: PIPE board↔PipelineStage + bot/templates; TASK complete scope; INBOX/captcha harden. Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-25 | CRM product depth: CRM-TASK-01 home widget **SCREEN**; PIPE/RPT/INBOX notes (admin pipelines, dwell+first-response, captcha+RL). Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-23 | Construction Pilot W2–W4: SOV/journal/PayApp soft-ref + rate materialCode. Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-23 | Construction Wave 1 second-pass: HTTP `sovSeedEligible` + rate-bases nav + act 409 i18n. Classes stay **SCREEN** (not SHOW). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-23 | Construction Wave 1 pilot contour UX deepen: CN-SMETA-RATE-01 / CN-EST-01 / CN-ACT-LINES-01 stay **SCREEN** (not SHOW). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-20 | Clinic patient card: confirm deletes + last ICD + episode journal modal + packageApplyMisses banner (CLI-12/25/39 SHIPPED deepen; class unchanged). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-20 | Second-pass: FIN-BUDGET-COMM-01 Sidebar discoverability + i18n; CN-SMETA-RATE-01 empty-base hint. Classes unchanged (**SCREEN** / **NONE**). not SHOW. Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-20 | MVP: CN-SMETA-RATE-01 / FIN-BUDGET-COMM-01 → **SCREEN**; DH-MAT-CON-01 stays **NONE** (HEADLESS). not SHOW. Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-20 | Debt closeout: CN-SMETA-RATE-01 / FIN-BUDGET-COMM-01 / DH-MAT-CON-01 → **NONE** (Doc only). Product rollups unchanged; not SHOW. Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-20 | CN-EST-01 second-pass: orch `isSatelliteEvent` accepts estimate/change-request; pack create carries financeContractId. Stays **SCREEN**; AC-CON-EST 🟡; not SHOW. Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-20 | CN-EST-01 SHARED docs + Finance SOV seed + CSV/financeContractId on Estimate hub. Stays **SCREEN**; AC-CON-EST 🟡; not SHOW. Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-17 | CN-W1-SCAFFOLD-01 second-pass: shells load stub GET counts; still placeholder **SCREEN**. AC stays 🟡. Gate/Pilot/edition/`ga` unchanged. |
| 2026-11-17 | CN-W1-SCAFFOLD-01 Wave 1 skeleton **SCREEN** placeholders on `/projects/[id]`. AC-CON-W1-SCAFFOLD 🟡 out of BE rollup. Gate/Pilot/edition/`ga` unchanged. |
| 2026-11-20 | Construction Nest Controllers edge (API host only). UI classes unchanged (SCREEN). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-18 | Product UI + Orch bridges: FIN-CON/PAYAPP/KS/TENDER + CRM-SEL/WAR + CN-BIM/CN-STAFF stay **SCREEN** (playbook deepen + staff fan-out). Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-18 | CN-W4-PRODUCT-01 Wave 4 second-pass stays **SCREEN** (FORBIDDEN siblings + submittal Reject). AC-CON-W4-PRODUCT 🟡 out of BE rollup. Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-18 | CN-W4-PRODUCT-01 Wave 4 product hub → **SCREEN**. AC-CON-W4-PRODUCT 🟡 out of BE rollup. Construction rollup stays SCREEN. Gate/Pilot/edition/`ga` unchanged (`mvp`). |
| 2026-11-18 | CN-W3-DEPTH-01 Wave 3 second-pass (field-ops sibling + legal punch options) stays **SCREEN**. AC-CON-W3-DEPTH 🟡 out of BE rollup. Gate/Pilot/edition/`ga` unchanged. |
| 2026-11-18 | CN-W3-DEPTH-01 Wave 3 depth → **SCREEN**. AC-CON-W3-DEPTH 🟡 out of BE rollup. Construction product rollup stays SCREEN. Gate/Pilot/edition/`ga` unchanged. |
| 2026-11-17 | CN-ACT-LINES-01 Wave 2 MVP → **SCREEN** on `/projects/[id]`. AC-CON-ACT-LINES 🟡 out of BE rollup. Construction product rollup stays SCREEN. Gate/Pilot/edition/`ga` unchanged. |
| 2026-11-17 | CN-ACT-LINES-01 progress act ops SOV lines **NONE** (API only). AC-CON-ACT-LINES 🟡 out of BE rollup. Construction product rollup stays SCREEN. Gate/Pilot/edition/`ga` unchanged. |
| 2026-11-15 | HOT-FO-01/02 `/fo/availability`: Opera inventory; Avl may be negative vs base; Sold/Phys Occ; one-pass load; last-slot assign OK; second-pass create-fail copy + ADR sellable≠matrix Avl. Stays **SHOW** / SHIPPED. No new screen. Gate/Pilot/edition unchanged. |
| 2026-11-14 | HOT-UI-01 Giriş/Çıxış on `/fo/reservations` + `/fo/in-house` + FO Status list cells: prefer business stamps when present (else planned). Stays **SHOW** / SHIPPED. No new screen. Gate/Pilot/edition unchanged. |
| 2026-11-14 | HOT-UI-01 realized arrivals/departures + FO Status + reservation-times: business-day Stay stamps; list/Status same sets; defaults = open business day (wall times unchanged). Stays **SHOW** / SHIPPED. No new screen. Gate/Pilot/edition unchanged. |
| 2026-11-11 | HOT-UI-01 reservation list: car within two days of a transfer, shirt while laundry is IN_PLANT. Stays **SHOW** / SHIPPED. No new screen. Gate/Pilot/edition unchanged. |
| 2026-11-11 | HOT-GUEST-APP-01/02 desk link + questionnaire/MRZ **SCREEN** (not SHOW). AC-HOT-GUEST-APP 🟡. COVERAGE API. Gate/Pilot/edition unchanged. |
| 2026-11-11 | CP-GUEST-APP-01 Guest app section **SCREEN** (not SHOW). AC-CP-GUEST-APP 🟡. COVERAGE API. Gate/Pilot/edition unchanged. |
| 2026-11-11 | HOT-GUEST-APP-03…08 + CP-GUEST-APP-02 cycles 4–10 **SCREEN** (not SHOW). AC-HOT-GUEST-APP-REQ + AC-CP-GUEST-APP-CATALOG 🟡. Gate/Pilot/edition unchanged. |
| 2026-11-11 | HOT-GUEST-APP-03…08 + CP-GUEST-APP-02 cycles 4–10 **SCREEN** (not SHOW). AC-HOT-GUEST-APP-REQ / AC-CP-GUEST-APP-CATALOG 🟡. Gate/Pilot/edition unchanged. |
| 2026-11-11 | Guest harden A–J: HOT-GUEST-APP-09/10 + CP-GUEST-APP-03 **SCREEN** (not SHOW). AC-HOT-GUEST-APP-HARDEN + AC-CP-GUEST-APP-PREVIEW + AC-CLI-GUEST-CARE 🟡. `reports/guest-app-uat-smoke.md` open. Gate/Pilot/edition unchanged. |
| 2026-11-11 | Guest product polish: HOT-GUEST-APP-01…10 phone shell deepen **SCREEN** (not SHOW). Trip-phase Today + auth/lists/i18n. AC stay 🟡. Gate/Pilot/edition unchanged. |
| 2026-11-12 | Guest chrome + exchange: HOT-GUEST-APP-01/09 overlay Back + TabBar; Nest tenancy import. Stay **SCREEN** (not SHOW). AC 🟡. Gate/Pilot/edition unchanged. |
| 2026-11-13 | Guest stay surface: Today stay/board/folio/transfers; Trip laundry + tours. HOT-GUEST-APP-01/04/10 stay **SCREEN** (not SHOW). AC 🟡. Gate/Pilot/edition unchanged. |
| 2026-12-03 | FNB-STAGE1-01 residual close (split/touch/PWA/Garson/portions/CRM/labor + hotel PAID closed-actions) — still **SCREEN**; UAT open; not SHOW. Gate/sell unchanged. |
| 2026-12-03 | FNB-STAGE1-01 Stage1 deepen (Floor/Orders multi-tender, modifiers, closed-check, fiscal/day-close) — **SCREEN**; UAT-FNB-STAGE1 open; not SHOW. HOT-CASH-02 pending tenders deepen (SHIPPED §6b unchanged). Gate/sell unchanged. |
| 2026-11-09 | FNB-HALL-01 hall grid, limits, X report — **SCREEN**; not SHOW. Gate/sell unchanged. |
| 2026-10-31 | FIN-MIG-01 migration machine `/settings/migration` — **SCREEN**; COVERAGE **API**; AC-FIN-MIG 🟡. Closeout reaffirmed after second-pass (warehouse code / category / docs). Not SHOW / not SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-31 | FIN-MIG-01 → **SHOW** + COVERAGE **SHIPPED** (97–98% wave). AC-FIN-MIG Scaffold ✅. Gate/Pilot/edition unchanged. |
| 2026-10-31 | HOT-FO-01/02: SatAdmin sets type and house overbook on master data (journal on the same tab). FO Avl uses both caps. Chessboard uses the same four toasts. Stays **SHOW** / SHIPPED. A per-date allowance is not on the board. Gate/Pilot/edition unchanged. |
| 2026-10-29 | Mutation-audit Wave E second-pass: CLI-19 capability row on board (SHIPPED viewer); Evidence Wave E ≠ Scaffold; thin-sat compound deferred. Gate/Pilot/edition unchanged. |
| 2026-10-29 | Mutation-audit depth Wave E closeout: HOT-AUD-01 / FNB-AUD-01 stay **SCREEN**; CLI-19 SHIPPED; compound `(organizationId, createdAt)`; hash-chain deferred — not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-29 | Mutation-audit Wave D second-pass closeout: FIN-AUD-01 stays **SHIPPED**; OWNER `/admin/security-audit` same filter kit sibling; AC-FIN-AUD 🟡 — not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-29 | Mutation-audit depth Wave D closeout: FIN-AUD-01 stays **SHIPPED** (`/admin/audit` CatalogField + EraListFilterBar + kit DatePicker); AC-FIN-AUD 🟡 — not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-29 | Mutation-audit depth Wave B closeout: HOT-AUD-01 / FNB-AUD-01 stay **SCREEN**; CLI-19 SHIPPED; Layer B money/shift writers — not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-29 | Mutation-audit depth Wave A closeout: HOT-AUD-01 / FNB-AUD-01 stay **SCREEN**; CLI-19 SHIPPED; fail-closed CI note only. Gate/Pilot/edition unchanged. |
| 2026-10-27 | Second-pass closeout: Finance EN audit i18n + entityId filter; Clinic mutation-audit nav; classes unchanged (HOT/FNB SCREEN, FIN SHIPPED). Gate/Pilot/edition unchanged. |
| 2026-10-27 | Mutation-audit UI/API parity: Hotel/Finance paths → `/admin/audit` (+ Finance `/admin/security-audit`); classes unchanged. Gate/Pilot/edition unchanged. |
| 2026-10-27 | Mutation-audit second-pass: Clinic CLI-19 `/admin/audit` HTTP_MUTATION filter (still SHIPPED viewer / SCREEN family); HOT-AUD-01 / FNB-AUD-01 stay **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-59 second pass: Schedule load-error banner; exact `/admin/working-hours` page map. Still **SCREEN**, not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-59 admin API map: clinic-days/peak-rules under settings; SA-only bulk recalc UI. Still **SCREEN**, not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-05 | CLI-59 second pass: Settings day chip link-only; kit polish on working-hours; appointments use clinic-day bounds. Still **SCREEN**, not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-05 | CLI-59 working hours + peak journal **SCREEN** on `/admin/working-hours`; matrix outside peak hours darkened. COVERAGE SCREEN; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-10 | Hotel room swap is on the reservation card menu for any two in-house doors. HOT-FO-04 and HOT-FO-06/07 stay **SCREEN**. AC-HOT-AMEND stays 🟡. Hotel SHOW rollup unchanged. |
| 2026-11-10 | Org access keys. ORCH-ACCESS-01 **SCREEN** (not SHOW). AC-CP-ACCESS 🟡 out of BE rollup. Gate/Pilot/edition unchanged. |
| 2026-11-10 | MDM person dedup queue + resolve phone polish. ORCH-MDM-04 **SCREEN** (not SHOW). AC-CP-MDM-DEDUP 🟡 out of BE rollup. Gate/Pilot/edition unchanged. |
| 2026-11-10 | Platform operator `/structure` stub removed. CP-STRUCTURE-01 UI stays owner `/workspace/structure` **SCREEN** (not SHOW). Gate/Pilot/edition unchanged. |
| 2026-11-30 | Platform org shell UI unify + second-pass (`OrgTabFrame` / list-row / Field modals / sat-label). CP-SA-CONSOLE / PAY-METHODS / ACCESS / CHANNELS / PLACE stay **SCREEN** (not SHOW). Gate/Pilot/edition unchanged. |
| 2026-11-10 | Platform org console IA split. Paths: `/payments`, `/channels`, `/modules`, `/structure`, card on `/orgs/[id]`. CP-SA-CONSOLE / PAY-METHODS / CHANNELS / PLACE stay **SCREEN** (not SHOW). Gate/Pilot/edition unchanged. |
| 2026-11-10 | Placement full-org second-pass (docs honesty + import fail-closed). CP-PLACE stays SCREEN; AC-CP-TOPO 🟡; Gate/Pilot/edition unchanged. |
| 2026-11-10 | Placement full-org P0–P3: OrgFullSliceV2 hotel/clinic. CP-PLACE stays SCREEN; AC-CP-TOPO 🟡; Gate/Pilot/edition unchanged. |
| 2026-11-10 | Placement second-pass: legacy placement banner/rollback parity. CP-PLACE stays SCREEN; AC-CP-TOPO 🟡; Gate/Pilot/edition unchanged. |
| 2026-11-10 | Placement residual: banner+rollback + hash/disk + hotel/clinic slices. CP-PLACE stays SCREEN; AC-CP-TOPO 🟡; Gate/Pilot/edition unchanged. |
| 2026-11-10 | Placement A–F: lab Start→DONE autopilot + freeze 423. CP-PLACE stays SCREEN; AC-CP-TOPO 🟡; Gate/Pilot/edition unchanged. |
| 2026-11-10 | Placement Wave 2: Start→CONFIGURE + process log. CP-PLACE stays SCREEN; AC-CP-TOPO 🟡; Gate/Pilot/edition unchanged. |
| 2026-11-10 | Placement Wave 1: batch Start wizard (PROVISION). CP-PLACE stays SCREEN; AC-CP-TOPO 🟡; Gate/Pilot/edition unchanged. |
| 2026-11-06 | Platform org console UX: shell tabs + `/connections` payment CRUD + list filters + placement next-step. CP-SA-CONSOLE / PAY-METHODS / PLACE stay SCREEN (not SHOW); COVERAGE API; Gate/Pilot/edition unchanged. |
| 2026-11-05 | CP-PAY-METHODS-01 **SCREEN** on SuperAdmin org hub; hotel/clinic/F&B desks consume Sync. COVERAGE API; AC 🟡 out of BE rollup. Gate/Pilot/edition unchanged. |
| 2026-10-28 | CP-ORG-PROFILE-01 Track C F&B/Retail receipt chrome + Outlet contact fields; UI class unchanged **SCREEN**. COVERAGE API; AC 🟡. Gate/Pilot/edition unchanged. |
| 2026-10-28 | CP-ORG-PROFILE-01 Track A dual-edit cutover (Finance RO + bankLine; hotel/clinic locks); UI class unchanged **SCREEN**. COVERAGE API; AC 🟡. Gate/Pilot/edition unchanged. |
| 2026-10-28 | CP-ORG-PROFILE-01 Track B backfill ops script (Finance→orch); UI class unchanged **SCREEN**. COVERAGE API; AC 🟡. Gate/Pilot/edition unchanged. |
| 2026-10-27 | CP-ORG-PROFILE-01 **SCREEN** second-pass: Finance Nest `orgProfile` cache; hotel CP contacts; CatalogField kinds. COVERAGE API; AC 🟡. Gate/Pilot/edition unchanged. |
| 2026-10-27 | CP-ORG-PROFILE-01 **SCREEN** `/workspace/organization`; COVERAGE API; AC 🟡 out of BE rollup. Gate/Pilot/edition unchanged. |
| 2026-10-27 | CP-ORG-PROFILE-01 **NONE** → SCREEN same day (OrgOwner card landed). Gate/Pilot/edition unchanged. |
| 2026-10-27 | Belt closeout: HOT-AUD-01 API note on board (`jsonOk` Layer A); FNB-AUD-01 **SCREEN**; FIN-AUD-01 **SHIPPED**. Gate/Pilot/edition unchanged. |
| 2026-10-27 | Layer A belt: FNB-AUD-01 **NONE→SCREEN** (`/admin/audit`); HOT-AUD-01 / FIN-AUD-01 unchanged classes. Gate/Pilot/edition unchanged. |
| 2026-10-27 | Closeout sync: FNB-AUD-01 **NONE**; FIN-AUD-01 **SHIPPED**; HOT-AUD-01 **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HOT-AUD-01 / FNB-AUD-01 audit tracking; FIN-AUD-01 Finance belt **SHIPPED** as Layer A reference. Hotel `/settings/audit` stays **SCREEN** until belt + UAT. |
| 2026-10-27 | HOT-AUD-01 mutation audit **SCREEN** (`/settings/audit` + stay journal). Ecosystem ADR Accepted; Layer A belt not landed — not SHOW / not SHIPPED. |
| 2026-10-30 | FNB-BUFFET-COST-01 Hotel/HR S2S — Settings Finance URL only; guest-nights peer + hub org; stays **SCREEN**; not SHOW. |
| 2026-10-29 | FNB-BUFFET-01 / COST-01 UI playbook pass — stays **SCREEN** (PageHeader.actions, nav collapse, composition modal, Settings integration URLs); UAT/punchlist unsigned; not SHOW. Gate/sell unchanged. |
| 2026-10-29 | FNB-BUFFET-01 / COST-01 / FNB-09 WP0–WP8 tail — UI stays **SCREEN** (modal kind, Spawn-free, Nöqtə); staging NAFTANI rename (data); not SHOW. Gate/sell unchanged. Droplet image deploy still open. |
| 2026-10-29 | FNB-BUFFET-01 / COST-01 WP0–WP8 second-pass — UI stays **SCREEN** (locale sync toasts, section titles, chef copy); UAT/punchlist unsigned; not SHOW. Gate/sell unchanged. |
| 2026-10-29 | FNB-BUFFET-01 / COST-01 WP0–WP8 chef product — UI stays **SCREEN** (chrome/i18n/templates/accordion/sync honesty); UAT/punchlist unsigned; not SHOW. Gate/sell unchanged. |
| 2026-10-29 | FNB-09 second-pass — Floor till-only switcher + Buffet cap filter; UAT FB-OUTLET-01; UI stays **SCREEN**; Gate/sell unchanged. |
| 2026-10-29 | FNB-09 outlet caps + Elektra `/select-outlet` — UI **SCREEN** (caps/DELETE Settings; PIN outlet→PIN; nav by caps); `RESTAURANT` retired; not SHOW. Gate/sell unchanged. |
| 2026-10-29 | FNB-BUFFET-01 / COST-01 chef UX wave — UI stays **SCREEN** (submenu, spawn/kind, hotel pax, eaters grid, Proqnoz/Normalar/Cost-run); not SHOW. Gate/sell unchanged. |
| 2026-10-29 | FNB-BUFFET-COST-01 chef-ready polish — UI stays **SCREEN** (B3/B5/B6 + C honesty/GT/OFF/NAFTANI/recipeSku/FOOD filter); not SHOW. Gate/sell unchanged. |
| 2026-10-29 | FNB-BUFFET-COST-01 chef-ready WO1–10 — UI stays **SCREEN** (Forecast/outlet CatalogField, staff auto, Print, variance CTAs); punchlist blocked; not SHOW. Gate/sell unchanged. |
| 2026-10-29 | FNB-BUFFET-COST-01 Phase D second-pass — UI stays **SCREEN**; seed honesty (Non-FOOD fact / ISSUES_ONLY); not SHOW. Gate/sell unchanged. |
| 2026-10-29 | FNB-BUFFET-COST-01 Phase D lab seed — UI stays **SCREEN**; unsigned lab signoff only; not SHOW. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Phase C second-pass — UI stays **SCREEN**; Finance PRM + handoff field labels; not SHOW. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Phase C Finance polish — UI stays **SCREEN** (kit Field, bucket cards, Non-FOOD, WH CatalogField); not SHOW. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Phase B second-pass — UI stays **SCREEN**; chefWarning i18n + model label; not SHOW. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Phase B chef UX — UI stays **SCREEN** (Forecast form, Staff honesty, rollup card, Cost run console); not SHOW. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Phase A second-pass — UI stays **SCREEN**; Wave 5 UAT prefers handoff; not SHOW. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Phase A handoff — UI stays **SCREEN** (Cost run Open Finance HYBRID + Finance autofill); not SHOW. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Wave 6 closeout — UI stays **SCREEN** (Forecast + Non-FOOD budget); not SHOW. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Wave 6 Forecast pack + non-FOOD budget → UI **SCREEN** F&B Forecast tab + Finance Non-FOOD budget tab. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Wave 5 Finance HYBRID FOOD cost run → UI **SCREEN** `/inventory/buffet-food-cost` + F&B deep-link. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Wave 4 COMP/zero-price → UI **SCREEN** Cost run tab (`pos.compAttributedAzn`); Finance HYBRID report still NONE. Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Wave 3 staff meals + overlap → UI **SCREEN** Staff tab (cost run still NONE). Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Wave 2 template + management meals → UI **SCREEN** on `/admin/buffet` tabs (cost run still NONE). Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 Wave 1 settings → UI **SCREEN** on `/admin/settings` (cost run still NONE). Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-COST-01 ADR decision → UI **NONE** (cost run not built). Gate/sell unchanged. |
| 2026-10-28 | FNB-BUFFET-01 UX: master Plans + composition/copy; FNB-09 Settings outlet create (menu/halls/tables copy). SCREEN; UAT FB-5 / FB-OUTLET-01 open — not SHOW. |
| 2026-10-27 | FNB-BUFFET-01 Buffet Planner `/admin/buffet` **SCREEN** (module `fnb_buffet_planner`); UAT FB-5 open — not SHOW. |
| 2026-11-11 | HOT-XFER-01 / HOT-TOUR-01 stay-lifecycle + second-pass (OUT UI early-only; stay-open read) — still **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HOT-TOUR-01 UX: list+roster/edit modals, bare print+letterhead, icon toolbar — still **SCREEN**. HOT-XFER-01 Airport fold. Out of SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HOT-TOUR-01 boarding-first + policy settings **SCREEN**; HOT-XFER-01 Airport folded to `?hasFlight=1` **SCREEN**. Out of Hotel SHOW rollup. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HOT-CL-07 / CP-PEER-01 **HEADLESS** — Finance→Hotel payment-applied + peer URL SoR. No hotel screen; Gate/Pilot/edition unchanged. |
| 2026-10-27 | HOT-CO-05 unsettled CL **SCREEN** — HotelOpsShell + debts link + Folio-tab card. Out of Hotel SHOW rollup. COVERAGE SHIPPED OpsUI. Gate/Pilot/edition unchanged. |
| 2026-11-02 | HOT-CASH-01 Accept payment: amount may exceed open category debt (same-category credit). Cash/CL stays **SHOW**; HOT-FOLIO-DESK stays API. Gate/Pilot/edition unchanged. |
| 2026-11-03 | HOT-BOOK-02 party attach (+ second-pass): guest-card save no wipe; clicked-row place + reband; party PATCH; refs/hydrate counters/persist-fail toast. Stays **SHOW** / SHIPPED. HOT-BOOK-06…09 Guests density still **SCREEN** (UAT §45). Gate/Pilot/edition unchanged. |
| 2026-11-03 | HOT-BOOK-02 / HOT-FO-02 / HOT-CL-01 / HOT-AG-01 FO corp+medical: keep Volkin/Merikl beside contract; meal-agnostic OTAXHP; allotment `NO_ALLOTMENT_BAR`. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-12-04 | Hotel Nest binary exports: ZIP/PDF/XLSX/HK sheet `sendBytes`; NA hub ZIP fetch+blob. HOT-RPT-01/02 stays **SCREEN**; HOT-HK-03 SCREEN; HOT-NA-03 SHIPPED deepen. Gate/Pilot/edition/`hotel.yaml` untouched. Needs hotel image. |
| 2026-11-28 | Hotel HOT-PKG-05 second-pass: catalog compose + sole MEDICAL stamp + FO min/max nights. Stays **SCREEN**; AC-HOT-PKG-CATALOG 🟡; not SHOW. Gate/Pilot/edition/`hotel.yaml` untouched. |
| 2026-11-27 | Hotel HOT-PKG-05 sellable catalog + gate + pricing hub + door filter. **SCREEN**; AC-HOT-PKG-CATALOG 🟡; COVERAGE API; not SHOW. HOT-FO-04 Room no. = Given\|\|Room type deepen. Gate/Pilot/edition/`hotel.yaml` untouched. |
| 2026-11-27 | Clinic CLI-26 check-in cabin busy **second-pass**: CODE `/check-in` toast + Nest unwrap; nurse/matrix/tablet honesty. Still under SHIPPED day-ops (not a new SHOW). CLI-62 stays **SCREEN**. Gate/Pilot/edition/`clinic.yaml` untouched. Staging clinic image `b1cbba14` (PR #483). Nurse APK is not rebuilt. |
| 2026-12-01 | CI/CD pause lists cleared — no UI class change; next шип + пуш rebuilds formerly paused satellites. Gate/Pilot/editions untouched. |
| 2026-12-02 | Clinic CLI-34 guest procedure print: Qeyd omits physio `dayBlock` («N gün»). Stays **SHOW**/SHIPPED deepen; not a new class. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-02 | Clinic CLI-38 SA course procedure feed (+ second-pass): Course history tab **Procedures** → `GET …/procedure-journal` + row/History Trace; fact-only feed. Internal SA SCREEN deepen; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-04 | Clinic CLI-23 LIS v0.4 second-pass: staff raw-results mapper + board ref normalize + ADR/module-map. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image + agent rebuild. |
| 2026-12-03 | Clinic CLI-23 LIS v0.4 + agent `0.4.0`: buffer/distributor + `/lis/*` nav + raw-results. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs migrate `20261204*` + clinic image + agent rebuild + cron hooks. |
| 2026-12-03 | Clinic CLI-23 connector `0.3.2` thin tails/field-prep: reassign + unmatched cron/events + Assign-code UX. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs migrate + clinic image + agent rebuild + cron hooks. |
| 2026-12-03 | Clinic CLI-23 connector `0.3.2` second-pass: rights matrix + hotel fulfill + unmatched items/byDevice/badge + rematch/Digər/`unitConverted`. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image + agent rebuild. |
| 2026-12-03 | Clinic CLI-23 connector `0.3.2` lab workflow: storage/unmatched + `/lab-orders/unreleased`+`/unmatched` + agent Uyğunsuz/Button. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs migrate `140000`+`150000` + clinic image + agent rebuild. |
| 2026-12-03 | Clinic CLI-23 connector `0.3.1` second-pass: `crc_bad` hold + attention siblings + docs. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image + agent rebuild. |
| 2026-12-03 | Clinic CLI-23 connector `0.3.1` fixes: register/approve + codeMap/partial + CRC + admin approve modal. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs migrate `20261203120000` + clinic image + agent rebuild. |
| 2026-12-02 | Clinic CLI-23 connector `0.4.0` operator update: releases API + agent banner/modal/swap/rollback. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs migrate `20261202180000` + clinic image + agent rebuild. |
| 2026-12-02 | Clinic CLI-23 connector `0.3.0` §11.2/§11.4 polish: Analizlər filters/cols; heartbeat apply status; codeMap CRUD. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs migrate `20261202170000` + clinic image. |
| 2026-12-02 | Clinic CLI-23 connector `0.3.0` Waves A–G: ERA Analizlər list, autopipeline, §11.2 device SoR, Lab/Queue/Audit. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic migrate+image. |
| 2026-12-02 | Clinic CLI-23 connector app `0.3.0` C5–C9/B4: OrderWorkflow + outbox/audit + sendMode + config-cache + pairing-code. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-02 | Clinic CLI-23 connector app `0.3.0`: Giriş/Pair + ERA orders fetch + clinic B1–B3. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-02 | Clinic CLI-12 reception nurse-sheets board (+ second-pass): `/reception/nurse-sheets` day board (home cabin on board+print, sort, checkboxes, print selected only with sessions, session modal). Stays **SCREEN** deepen (paid/reception sheet UX); not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. UAT-SMOKE «Reception nurse day sheets». |
| 2026-12-02 | Clinic CLI-23 connector app `0.2.1`: bcrypt PIN + pause confirm/banner on agent OpsUI. Stays **SCREEN**/API; not SHOW. Gate/Pilot/`clinic.yaml` untouched. |
| 2026-12-02 | Clinic CLI-26 SA A check-in plan-fact: resources modal green **A check-in** (SA only; fact=plan). Stays SHIPPED/SCREEN deepen; not SHOW change. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-03 | Clinic CLI-29/17/68 Owner KPI home layout (+ second-pass): status×paket on 3 Owner cards; visits→İndi; Tez keçidlər 4-up; no wide period status table; module-map `/`. CLI-29/17 SHIPPED deepen / CLI-68 SCREEN; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-03 | Clinic CLI-29/17/68 home Owner KPI + status split (+ second-pass): Owner KPI merge; status 3-col; TOP-20; no 1455; capacity anti-dupe; signal links. CLI-29 SHIPPED deepen / CLI-68 SCREEN; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-03 | Clinic CLI-57 stay-grid block order (+ second-pass): StayDayGrid by package `procedureOrder` + dashed separators; extras after package. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-03 | Clinic CLI-57/58 pause + Sunday checkout honesty (+ second-pass): no second skip of today after pause; soft ask/Place refuse Sunday/closed; noon-hold auto-release when ask impossible; outcome/toast horizon collapse. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-02 | Clinic CLI-57/58 checkout hold + pause rhythm (+ second-pass): leftover day-series miss keeps `orderId`/PROPOSED for ask; package+held-extras Place pins `endsOn`; pause/gap breaks streak; lane/grid order + ask/UAT copy. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-02 | Clinic CLI-57/CLI-58 assign polish + stay/bath honesty (+ second-pass): no №1 hint jump; omit «N gün» cards/grid/tooltips; locale names; weekday row; hard maxStayGoalQty; Saxla restYmds + no checkout plant; ADR sync. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-02 | Clinic CLI-57 stay-seat no fake-40 / no qty sessionStorage (+ second-pass Əvəz et refuse): `staySeatMax` 0 until load; open wipes draft keys; soft checkout only if stay>0; one refuse gate incl. replace. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image `2fb0b0f` (PR #503). |
| 2026-12-02 | Clinic CLI-57 locked card + stays active: `lanePlusDisabled` = stay free only; − peels unpaid or rem/draft above kept; first paid + confirm once per code:regime (second-pass − after +). Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-02 | Clinic CLI-57 stay-seat checkout soft-slot sticky: soft +1 only while occupied ≤ tail (Naftalan extras spam). Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. |
| 2026-12-02 | Clinic CLI-57 stay-seat stepper double-dip: unsaved package + extras share free tail (`remainingStayAddsWithDraft`). Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image `ac95cad` (PR #502). |
| 2026-12-02 | Clinic CLI-27 capacity second-pass: SatAdmin Field `preset=count`; executive hides guest-eq when mode off; riskDriver messages. SHIPPED deepen; class unchanged (not new SHOW). Gate/Pilot/`clinic.yaml` untouched. Needs migrate + clinic (+ hotel) image. |
| 2026-12-02 | Clinic CLI-27 capacity tenant thresholds: SatAdmin `/admin/settings` knobs + Home executive remaining%/bookingAllowed (guest-eq secondary, mode default off). SHIPPED deepen; class unchanged (not new SHOW). Gate/Pilot/`clinic.yaml` untouched. Needs migrate `20261202120000` + clinic image. |
| 2026-12-02 | Clinic CLI-57 stay-seat tail (+ second-pass): stepper free days in tail (+ soft checkout ask); inclusive checkout−1; PROPOSED not occupying; openForm refuse free=0. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image `e70a812` (PR #501). |
| 2026-12-01 | Prod harden (no UI class change): HOT-06/HOT-CL-07 HEADLESS; clinic ops degrade; bank-dbo soft reload; wholesale/logistics az nav. CLI-23 stays **SCREEN**/API. Gate/Pilot/editions untouched. |
| 2026-12-01 | Clinic CLI-38 SA procedure journal: History on resource-matrix card + guest Plan + nurse info → `GET /api/procedures/:id/trace` (provenance / Saxla green-red / seating / lifecycle). Internal SA SCREEN deepen; not SHOW. Gate/Pilot/`clinic.yaml` untouched. |
| 2026-11-30 | Clinic CLI-38 home cabin (+ Approve reseat + second-pass): chip CatalogField both nurse-roster views; Təsdiqlə reseats STAFF+LOCATION pair; LOCATION-only pool. Stays **SCREEN** (already SHIPPED surface); not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging clinic image `f15f008` (PR #491). |
| 2026-11-30 | Clinic SatAdmin nav IA (+ second-pass): Catalogs / Facility&staff×4 / Rules / Templates / Platform; `?tab=` + active resolver. Stays **SCREEN** (CLI-37 chrome); not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. |
| 2026-11-30 | Clinic CLI-57/CLI-12 open-guest list filter chrome: Extra tickets dates always on; lab/diag unpaid→Extra tickets hint; shared filter order. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. |
| 2026-11-30 | Clinic CLI-57 after-Saxla board refresh: `refreshBoard` package+extras before parent onSaved; open clears stale paid/pending. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. |
| 2026-11-27 | Clinic CLI-57 after-Saxla honesty + miss audit + second-pass: no preserveGoals; gray=seated / blue=fact; audit full `misses[]`; EPISODE_SCOPE/gate i18n on Package + Extras; UAT §6b + holes ADR. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging clinic image `24196f4b` (PR #482). |
| 2026-11-27 | Clinic CLI-57 unpaid extras same-day orphans + second-pass: Plan hides unseated FIXED; Save lock; never-seated cancel hard-delete; abandoned mid-seat `PROPOSED` purge; due desk hides raw `PROPOSED`. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging clinic image `24196f4b` (PR #482). |
| 2026-11-26 | Clinic CLI-57 package+extras shared staySeatMax (+ second-pass): unified headcount; confirm first paid +; extras multi-line preflight; form/replace stay room. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging clinic image `24196f4b` (PR #482). |
| 2026-11-26 | Clinic CLI-57 regime/paid UI (+ second-pass): fingerprint; Cancel draft v2; paid badge; done ring; legend sync; paid shape/`regimeOf`; unpaid SCHEDULED repair. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. |
| 2026-11-25 | Clinic CLI-57 second-pass trash honesty: D6 unpaid + locked+unpaid trash. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs nest/image. |
| 2026-11-25 | Clinic CLI-57 FILL + unpaid trash: FILL modal + unpaid trash. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs nest/image. |
| 2026-11-24 | Clinic CLI-57 second-pass mark priority: same-day strongest stay mark; UAT §6b `MODAL_FULL`. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). |
| 2026-11-24 | Clinic CLI-57 assign chrome A–D: `MODAL_FULL`; flush stay+load; heat `%`; four stay marks. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). |
| 2026-11-24 | Clinic CLI-57/62 second-pass paid OPEN: redispatched drop; OPEN skips checkout-morning ask; staySeatMax fill-all + Saxla STAY_QTY. Stays **SCREEN**; AC-CLI-ASSIGN / AC-CLI-OPEN-ATTEND 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). |
| 2026-11-24 | Clinic CLI-57 second-pass outcome/heat: clear on open/close; miss focus id; extras load-cache invalidate. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). |
| 2026-11-24 | Clinic CLI-57 Saxla outcome panel (swap heat; reason+tip; quota returns) + procedure-load used/capacity %. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). |
| 2026-11-24 | Clinic CLI-57 paid OPEN + stay qty: Ödənilib needs `paidAt`; OPEN miss drops; Miqdar/Say/stepper staySeatMax. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). |
| 2026-11-24 | Clinic CLI-57/58 modal polish: FULL_FILL size; locale-only params; shared stayWindowDays + month names + one H-scroll; dirty/discard honesty. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). |
| 2026-11-24 | Clinic CLI-57/58 second-pass unified/XFER/load: Refresh bust bypassCache; empty-plan stay dayColumns; OPS procedure-load anyOf. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. |
| 2026-11-24 | Clinic CLI-57/58 unified stepper / XFER physio / load page (`/sanatorium/resources/load` sibling; 21d horizon). Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. |
| 2026-11-24 | Clinic CLI-57/58 second-pass: start→holes→Saxla queue; ExtrasAssignModal QUOTA toast; procedure-load AuthZ any-of. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. |
| 2026-11-24 | Clinic CLI-57/58 package card / package-first / holes / load heat: Paketdən·Əlavə; QUOTA_REMAINING; continue/fresh ask; procedure-load sibling page + assign modal. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. |
| 2026-11-23 | Clinic CLI-57/58 Nina-class Saxla outcome: ≤2 list toasts (green `N × name` / red `N × name — reason`); kit `pre-line`; `hitAttemptCap` ≠ Gediş; goal+fact circle; foreign-day streak break; draft clear+load; Saxla 20s. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-20 | Clinic CLI-57/58 seat budget second-pass: `hitAttemptCap` on series misses; cap/budget ≠ checkout-hold. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-20 | Clinic CLI-57/58 seat budget: horizon unpinned attempt cap + Saxla 12s/`deadlineMs` + `packageAssignMissBusy`. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-20 | Clinic CLI-57/58 pin jump abort: day-invariant pin miss + pin cabin jump; Saxla draft retain on network fail + `same_day` toast (extras catch too). Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-20 | Clinic CLI-58 stable rhythm: rhythm beats qty/stay end; recalc + `SERIES_RHYTHM` on illegal day move (i18n); unit matrix; UAT §2a. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-20 | Clinic CLI-12/25 own-blank: intake set/edit/clear modals (date on row); restore on clear when no other order; create blocked while blank. Stays SHIPPED deepen; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-19 | Clinic CLI-58 hard-series append streak: same-SKU kept + illegal filter (unit Irina-class); droplet repair. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. |
| 2026-11-19 | Clinic CLI-58 second-pass: Day series clinic defaults UI; sibling seat/recalc policy. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. |
| 2026-11-18 | Clinic CLI-58/57: Day series SatAdmin modal (multi+chips, mode/cap); Settings Baths chip removed; joint Saxla + fact-replan. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. |
| 2026-11-03 | HOT-BOOK-01/02 corp+medical second-pass: GroupBooking keep FO medical; package-switch clear; medical rate≠contract toast off. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-03 | HOT-UI-01 FO lists: party channel agency+company; company in `q`; in-house Res.ID copy. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-02 | HOT-BOOK-02 / HOT-CL-01 card UI: `FieldGroupBox`, Travel agent / Company, payer/Gross-Net chips, Müqavilə when AGENCY/COMPANY; `+`/plane `h-9` flush with inputs. Stays **SHOW** / SHIPPED. Kit 1px density + group-box (CLI-37). Gate/Pilot/edition unchanged. |
| 2026-11-02 | Kit `CatalogField` combobox dismiss (CLI-37): outside pointer/focus / Escape / clear closes portaled list. Cross-satellite SHOW/SHIPPED screens unchanged; Gate/Pilot/edition unchanged. |
| 2026-11-02 | HOT-UI-01 FO list polish: `/fo/reservations` children + departed strike + Res.ID copy; `/fo/in-house` live party. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-01 | HOT-CASH-01 paymentCategory pay + mid-stay Return category credit (folio + FO header). Cash/CL stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic CLI-64 patient assignment ledger `/reports/patient-assignments` **SCREEN** (print included). Not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic CLI-64 second-pass: print RBAC mapped; room filter options stable; empty visit lines ≠ inPackage. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic diagnostics↔package UX parity closeout: assignedStudies lock; modal accordion + Ödəniləcək; Paket/Diaqnostika red→blue scales. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic diagnostics second-pass closeout: studyBalances burns + Diaqnostika studyQuota merge + partial-save guard. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-02 | Clinic `/sanatorium` 1-click select / 2-click open Guest (CLI-13/37 SHIPPED deepen; CLI-54 still **SCREEN**). Gate/Pilot/edition unchanged. |
| 2026-11-02 | Clinic `/sanatorium` select/double-click second-pass closeout: UAT + DELIVERY synced; selected ring+bg. Stays SHIPPED deepen / CLI-54 **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic diagnostics Extra tickets second-pass: kind badge + cancel copy; lab/visit search by title; MIXED_PATIENT across kinds; board UI text no longer claims card Pay. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic paid diagnostics UX: package amountNet 0 + heal; Diagnostics modal master–detail no Pay; Extra tickets pay desk for labs/visits. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-02 | Clinic CLI-62/57 deepen: OPEN unseated day-anchor out of FIXED restGap; bath Saxla afternoon/next-day retry; package_assign audit startOn. CLI-57/62 stay **SCREEN**; AC-CLI-OPEN-ATTEND / AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. |
| 2026-11-02 | Clinic CLI-62/58 second-pass: OPEN day-anchor also out of overlap/compat rules; bath next-day also afternoon retry. Still **SCREEN**; Gate/Pilot/edition untouched. |
| 2026-11-02 | Clinic CLI-12/57: auto LAB analyses+diagnostics package stamp + studyBalances heal on assign GET (+ day-1 linkExisting; remaining quota). Diagnostics modal still **SCREEN**; not SHOW. Gate/Pilot/edition untouched. |
| 2026-11-01 | Clinic paid diagnostics from episode: Diagnostics tab prescribe+Pay; over-quota lab/visit is `LabOrder`/`Visit` (not procedure cheque). **Second-pass:** pay-gate on GET/publish/complete/blank/print; package unpaid list merges diagnostics. **UX polish + card UX:** kit `Field` time; editable visit draft; catalog kind label; card Pay/delete on unpaid. **Visit pay-gate:** complete/CPOE/diagnosis/Rx refuse unpaid (`VISIT_AWAITING_PAYMENT`). CLI-12 paid UI + CLI-57 stay **SCREEN**; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-31 | Clinic list nationality code, first doctor, hotel checkout (CLI-54 still **SCREEN**). Paid lab over quota is a cheque row only with a catalog price; in-quota lab stays a lab order (CLI-57 still **SCREEN**). Gate/Pilot/edition unchanged. |
| 2026-10-31 | Clinic CLI-57 massage line can name one masseur — still **SCREEN**; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-30 | Clinic #378/#379: package-assign save-ask (blue/gray) + extra-tickets room/name + today-forward + print/card `дд.мм.гггг` — CLI-57 still **SCREEN**; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-30 | Clinic second-pass closeout: Pay keeps OPEN day-bucket; arrival sort; home range i18n — CLI-57/62 still **SCREEN**; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-30 | Clinic package/OPEN/home/reports deepen: CLI-57/62 stay **SCREEN** (Saxla redispatch + OPEN extras day-bucket + modal №); `/sanatorium` arrival + home range + diagnoses Fəsil CatalogField under SHIPPED/SCREEN deepen — not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-29 | CLI-26 deepen closeout: `/sanatorium/resources` modal Check-in + nurse unpaid→Late; still under SHIPPED day-ops (not a new SHOW claim). Gate/Pilot/edition unchanged. |
| 2026-10-29 | CLI-62 closeout second-pass: still **SCREEN** (DnD/plan/SAME_DAY cabin refuses documented); UAT §11b open → not SHOW; Gate/Pilot/edition unchanged. |
| 2026-10-28 | CLI-62 open attendance + SAME_DAY + foresight **SCREEN**; UAT §11b open → not SHOW; AC-CLI-OPEN-ATTEND 🟡. Gate/Pilot/edition unchanged. |
| 2026-10-28 | CLI-61 / HOT-CASH-02 / HOT-NA-01: pending `revenueCode` Zod+heal; NA blank-pending fail (no `UNKNOWN`). CLI-61 **SCREEN**; HOT-CASH-02/NA SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-10-28 | CLI-61 / HOT-CASH-02: clinic walk-in+extras pending stamp `revenueCode`; hub refuses blank. CLI-61 stays **SCREEN**; HOT-CASH-02 SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-10-28 | HOT-NA-01/02 stop-step reservation refs + Open card on `/night-audit`. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-28 | HOT-CASH-02 pending receipt modal + shared `ensureOpenCashShift` (folio/pending). Cash/CL stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-28 | HK kit table/card shell tokens (`DATA_TABLE_SHELL` / `CARD_CONTAINER`) on secondary HK screens (+ consumption). HOT-HK-01…04/06 stay **SCREEN**/API. Not SHOW / not SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HK playbook/i18n: filter+grid+modal across discrepancy/closed/forecast/roster/rotation/minibar/consumption/stock; laundry money coerce. HOT-HK-01…06 stay **SCREEN**/API. Not SHOW / not SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HK second-pass: void IN_PLANT on laundry grids; express % on amount; stay linen edit-only. HOT-HK-03/05 stay **SCREEN**. Not SHOW / not SHIPPED. |
| 2026-10-27 | HK audit wave: soft sort+room#, checkout laundry void+retry, FO amount, stay linen, maids edit/unlink, discrepancy create. HOT-HK-* stay **SCREEN**. Not SHOW / not SHIPPED. |
| 2026-10-27 | HK sheet/rooms polish + laundry intake preview + checkout `LAUNDRY_OPEN` keeps dialog. HOT-HK-03 stays **SCREEN**. Not SHOW / not SHIPPED. |
| 2026-10-27 | HK sidebar groups (staff / minibar / guest services), secondary HK empty-state chrome, maids picker org-unit + position. HOT-HK-* stay **SCREEN**. Not SHOW / not SHIPPED. |
| 2026-10-27 | HOT-HK-03 stays **SCREEN**. Archive dates are read-only; PDF is the open date and floor. Not SHOW / not SHIPPED. Hotel SHOW rollup unchanged. |
| 2026-10-27 | HOT-FO-04 stays **SCREEN**. Card save, Elektra, and an OTA modify move the slice plan from the first open night. No new screen. AC-HOT-AMEND stays 🟡. Hotel SHOW rollup unchanged. |
| 2026-10-27 | HOT-AG-01 second-pass terminal allotments read-only — stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HOT-AG-01 contracts UI honesty (icon actions, explicit party type, Cancel/Expire) — stays **SHOW** / SHIPPED. Open debts SC-REST/DEP/REL. Hotel SHOW rollup / Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-CASH-01 folio polish shipped #368/#369 + staging Otaq/Tibbi paket + PKG desc cleanup — Cash/CL stays **SHOW**; HOT-FOLIO-DESK API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-CASH-01 folio polish second-pass (Bu sətri ödə GUEST-only; PKG Təsvir i18n) — Cash/CL stays **SHOW**; HOT-FOLIO-DESK API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-CASH-01 folio UI polish (drop Sətir; Debit\|Credit wash; Bu sətri ödə; EraMenu portal; short labels) — Cash/CL stays **SHOW**; HOT-FOLIO-DESK API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-REV-01 SatAdmin master-data `allowManualCharge`/`allowManualPayment` toggles (second-pass); HOT-CASH-01 Extra charge/pay flag gates — Cash/CL **SHOW**; HOT-FOLIO-DESK / HOT-REV-01 API/SCREEN. Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-CASH-01 Debit\|Credit ledger + stay-wide lodging Accept payment; HOT-REV-01 Nafta v2 catalog/remap scripts — Cash/CL stays **SHOW**; HOT-FOLIO-DESK / HOT-REV-01 remain API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-27 | HOT-CASH-01/04 ledger signs + open-debt payment gate (card folio) — Cash/CL stays **SHOW**; HOT-FOLIO-DESK remains API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-27 | HOT-CL-01 room payer / gross-net **SHOW** (card strip); HOT-AG-01 contracts at `/distribution/contracts` **SHOW**. Hotel SHOW rollup / Gate / Pilot / edition unchanged. |
| 2026-11-01 | CP-SA-CONSOLE-01 vendor console `platform.era-365.online` **SCREEN** (parallel to `app` `/super-admin/*`); dual shell until cutover. Not SHOW / not SHIPPED. Platform PRM UI/Demo/Pilot/edition unchanged. |
| 2026-11-05 | CP-STRUCTURE-01 / CP-HOME-01 owner hierarchical Structure UX + Home summary + second-pass (token/label/create) — stay **SCREEN** / not SHOW. Lab signoff + UAT-SMOKE UI rows. Platform PRM sell unchanged (`mvp`). |
| 2026-11-03 | Control Home wave + acceptance closeout: Structure + home org + 7d grace + billing line dims + app `/super-admin` → platform redirect; Comms Hub stub; second-pass launch suspend + late-month workforce enable. CP-HOME/STRUCTURE API/SCREEN; CP-COMMS NONE stub. Not SHOW / not SHIPPED. Platform PRM unchanged (`mvp`). |
| 2026-11-05 | CP-CHANNELS spine: links on retail/finance/ops sats + guest/revenue gates. Still **SCREEN** / not SHOW. PRM sell unchanged. |
| 2026-11-05 | CP-CHANNELS second-pass: sibling money gates + connect sync + edition AUTH_ONLY. Still **SCREEN** / not SHOW. |
| 2026-11-03 | CP-CHANNELS-01 **SCREEN** (SA Channels + hotel/clinic `/admin/links` + bridge gates; F&B ops hide on channel off). Invoice tree SCREEN deepen. Not SHOW. PRM sell unchanged. |
| 2026-11-03 | CP-CHANNELS polish: `ChannelEdgeCard` + F&B `/admin/links`; Sprint deferred `S-CHANNELS-*` / `S-COMMS-HUB`. Still **SCREEN** / not SHOW. |
| 2026-11-05 | CP-CHANNELS harden SCREEN deepen; CP-COMMS-01 → SCREEN shell (list+compose local drafts). Not SHOW. |
| 2026-11-06 | CP-CHANNELS card UX (kind/flow + peer groups); CP-COMMS-01 → SCREEN server inbox + recipients. Not SHOW / not SHIPPED. |
| 2026-11-06 | CLI-32 diagnostic-catalog: create defaults Modality by Növ; edit save keeps Modality (`formRef` on service/modality/category/analyte); droplet `LAB-GLU`→LAB. SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-11-07 | CLI-51 per-block modes + fractional/weekly quotas (still **SCREEN** / not SHOW). AC-CLI-SAN-QUOTA 🟡. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-51 DAILY_RATE wizard + SatAdmin deepen (still **SCREEN** / not SHOW). AC-CLI-SAN-QUOTA 🟡. Gate/Pilot/edition unchanged. |
| 2026-11-07 | CLI-62 matrix queue label larger; full counts on the first cabin only. Still **SCREEN** / not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-62/34 second-pass: OPEN-first on episode summary + card `mergeDays`; ADR print forms synced. CLI-62 **SCREEN**; CLI-34 SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-34 lab blank omits empty/dash/echo rows + renumbers. SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-11-13 | Nurse tablet: guest name last line, header battery, PIN `0000`, OTA `versionCode` 4. Still not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-13 | Nurse tablet kiosk harden (HyperOS caption hide, lock-task chrome) + OTA `versionCode` 3 on `tablet-apps/nurse`. Still not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-12 | Nurse tablet update files are served from the orchestrator. Not a new SHOW class. Gate/Pilot/edition unchanged. |
| 2026-11-11 | Nurse tablet `apps/clinic-nurse-app` is the same CLI-26 board on Android. Not a new SHOW class until a device UAT. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-62 OPEN-first day sort (plan/print/nurse). Still **SCREEN** / not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-57 failed Saxla: plan no longer lists unseated package drafts. Still **SCREEN** / not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-57 day-1 package night / template-missing error toasts. Still **SCREEN** / not SHOW. Hotel FO nights debt open. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-57 extra-tickets: only `OPEN` episodes (checked-out hidden every scope). Extra tickets stay **SHOW**; CLI-57 **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CP-CHANNELS thin-spot: hotel OpsShell links + legacy i18n. Still **SCREEN** / not SHOW. PRM sell unchanged. |
| 2026-11-06 | CP-CHANNELS second-pass money preflights (retail/clinic siblings). Still **SCREEN** / not SHOW. PRM sell unchanged. |
| 2026-11-06 | Sat peer-links parity: mesh links + retail POS edition UI + Comms IN_APP user-scope. CP-CHANNELS/CP-COMMS stay **SCREEN** / not SHOW. PRM sell unchanged. |
| 2026-11-03 | CP-CHANNELS second-pass i18n on ChannelEdgeCard + invoice sat labels. Still **SCREEN** / not SHOW. |
| 2026-10-26 | HOT-FO-04 stays **SCREEN**. Saving dates clamps the room-plan bar to the header checkout. No new screen. AC-HOT-AMEND stays 🟡. Hotel SHOW rollup unchanged. |
| 2026-10-26 | HOT-HK-03 floor sheet + `/hk/rooms` **SCREEN** (shared cleanliness pill). UAT §34 open. Not SHOW / not SHIPPED. Hotel SHOW rollup unchanged. |
| 2026-10-25 | HOT-FO-04 stay amendment **SCREEN** (card, chessboard, room plan). In-house door clash is today (Asia/Baku) through checkout. HOT-FO-03 suggestions use that window. Both stay API. AC-HOT-AMEND stays 🟡. Gate, Pilot, and edition unchanged. |
| 2026-10-30 | CP-WF-JOB-01 job architecture **SCREEN** (`/job-architecture`, `/org-chart` + positions/employments/hr-settings/org-structure deepen); COVERAGE Status=API; AC-CP-WF-JOB 🟡 out of BE rollup. Not SHOW / not SHIPPED. Gate / Pilot / edition unchanged. |
| 2026-09-30 | CP-WF-FIT-01 fitness files **SCREEN** (employments + floor); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-30 | CP-WF-SELF-01 employee cabinet **SCREEN** (`/workspace/me` + requests); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-30 | FIN-HR-MIN-01 CP minutes → payroll premiums **SCREEN** (existing `/payroll` slip); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-30 | CP-WF-MIN-01 minute buckets **SCREEN** (read-only timesheet line); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-30 | CP-WF-FLOOR-01 live floor **SCREEN** (`/workspace/workforce/floor`); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-24 | CP-WF-MIG-01 migration wizard **SCREEN** (`/workspace/workforce/migration`); COVERAGE Status=API. Class stays **SCREEN** (not SHOW / not SHIPPED). |
| 2026-09-24 | CP-WF-ROSTER-01 brigades transfer + history **SCREEN** (`/workspace/workforce/shifts/brigades`); dated membership API landed. Class stays **SCREEN** (not SHOW / not SHIPPED). |
| 2026-10-23 | DH-POL-01 SuperAdmin `/super-admin/reference` and FC-REF-01 `/settings/reference-data` **SCREEN** (UAT open, not SHOW, not SHIPPED). Data Hub process stays HEADLESS. AC-DH-POL Scaffold 🟡. Edition `mvp`, `pilot_ready: false`. |
| 2026-09-23 | Platform Workforce lists: EraListWorkspace/EraDataGrid fill + empty row; ModalShell footer stripe removed; roster vs timesheet copy. Class stays **SCREEN** (not SHOW / not SHIPPED). |
| 2026-09-21 | Platform Workforce UI hygiene: nested shifts/attendance SCREENs; employments server q; modals for import/bulk/materialize; Status=API (not SHOW / not SHIPPED). |
| 2026-10-04 | RET-RBAC-01, CRM-RBAC-01, WS-RBAC-01, AS-RBAC-01, CN-RBAC-01, LOG-RBAC-01 Variant A access matrix `/admin/access` **SCREEN** (not SHOW); AC-*-RBAC out of BE rollup; UAT open. |
| 2026-09-20 | BANK-RBAC-01 Bank Variant A ops matrix **SCREEN** (not SHOW); AC-BNK-RBAC out of BE rollup. |
| 2026-09-18 | FIN-RBAC-01 Finance Wave 5 CP grant doors **SCREEN** (not SHOW); AC-FIN-RBAC out of BE rollup. |
| 2026-09-18 | P2 density: FIN-EMAS / roster / orders / group dual-VÖEN copy+preview stay **SCREEN** (not SHIPPED); Demo/Pilot unchanged. |
| 2026-09-18 | P1 operator gaps: FIN-EMAS-01 / CP-WF-ATT-01 / CP-WF-SEC audit stay **SCREEN** (not SHIPPED); queue/attendance/audit label polish; group→Finance handoff. Demo/Pilot unchanged. |
| 2026-09-17 | Platform CP-WF-ATT-01 attendance FaceID **SCREEN** (`/workspace/workforce/attendance`); COVERAGE Status=API until field tablet UAT. |
| 2026-09-07 | Platform public IA: guest `/` hub + `/satellites/[slug]` + `/pricing` catalog/meters (SCREEN marketing, not SHOW). |
| 2026-10-29 | HOT-AG-COMM-01…04 agency commission hub **SCREEN** (`/distribution/agency-commission`); out of Hotel SHOW until Demo/TE; Gate/Pilot unchanged. |
| 2026-10-28 | HOT-CL-06 restored on COVERAGE_MATRIX (folio-only honesty); UI class SHOW unchanged; no Gate/Pilot/edition move. |
| 2026-09-07 | HOT-CL-06 + HOT-AGP-04 statement SHOW; company CL SHIPPED with line statement. |
| 2026-09-07 | HOT-CL-06 company CL moved to own `/front-cash/company-ledger` (Opera IA split from agency-ledger tabs). |
| 2026-08-30 | Clinic Nafta card wave SCREEN: intake checklist (`PKG-NAFTA-INTAKE`), physio empty-catalog/Solyuks, Baku `#23` clock — UAT open; not SHOW / not GA. |
| 2026-08-23 | HOT-TOUR-01 guest tours SHIPPED as SCREEN (`/tours` + `/fleet`); still out of Hotel SHOW rollup. |
| 2026-08-27 | HOT-06 outbox drain + clinic `/reception/extra-tickets` SCREEN (dual-run). Hotel write remains HEADLESS (extension). Reverse folio ADR accepted. |
| 2026-08-28 | SaaS Wave 6: HOT-06 lab — SuperAdmin EW policy + clinic Issue-ticket **SHOW**; extension SPA Insert still HEADLESS; not SHIPPED. |
| 2026-08-28 | SaaS Wave 7: Placement lab hop CI (SHARED→DEDICATED advance); CP-PLACE SCREEN; AC-CP-TOPO still 🟡. |
| 2026-08-22 | HOT-HK-01…05 Nafta HK deepen SCREEN (policy + needed-by); UAT §34 not signed. |
| 2026-08-20 | Clinic patient card: ICD-10 after contraindications (CLI-39 SCREEN); contraindications collapsed by default. |
| 2026-08-19 | D6 modal CRUD closeout: Logistics `/trips` create flow moved into `ModalShell`; all thin-industry PARTIAL CRUD rows cleared to SCREEN. |
| 2026-08-19 | D5 modal CRUD closeout: Wholesale import-orders create flow moved into `ModalShell`; UI class to SCREEN. |
| 2026-08-19 | D4 modal CRUD closeout: Construction `/projects` create and `/projects/[id]` subcontractor claim moved to modal flows; UI class to SCREEN. |
| 2026-08-19 | D3 modal CRUD closeout: CRM create-lead and admin import now run via `ModalShell`; UI class to SCREEN, WA vendor unchanged. |
| 2026-08-19 | D2 modal CRUD closeout: Retail admin replenishment table + supplier-match modal/i18n now SCREEN; Demo/Pilot unchanged. |
| 2026-08-19 | D1 modal CRUD closeout: F&B admin (`/admin/menu`, `/admin/tables`, `/admin/settings`, `/admin/daily-menu`) and Auto admin/ops (`/admin/settings`, `/appointments`, `/work-orders`) now SCREEN; Demo/Pilot unchanged. |
| 2026-08-19 | HOT-RPT-01/02 Management Reports W1–W3 SCREEN (out of Hotel SHOW rollup); email cron HEADLESS. |
| 2026-08-20 | HOT-AGP-01/02/03 Agency portal + FO inbox SCREEN (out of Hotel SHOW rollup); AC-HOT-AGP 🟡. |
| 2026-08-18 | Waves A–C: OPEN + Placement screens (NONE→SCREEN); HOT-06 + BANK-REF HEADLESS; MDM re-audit (CRM Done, others no person SoR); Finance/Platform UAT UI lists added — Demo unchanged. |
| 2026-08-18 | Board created. Snapshot from COVERAGE + Product-Readiness + OPEN/TOPO honesty. LOCAL_UAT MDM Missing on thin satellites marked confirm. |
