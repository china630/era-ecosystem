<!-- moved from era-finance-core/.cursor/rules/era-finance-core-module-map.mdc on 2026-12-06; body preserved, links normalized -->


# era-finance-core module map

**Acceptance SSOT:** [Finance-Acceptance-System](../acceptance/Finance-Acceptance-System.md) · [Product-Readiness](../acceptance/Finance-Product-Readiness-Matrix.md) · [Implementation-Matrix](../acceptance/Finance-Implementation-Matrix.md)

## Accounting / GL

| Route | API |
|-------|-----|
| `/accounting/books` | `GET/POST /api/accounting/books`, `GET /api/accounting/books/slots`, `GET /api/accounting/books/:id`; slot-gated extra books; TEMPLATE / EMPTY / NAS_CLONE CoA strategies; optional statutory translation DRAFT; header book selector via `ledger-context` (`ledgerType` + `accountingBookId` alias) |
| `/accounting/chart` | NAS/IFRS CoA; `GET /api/accounts?ledgerType=`; NAS import; analytical subaccount `POST /api/accounts/nas-subaccounts` (dot, immediate parent only: `601.04.001` under `601.04`, not under `601`); a group account with children is rejected at posting; P&L and the trial-balance profit proxy sum a root with its dotted subaccounts; `POST /api/accounts/ifrs-provision`, `POST /api/accounts/ifrs`; ops `POST /api/accounts/ifrs-mirror` |
| `/accounting/ledger-mappings` | Versioned arbitrary book-pair LedgerMappingSet UI/API; source-book fan-out to every PUBLISHED target, per-set outcomes, soft/strict policy; NAS_TO_IFRS primary/fallback compatibility |
| `/accounting/adjustments` | Manual journals; `ledgerType` NAS\|IFRS (P1) |
| `/accounting/mapping` | redirect → ledger-mappings |
| `/accounting/ifrs-mapping` | redirect → ledger-mappings |
| `/accounting/posting-roles` | `GET/PATCH /api/accounting/posting-roles` |
| `/accounting/adjustments` | Manual voucher: `GET/POST /api/accounting/manual-adjustments`, `GET …/:id`, `GET …/:id/pdf`, `POST …/preview`, `POST …/:id/reverse`, `GET …/templates`; basis links + PDF + reverse — ADR [finance-manual-adjusting-journal.md](../adr/finance-manual-adjusting-journal.md) wave 3 |
| `/sales/invoices` (ViewInvoiceModal) | `POST /api/invoices/:id/credit-adjustment` — internal remaining credit (wave 2–3 VAT split REVENUE); overpayment CTA → adjustments; extra attributes JSONB (not GL); Print → `/print/invoice/:id` |
| `/sales/invoices` (register) | `GET /api/invoices` whitelist `status`/`dueFrom`/`dueTo`/`sortKey`/`sortDir`; `GET/POST/PATCH/DELETE /api/saved-list-views` — ADR extensibility W2 saved views (not SQL) |
| `/settings/reference-data` | `GET /api/reference-manual/mode`, `GET /api/reference-manual/fx-template.xlsx`, `POST /api/reference-manual/{fx,banks,calendar,hs}` — org Excel copy; mode comes from runtime-config |
| `/settings/extra-fields` | `GET/POST/PATCH /api/extra-fields`, `PUT /api/extra-fields/values/FINANCE_INVOICE/:id` — ADR [extensibility-forms-print-reports](../adr/extensibility-forms-print-reports.md) W1 |
| `/settings/print-placeholders` | Read-only whitelist catalog for `FINANCE_INVOICE_COMMERCIAL` — ADR extensibility W3 |
| `/settings/organization` | `GET/PATCH /api/organization/settings`; logo upload rejected. Legal address/phone/director/logo → `ORG_PROFILE_MOVED_TO_CONTROL_PLANE` (CP-ORG-PROFILE-01). Primary bank CRUD publishes orch `bankLine` via S2S `PATCH …/profile-bank-line` |
| `/settings/migration` | Migration machine v2: `GET /api/migration/status` (draft kinds as kebab slugs); `GET /api/migration/templates/:kind.xlsx`; `POST /api/migration/uploads/:kind` (`api:migration.upload`); `POST /api/migration/workforce/pull`; `POST /api/migration/validate` → `{ ok, issues, trial000 }`; `POST /api/migration/assemble` (`api:migration.assemble`). Legacy `POST /api/migration/opening-balances/*` → **410**. Dual zone Upload then Assemble via tech `000`. ADR [finance-migration-machine](../adr/finance-migration-machine.md). |
| `/print/invoice/:id` | `GET /api/invoices/:id/print-snapshot`, `GET /api/invoices/:id/print-html` — commercial invoice vendor HTML (not fiscal) |
| `/contracts`, `/contracts/[id]` | `GET/POST/PATCH /api/contracts`, amendments `POST …/:id/amendments`, `POST …/amendments/:id/activate`; SOV line editor (add/edit/reorder); ModalShell amendment create + activate confirm; playbook SCREEN (FIN-CON-01) |
| `/pay-applications`, `/pay-applications/[id]` | list + detail; create ModalShell (period DatePicker, SOV lines); lifecycle submit→approve→post; SKU `contract_payapp_ks` lock/empty (FIN-PAYAPP-01) |
| `/gov-budget` | `GET/POST /api/gov-budget/years`, `POST /api/gov-budget/commitments/reserve` (soft/hard); `BudgetYear.mode` GOV\|MANAGEMENT; SKU `gov_budget_pro` OR `mgmt_budget_pro` / TIER_3; commercial deepen AC 🟡 — ADR finance-commercial-budget-execution |
| `/print/ks2/[id]`, `/print/ks3/[id]` | `GET /api/pay-applications/:id/print-html?kind=ks2\|ks3` — frozen snapshot on APPROVED; imprint + reprint messaging (FIN-KS-01) |
| `/procurement/protocols` | list/create + detail; bid counterparty ENTITY_REF; open/award/cancel; draft contract link after award; SKU `procurement_tenders_pro` empty (FIN-TENDER-01) |
| `/fixed-assets` | lifecycle journal ref → adjustments; `?asset=` deep link (wave 3) |
| `/reporting/journal` | `GET /api/reporting/general-ledger` (read-only) |
| `/reporting/tax-export` | `GET /api/reporting/simplified-tax-watch?period=YYYY-MM` — simplified watcher (no posting). `GET /api/admin/tax-schemes` — published scheme versions. Org regime, guest-price flag, and e-qaimə day-close checkbox: `PATCH /api/organization/settings` `taxRegime`, `pricesIncludeTax`, `requireEqaimeForDayClose`. Manual number: `POST /api/invoices/:id/eqaime/link` (no gateway). Hotel asks `GET /api/internal/v1/qaime-day-close?date=YYYY-MM-DD` |
| `/reporting/fact-queue` | `GET /api/reporting/fact-queue?period=YYYY-MM`, `POST /api/reporting/fact-queue/classify`. `POST /api/reporting/close-period` and `PATCH /api/organization/settings/period-lock` refuse while the queue is not empty. A manual journal does not clear a row. A cash order already linked to an invoice payment is not in the queue. |
| `/purchases` | `GET /api/inventory/purchase-invoices` includes `provisionalVatStatus`. `POST /api/inventory/purchase` with empty `taxDocumentRef` posts the whole purchase to expense and does not post inventory or input VAT. `POST /api/inventory/purchase/:id/tax-document` moves goods to inventory and credits input VAT against output VAT. It does not move cash. |
| `/reporting/tax-export` scheme period | `POST /api/reporting/scheme-period/apply` reads the simplified-tax watcher and the saved export amount. It recalculates `GENERATED`/`UPLOADED` in place and drafts an amendment for `CONFIRMED_BY_TAX`. The caller does not send the two amounts. `POST /api/reporting/scheme-period/amendments/:id/sent` marks the draft sent and does not call the tax gateway. `POST /api/reporting/close-period` and `PATCH /api/organization/settings/period-lock` refuse the next month while a draft is unsent (`TAX_AMENDMENT_UNSENT`), separate from `FACT_QUEUE_NONEMPTY`. `POST /api/admin/tax-schemes/package` upserts the same statutory row for SaaS and on-prem. |
| `/reporting/compare-books` | `GET /api/reporting/compare-books?bookA=&bookB=&dateFrom=&dateTo=`; book-scoped trial-balance comparison |
| `/audit-hub/reconciliation` | `GET /api/audit-hub/reconciliation/nas-ifrs`; compatibility route comparing default ops book with every ACTIVE non-ops book for presence and debit parity |
| `/expenses/quick` | `POST /api/accounting/quick-expense` (fixed 731/101) |
| `/reporting/hotel-day-documents` | `GET /api/reporting/hotel-day-documents` (rejected rows plus package lines), `POST /api/reporting/hotel-day-documents/:id/post` (`api:ledger.post`). Rejected hotel night-audit document; posting uses the same `hotel-na:{date}` |
| Integration (hotel commission AP) | Event `SATELLITE_HOTEL_AGENCY_COMMISSION_PAYABLE` → `AgencyCommissionPayableSnapshot`; `POST /api/purchases/.../pay` optional `hotelCommissionBatchId` → hotel `commission-paid`; `POST /api/integration/hotel-commission-offset` → hotel `commission-offset-applied`. Counterparty: `GET …/agency-commission-payable-snapshots` (batch id for pay). ADR hotel-agency-commission-payable |
| `/inventory/buffet-food-cost` | `GET\|POST /api/inventory/buffet-food-cost-run` — HYBRID FOOD (Wave 5); `GET\|POST /api/inventory/outlet-budget-run` + `PATCH /api/inventory/outlet-budget-plan` — non-FOOD plan/fact CHEMICAL/CONSUMABLE/TABLEWARE/INVENTORY_GT (Wave 6). Handoff query (Phase A): autofill + auto-run. Phase C: kit Field form, handoff strip, bucket cards + ISSUES_ONLY banner, Non-FOOD Field plan grid, i18n en/az/ru; Advanced JSON collapsed. Warehouses settings: `CatalogField` costClass + FOOD filter + `#warehouses`. Lab seed: `packages/database` `npm run db:seed:buffet-demo`. UAT open/unsigned — not SHOW |
| `/admin/audit` | `GET /api/admin/audit` (ledger-read; filters `entityType`/`entityId`/`action`/`dateFrom`/`dateTo`/`userId` + page; Baku day bounds); UI Wave D: kit `CatalogField` entityType + `EraListFilterBar` + `DatePicker`, Reset→`HTTP_MUTATION`. `POST /api/admin/audit/integrity-check`, `POST /api/admin/audit/verify-chain`. Org mutation journal — ADR era-mutation-audit-standard |
| `/admin/links` | `GET/PATCH /api/integration/channels` → CP internal channels; inbound ACCEPTOR disable for REVENUE_EVENT spine (CP-CHANNELS-01) |
| `/admin/security-audit` | `GET /api/admin/security-audit` (**OWNER** only; org-scoped; filters `entityType`/`userId`/`dateFrom`/`dateTo`; Wave D UI: kit `CatalogField` + `EraListFilterBar` + `DatePicker`). Not SuperAdmin `GET /api/admin/platform-audit-logs` |
| `/admin/security-blocks` | SuperAdmin: `GET /api/admin/security-blocks`, `GET/POST …/:organizationId`, `POST …/diagnose|reseal|lift`. HARD_BLOCK_PLATFORM diagnose → reseal → lift. ADR finance-audit-chain-serialization |

Roles for posting: Post/Approve = `api:ledger.post` (CP JWT grants via Nest `PermissionsGuard` + web `can()` — ADR [finance-domain-permissions-and-rbac](../adr/finance-domain-permissions-and-rbac.md)). Matrix UI = Orchestrator `/settings/access` (no Finance local access matrix). `AuditorMutationGuard` locked belt on donor `AUDITOR`. USER / packages without `api:ledger.post` cannot post journal vouchers.

## AuthZ / RBAC (Wave 5)

| Surface | Notes |
|---------|--------|
| Nest door | `PermissionsGuard` + `@Permissions(...)` / policy helpers on `api:*` / `admin:*` / `screen:*` from `@era/contracts` |
| Web door | `apps/web/lib/role-utils.ts` `can(...keys)` |
| Catalog | Shared `CP_PERMISSION` (+ one-release legacy bare-code dual-read) |
| Matrix UI | **Not in Finance** — Orchestrator `/settings/access` |
| UAT | `doc/UAT-SMOKE.md` § FIN-RBAC-01 deny paths (SCREEN, not SHOW); § FIN-TCC Phase 0–3 staff-only (not Pilot) |

## Trade credit (Phase 0–2 domain API)

ADR: [finance-trade-credit-control.md](../adr/finance-trade-credit-control.md), [finance-trade-credit-factor-lead.md](../adr/finance-trade-credit-factor-lead.md). SKUs `trade_credit_control` + optional `trade_credit_factor_lead`. Domain API + staff UI (`/crm/trade-credit`, counterparty facility section with А–Г + Deep check) + Wholesale confirm consume + buyer SSO cabinet (`/buyer` PWA).

| Route / surface | API |
|-----------------|-----|
| Counterparties (staff) | `GET/PUT /api/counterparties/:id/trade-credit` — staff view includes A–D policy fields |
| Enrichment (staff) | `GET/POST /api/counterparties/:id/trade-credit/enrichment` — finance-only; meter `TRADE_CREDIT_ENRICH`; soft ceiling disables Deep check |
| Facilities (staff) | `GET /api/trade-credit/facilities?policyGroup=` — staff-safe list (effective group) |
| Grants (staff) | `POST /api/trade-credit/grants`, `POST /api/trade-credit/grants/:id/void`, `GET /api/trade-credit/grants` |
| Policy (staff) | `GET/PUT /api/trade-credit/policy` (Phase 3 knobs: `limitK`, `trialLimitAzn`, haircuts, `enrichTtlDays`, `restoreProposalEnabled`, …); `POST .../policy/pin`, `accept-raise`, `reject-raise`, `restore-after-block`, `reclassify` |
| Limit decisions (staff) | `GET /api/trade-credit/limit-decisions` — Accept/Reject feedback + 30d DPD follow-up (finance-only) |
| Buyer invite (staff) | `POST /api/counterparties/:id/trade-credit/invite` → Orch `/buyer-portal/invite` (VÖEN required) |
| Buyer SSO | `POST /api/auth/buyer-sso/exchange` on Nest; web rewrites `/api/*` there; cookie `era_buyer_session` |
| Buyer cabinet API | `GET /api/buyer/trade-credit` (+ `factorLeadEnabled`); `POST .../grants`; `GET .../grants/:id`; `GET .../invoices`; `POST .../invoices/:id/pay-link`; `GET/PUT .../notify-prefs`; `POST .../factor-leads` — **no** `policyGroup` |
| Internal consume | `POST /api/internal/v1/trade-credit/grants/consume` (service token) |
| Meter stub | `TradeCreditMeterService.snapshotBilledBuyers` — soft `TRADE_CREDIT_BUYER` overage; enrich soft `TRADE_CREDIT_ENRICH` |

Mutate roles: OWNER / ADMIN / ACCOUNTANT. SKU off → **402** `TRADE_CREDIT_REQUIRED`. Do not expose A–D on sales or buyer APIs.

## HR / workforce (Finance mirror)

| Route | API |
|-------|-----|
| `/employees` | `GET/POST/PATCH/DELETE /api/hr/employees`, `POST …/:id/convert-to-fin`, bulk-contract-salary; S2S panel `GET /api/hr/emas/s2s-status` (`s2sConfigured` = `ERA_EMAS_S2S_ENABLED` ∧ `EMAS_SUBMIT_URL`) |
| `/hr/emas-queue` | `GET /api/hr/emas/queue`, mark submitted, CSV export; Wave 7 manual portal path |
| `/hr/mgmt-labor-delta` | `GET/POST /api/hr/mgmt-labor-delta?year=&month=` — OWNER/ADMIN/DIRECTOR; MGMT JE only (not pay/XML) |
| `/hr/timesheet` | Finance-master grid when `platform_workforce` is off. When CP is master (`platform_workforce` or TIER_3): sidebar item hidden; direct URL keeps month picker + banner/link to Workspace timesheets (no empty status line). CP approve mirrors optional `minutes` into `TimesheetEntry`; wave 11 DRAFT payroll prices those columns (`FIN-HR-MIN-01`) |

| `/payroll` | payroll runs; contract salary 0 banner; wave 11 CP minute premiums (`OVERTIME`/`NIGHT`/`HOLIDAY`/`REST`/`UNPAID_TIME`) when minute columns present |
| S2S CP migration | `GET /internal/v1/workforce/employees/by-cp-employment`; `POST /internal/v1/workforce/employees/opening` (service token, `hr_full`) — salary / internalRate / inverted vacation opening |
