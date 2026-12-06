# Finance — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Finance-Product-Readiness-Matrix.md`](./Finance-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**Closeout (2026-12-06 finance SSO client IP):** `loginWithPassword` sends `x-era-client-ip` only with the service token. Negative: `control-plane.client.login-ip.spec.ts` (header absent when the token is unset). No Finance AC row — not a new Scaffold ✅. Does **not** reopen AC-FIN-CFG. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-01 Finance i18n runtime+packaging):** AZ-first lazy RU/EN; generated az/ru/en; `i18n:parity` in build. Prior same-day: leaf parity + AZ leftovers + hardcode→`t()`. Does **not** reopen any Finance Scaffold ✅ / 🟡. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-29 first-org SSO):** `provisionFromControlPlane` always uses/provisions `claims.organizationId` (unit: `provision-from-control-plane.spec.ts`). No oldest-org fallback. Does **not** reopen any Finance Scaffold ✅. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-20 commercial budget second-pass):** CP toggle `mgmt_budget_pro` + Sidebar/i18n + `hardGate` `@IsBoolean`. AC-FIN-BUDGET-COMM stays 🟡 **out of W6 BE rollup**. No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**Closeout (2026-11-20 commercial budget MVP):** AC-FIN-BUDGET-COMM 🟡 **out of W6 BE rollup** (`mgmt_budget_pro`; MANAGEMENT mode; reserve; `/gov-budget` UI). No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**Closeout (2026-11-20 commercial budget debt):** AC-FIN-BUDGET-COMM 🟡 **out of W6 BE rollup** (ADR + OPEN-TASKS FIN-BUDGET-COMM-01; COVERAGE Doc only). No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**Closeout (2026-11-20 estimate SOV seed second-pass):** orch `isSatelliteEvent` gate fixed so estimate/change-request reach Finance; SOV supersede `deleteMany`. AC-FIN-CON stays 🟡 out of BE rollup. No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**Closeout (2026-11-20 estimate SOV seed):** `seedSovFromEstimatePackage` + decision unit `estimate-sov-seed.spec.ts`. AC-FIN-CON stays 🟡 out of BE rollup. No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**BE deepen (2026-08-17):** Green Scaffold BE Wave 6 — `__tests__/fin-*-negative.spec.ts` (GL/ARAP/INV/EVT/CFG/HR/TAX/FA).

**Org payment methods SoR moved (2026-11-05):** `PUT …/organization/tenders` returns 410; tender catalog lives on orch (CP-PAY-METHODS-01). Finance only reads payment method codes on money documents. Does **not** reopen any Finance Scaffold ✅; Pilot unchanged.

**Civil date labels (2026-10-30, controls 2026-10-31):** Document, due, payroll, asset, customs, banking, and audit dates on ops screens render `дд.мм.гггг` via `bakuDateDisplay`. Native date fields now use the finance calendar with a `дд.мм.гггг` button; the home revenue axis is `дд.мм`. Values stay `YYYY-MM-DD`. Closed periods stay selectable on those fields. No Scaffold ✅ / Pilot change.

---

## AC rollup

| AC ID | Intent (PRD) | Scaffold | Pilot-ready | Proof | Notes / COVERAGE |
|-------|--------------|----------|-------------|-------|------------------|
| AC-FIN-GL | GL / NAS / journal posting | ✅ | [ ] | `__tests__/fin-gl-negative.spec.ts` | Negative: unbalanced journal; closed period; lockedPeriodUntil; **manual voucher**: short reason; USER denied; foreign counterparty; **AR template without CP**. Catalog: Q-01 commercial kassa **221** / bank **223** (not NAS-GOV 101); `PostingRole` maps per kind |
| AC-FIN-ARAP | AR/AP invoices + payment/netting | ✅ | [ ] | `__tests__/fin-arap-negative.spec.ts` | Negative: foreign counterparty netting; over-max net; overpay refuse; **credit-adjustment**: amount > remaining; PAID/CANCELLED; short reason; **REVENUE VAT 601/545/211**; EXPENSE no 545. **2026-10-27:** hotel `sourceFolioId` allocate + bank match → `HotelPaymentCallbackOutbox` / peer URL (HOT-CL-07) — does not reopen Scaffold; Pilot open. **2026-12-01:** hotel payment callback crons wrap `skipTenantFilter` then per-org ALS — HEADLESS deepen; does not reopen Scaffold |
| AC-FIN-INV | Inventory + stock/GL atomicity | ✅ | [ ] | `__tests__/fin-inv-negative.spec.ts` | Negative: stock+GL rollback when journal fails inside `$transaction` |
| AC-FIN-HR | HR payroll depth + MDM person read-through | ✅ | [ ] | `__tests__/fin-hr-negative.spec.ts`; `emas-wave7.spec.ts`; `payroll-minute-premiums.spec.ts` | Negative: USER denied payroll finance (OWNER/ACCOUNTANT only). UI depth still 🟡 in Readiness. **Step 5:** Employee name SoR = MDM parts. **Evrostar wave 7:** `emasMode` + PENDING_MANUAL queue (`FIN-EMAS-01` = STUB) — [evrostar-wave-7.md](../runbooks/evrostar-wave-7.md). **Wave 11:** CP minute buckets → premiums (`FIN-HR-MIN-01` = API) — [evrostar-wave-11.md](../runbooks/evrostar-wave-11.md). **P1:** TRANSFER enqueue + Excel→queue markSubmitted + terminate CTA→CP — Demo/Pilot unchanged |
| AC-FIN-TAX | Tax / Goskomstat statforms | ✅ | [ ] | `__tests__/fin-tax-negative.spec.ts` | Negative: invalid VÖEN length on taxpayer lookup |
| AC-FIN-TAX-SCHEME | Dated scheme + simplified-tax watcher | 🟡 | [ ] | `simplified-tax-watch.spec.ts` | Negative: pre-2026 card is not 6%; cash/bank are not ×0.5; unmarked card is neither; e-qaimə share over 30% marks prices and posts nothing. **Out of W6 BE rollup.** COVERAGE FIN-TAX-SCHEME-01 = API, not SHIPPED. Does **not** extend AC-FIN-TAX. |
| AC-FIN-EQAIME-DAY | Night audit stays open without an e-qaimə number | 🟡 | [ ] | `qaime-day-close.spec.ts`; hotel `qaime-day-close-gate.spec.ts` | Negative: rule off does not block; registered invoice without a number blocks; a blank number blocks; population invoice does not; a manual number does not block and is not sent again; link does not submit and S2S off stays 503. Check-day stops with the same rule. **Out of W6 BE rollup.** COVERAGE FIN-EQAIME-DAY-01 = API, not SHIPPED. Does **not** extend AC-FIN-TAX or repaint FIN-EQAIME-01. |
| AC-FIN-FACT-QUEUE | Month close stays open while money has no meaning | 🟡 | [ ] | `fact-queue.spec.ts` | Negative: unmatched bank blocks close; a chosen meaning does not; posted cash without a meaning blocks; a cash order already tied to a payment does not; a manual journal does not clear the row; an open-month posting is still allowed; a founder is not a supplier and a supplier is not a loan until confirmed. The period-lock date uses the same refusal. **Out of W6 BE rollup.** COVERAGE FIN-FACT-QUEUE-01 = API, not SHIPPED. Does **not** extend AC-FIN-GL. |
| AC-FIN-PROVISIONAL-VAT | Provisional 18% and a filed-period amendment | 🟡 | [ ] | `provisional-vat.spec.ts` | Negative: no document posts the whole purchase to expense, not inventory or input VAT; a linked document moves goods to inventory and the tax against output VAT with no cash; the invoice rate list is the scheme percent only and a line sent as exempt is refused; the recalc reads the scheme and the saved export amount; an equal amount stays unchanged; `GENERATED` is recalculated in place; `CONFIRMED_BY_TAX` keeps the old amount and drafts the difference; a non-retroactive higher tax does not raise the filed figure; `closePeriod` and the period-lock date refuse until the draft is marked sent. **Out of W6 BE rollup.** COVERAGE FIN-PROVISIONAL-VAT-01 = API, not SHIPPED. Specs not executed. Does **not** extend AC-FIN-TAX. |
| AC-FIN-FA | Fixed + intangible assets | ✅ | [ ] | `__tests__/fin-fa-negative.spec.ts` | Negative: dispose refuses already DISPOSED asset; **DONATION** acquire without note ≥10 |
| AC-FIN-EVT | Satellite event ingress → accounting dispatch | ✅ | [ ] | `__tests__/fin-evt-negative.spec.ts` | Negative: InternalServiceTokenGuard 401 without/wrong Bearer; fail-closed in production |
| AC-FIN-CFG | Desired-state SSO / service tokens from orchestrator (no compose folklore) | ✅ | [ ] | `__tests__/fin-cfg-negative.spec.ts` | Negative: runtime-config without Bearer → 401; short `ssoSharedSecret` rejected by DTO. **2026-11-26:** `placementFreeze` is on the DTO in `dev` `f51cf7c`. The droplet image still rejects it until that SHA is deployed. The 401 and short-SSO negatives still hold. Does not reopen Scaffold ✅. Pilot stays [ ] |
| AC-FIN-GAAP | Multi-GAAP NAS→IFRS + AccountingBook Waves A–C engineering slice + Wave D ops freeze/delta eng | 🟡 | [ ] | integrity + per-book + CF specs; multi-target mirror and Audit Hub specs; `accounting-book.spec.ts`; `compare-books.spec.ts`; `wave5-ops-mgmt.spec.ts`; `wave5-mgmt-delta.spec.ts`; UAT-SMOKE FIN-GAAP/FIN-BOOK | PARTIAL until UAT. Wave **D** eng in Wave 5 (ops freeze + MgmtLaborDelta) — COVERAGE FIN-BOOK-MGMT-01 = API not SHIPPED. Multi-target PUBLISHED-set fan-out, per-book idempotency/outcomes, and default-ops vs ACTIVE non-ops Audit Hub presence/debit parity are covered; remaining report/close edges and Lab RT remain. [ADR AccountingBook](../adr/finance-accounting-book.md) + [evrostar-wave-5.md](../runbooks/evrostar-wave-5.md). |
| AC-FIN-TCC | Trade credit lock + policy + Phase 2–3 eng | 🟡 | [ ] | `trade-credit.service.spec.ts`; classifier/limit/policy/leak/phase2 specs; wholesale `ws-credit-negative.spec.ts`; orch `buyer-portal-negative.spec.ts` | Phase 0–3 eng (incl. WC suggested limit). Negatives: SKU 402; no policyGroup/suggestedLimit/proposedKind buyer/wholesale; pin D; enrich optional D; factor SKU gate; WC never auto-apply. COVERAGE FIN-TCC-01..05 API. **Not** Scaffold ✅ until Lab RT. ADR finance-trade-credit-control + finance-trade-credit-factor-lead |
| AC-FIN-EXT | Invoice extra fields (SaaS core, not СКД) | 🟡 | [ ] | `test/extra-fields/extra-fields.service.spec.ts`; kit `extra-attributes.test.ts` | W1: registry + JSONB on Invoice; unknown key 400; not GL. **Out of W6 BE rollup.** ADR extensibility-forms-print-reports |
| AC-FIN-VIEW | Invoice register saved views (SaaS core, not СКД) | 🟡 | [ ] | `test/saved-list-views/saved-list-views.service.spec.ts`; kit `saved-list-view.test.ts` | W2: whitelist columns/filters/sort; no JSONB extra filters; not SQL. ADR extensibility-forms-print-reports |
| AC-FIN-PRINT | Commercial invoice print snapshot (SaaS core, not fiscal) | 🟡 | [ ] | `test/invoices/invoice-print-snapshot.spec.ts`; kit `print-snapshot.test.ts` | W3: flat placeholders + one lines loop; vendor HTML; not KO-1/e-qaimə. ADR extensibility-forms-print-reports |
| AC-FIN-RBAC | Finance consumes CP JWT grants (`api:*` / `admin:*` / `screen:*`) | 🟡 | [ ] | UAT-SMOKE § FIN-RBAC-01; ADR finance-domain-permissions-and-rbac; `rbac-bridge-sprint.spec.ts` (auditor belt) | **Out of BE rollup.** Door = `PermissionsGuard` keys (Post/Approve = `api:ledger.post`). No Finance matrix UI. SCREEN until field UAT — not SHOW/GA. Do **not** flip AC-FIN-GL. |
| AC-FIN-REF | Org Excel copy of FX, banks, calendar, HS | 🟡 | [ ] | `reference-manual.controller.ts`; COVERAGE FC-REF-01 | **Out of W6 BE rollup.** Uploads require `admin:org.settings`. No negative spec for a bad workbook. Reads cover FX spot/range/convert and calendar day/range/business days. Home FX uses hub `fallback=previous` (Excel workbook: same previous day only when that flag is set). Does not write the hub. SCREEN until UAT. Do **not** flip AC-FIN-GL or the finance BE ✅ rollup. |
| AC-FIN-DAY | Hotel day document v2: article VAT, leaf post, `601.*` rollup, uncosted qty | 🟡 | [ ] | ADR hotel-revenue-code-resolution; HOT-REV-01 | **Out of W6 BE rollup.** No negative spec (group account, zero average, house-use qty). Reports already on screen. Does **not** flip AC-FIN-GL, AC-FIN-EVT, or the finance BE ✅ rollup. |
| AC-FIN-AUD | Mutation audit Layer A align to ecosystem standard (deny-list naming / shared redaction) | 🟡 | [ ] | Finance TZ §9 / §11.1; `AuditMutationInterceptor`; FIN-AUD-01; `/admin/audit` + OWNER `/admin/security-audit`; `mutation-audit-exempt.spec.ts` + `data-masking.service.spec.ts`; `admin-security-audit.controller.spec.ts` (OWNER door) | **Out of W6 BE rollup.** Live Finance belt COVERAGE **SHIPPED** (FIN-AUD-01). Wave C kit-align + Wave D journal UI on `/admin/audit` and OWNER `/admin/security-audit` (`CatalogField`/`EraListFilterBar`/kit `DatePicker`) 2026-10-29. Residual = fuller AuthZ negatives for Scaffold ✅ (Evidence bar). Does not darken BE ✅ or reopen AC-FIN-GL. ADR era-mutation-audit-standard. |
| AC-FIN-MIG | Migration machine: templates, draft staging, validate + assemble, workforce pull | ✅ | [ ] | TZ §12.7 / PRD §4.1.3; ADR finance-migration-machine; `/settings/migration`; `migration-machine-authz/validate/keys.spec.ts`; `migration-machine-gone.e2e-spec.ts` (410); UAT-SMOKE FIN-MIG-01 + `reports/finance-mig-uat-signoff.md` | Scaffold ✅ (PRD + negatives). Pilot `[ ]`. **Out of W6 BE rollup** (field UAT open) — does not darken Finance BE ✅. Does **not** flip AC-FIN-GL / AC-FIN-INV / AC-FIN-HR. |
| AC-FIN-CON | Construction commercial spine: ContractAmendment + SOV + change-request draft + estimate SOV seed | 🟡 | [ ] | `contract-amendment.spec.ts` + `estimate-sov-seed.spec.ts`; FIN-CON-01; `/contracts/[id]` SOV editor + amendment ModalShell | **Out of W6 BE rollup.** Negatives: source duplicate; activate below committed; SOV seed skip manual/idempotent. playbook SCREEN; not SHIPPED. Does **not** flip AC-FIN-GL / AC-FIN-ARAP. |
| AC-FIN-PAYAPP | PayApplication + retention + journal post | 🟡 | [ ] | `contract-amendment.spec.ts` retention math; FIN-PAYAPP-01; SKU `contract_payapp_ks` | **Out of W6 BE rollup.** Over-SOV refuse; playbook SCREEN `/pay-applications` + `/[id]` lifecycle. |
| AC-FIN-KS | KS-2 / KS-3 print snapshots | 🟡 | [ ] | print-html builders; FIN-KS-01; `/print/ks2|ks3/[id]` + detail imprint | **Out of W6 BE rollup.** Frozen on APPROVED; not fiscal. |
| AC-FIN-TENDER | Tender open/award/cancel → draft Contract | 🟡 | [ ] | `tender-award.spec.ts`; FIN-TENDER-01; SKU `procurement_tenders_pro` | **Out of W6 BE rollup.** Double-award / no-bids refuse; ENTITY_REF bids + entitlement empty. |
| AC-FIN-BUDGET-COMM | Commercial management budget + execution trace (COMMERCIAL; deepen §4.16) | 🟡 | [ ] | `gov-budget-ledger.spec.ts` reserve cases; COVERAGE FIN-BUDGET-COMM-01 | **Out of W6 BE rollup.** `BudgetYear.mode=MANAGEMENT`; SKU `mgmt_budget_pro`; soft/hard reserve; `/gov-budget` UI; UAT open — not Scaffold ✅. Does **not** flip AC-FIN-GL. |

**Edition / wave rollup (BE only)** = worst(Scaffold of in-scope ACs) → **✅**.  
**AC-FIN-RBAC, AC-FIN-REF, AC-FIN-DAY, AC-FIN-TAX-SCHEME, AC-FIN-EQAIME-DAY, AC-FIN-FACT-QUEUE, AC-FIN-PROVISIONAL-VAT, AC-FIN-AUD, AC-FIN-MIG, AC-FIN-CON, AC-FIN-PAYAPP, AC-FIN-KS, AC-FIN-TENDER, and AC-FIN-BUDGET-COMM are out of Scaffold BE rollup** (field Pilot open, SCREEN residuals, API-only watchers, or doc debt) — they do not darken BE ✅ and do not flip AC-FIN-GL or AC-FIN-TAX. AC-FIN-MIG is Scaffold ✅ but still excluded from the W6 BE rollup until Pilot lab.  
**Direct bank sync (2026-10-31):** default `off`. Not a new AC row and not Scaffold ✅. Does not change the BE rollup.
**Org access keys (2026-11-10):** PASHA / ABB / Birbank reads take the org secret from the platform (`BANK_*`). Missing key is 503 and does not call the bank. ƏMAS submit uses `GOV_EMAS` when the gateway URL is set. ASAN ID is read from `GOV_ETAXES` (settings value remains a fallback; the settings form no longer writes it). Not Scaffold ✅. Not Pilot. Does not change the BE rollup.  
**Taxpayer and signature stubs (2026-10-31):** `settings.tax.taxLookupMock` and `signatureGatewayMock` default off. FIN-ASAN-01 stays API/STUB. Not Scaffold ✅. Does not change the BE rollup.  
**Audit hash writer (2026-10-31):** VAT threshold `THRESHOLD_HIT` uses `AuditService`. AC-FIN-AUD stays 🟡. Not Scaffold ✅. Does not change the BE rollup.  
**Audit chain ops (2026-12-01):** advisory-lock append + aggregated bank failure audit; SuperAdmin `/admin/security-blocks` diagnose/reseal/lift; `OrganizationSecurityIncident`. FIN-AUD-02 API until UAT-SMOKE. ADR finance-audit-chain-serialization. Does not flip AC-FIN-AUD Scaffold or BE rollup.  
**Close prompt (2026-10-31):** earliest unclosed past month. Not a new AC row and not Scaffold ✅. Does not change the BE rollup.  
**Hotel day documents (2026-10-31):** list is `/reporting/hotel-day-documents`, not inventory. The row opens the package lines (revenue, sku, payments, deposits). Quantity purpose is labeled. A rejection notifies the owner and the accountant. The same reason does not notify again. Not a new AC row and not Scaffold ✅. FIN-02 stays HEADLESS. Does not change the BE rollup.  
**Sidebar UI debt polish (2026-11-01):** PageHeader/Badge/CatalogField/modal/table tokens on Home→Reports. Residual PARTIAL tail closed same day (cash CatalogField, report DATA_TABLE, tax/vat/profit-tax MODAL). Not a new AC row and not Scaffold ✅. Does not change the BE rollup or Pilot-ready.  
Do not call this table «product readiness».

**SaaS Wave 3 (audit only):** Finance already request-tenants via Nest `TenantContextInterceptor` + membership ALS from JWT. Wave 3 did **not** port kit `enterSatelliteTenant`. No silent process-bind stamps via kit in production paths.
### Residual register

| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| AC-FIN-BUDGET-COMM | Field UAT + deeper payment/PO auto-reserve | Out of BE rollup | API / SCREEN |
| Pilot lab / field | UAT signoff / customer | Out of BE plan | Owned by UI/lab plan |
| UI / Demo depth | Payroll / FA surfaces | Out of BE plan | Product-Readiness UI 🟡 · Demo ❌ |
| AC-FIN-RBAC | Field UAT deny paths + SHOW claim | Code | Out of BE rollup (🟡 SCREEN) |
| AC-FIN-TAX-SCHEME | No UAT; a guest hotel card payment and a card deposit refund with no company VÖEN are tagged; a company card, bank transfer, and cash stay unmarked; watcher does not post | Code | Out of BE rollup (🟡 API) |
| AC-FIN-EQAIME-DAY | No UAT; does not enable S2S; clinic and F&B have no night-audit gate | Code | Out of BE rollup (🟡 API) |
| AC-FIN-FACT-QUEUE | No UAT; does not block open-month posting; clinic and hotel night audit are not this gate | Code | Out of BE rollup (🟡 API) |
| AC-FIN-PROVISIONAL-VAT | No UAT; no cash refund; no live amendment send; does not extend AC-FIN-TAX | Code | Out of BE rollup (🟡 API) |
| AC-FIN-AUD | Fuller AuthZ negatives for Scaffold ✅ (ledger-read non-owner mutation OK / security-audit 403; non-superadmin OWNER) | Code | Out of BE rollup (🟡); Wave C kit-align + Wave D both-journal UI landed 2026-10-29; OWNER door unit landed; FIN-AUD-01 COVERAGE stays SHIPPED; paths `/admin/audit` + OWNER `/admin/security-audit` |
| AC-FIN-MIG | Pilot lab / field signoff | Out of BE plan | Scaffold ✅ + SHIPPED; Pilot `[ ]`; out of W6 BE rollup until field |

### Negative-path proof index

| Suite | AC |
|-------|----|
| `era-finance-core/apps/api/__tests__/fin-gl-negative.spec.ts` | AC-FIN-GL |
| `era-finance-core/apps/api/__tests__/fin-arap-negative.spec.ts` | AC-FIN-ARAP |
| `era-finance-core/apps/api/__tests__/fin-inv-negative.spec.ts` | AC-FIN-INV |
| `era-finance-core/apps/api/__tests__/fin-evt-negative.spec.ts` | AC-FIN-EVT |
| `era-finance-core/apps/api/__tests__/fin-cfg-negative.spec.ts` | AC-FIN-CFG |
| `era-finance-core/apps/api/__tests__/fin-hr-negative.spec.ts` | AC-FIN-HR |
| `era-finance-core/apps/api/__tests__/fin-tax-negative.spec.ts` | AC-FIN-TAX |
| `era-finance-core/apps/api/src/reporting/simplified-tax-watch.spec.ts` | AC-FIN-TAX-SCHEME (out of BE rollup) |
| `era-finance-core/apps/api/src/invoices/qaime-day-close.spec.ts` | AC-FIN-EQAIME-DAY (out of BE rollup) |
| `era-finance-core/apps/api/src/reporting/fact-queue.spec.ts` | AC-FIN-FACT-QUEUE (out of BE rollup) |
| `era-finance-core/apps/api/src/reporting/provisional-vat.spec.ts` | AC-FIN-PROVISIONAL-VAT (out of BE rollup) |
| `era-hotel-pms/__tests__/qaime-day-close-gate.spec.ts` | AC-FIN-EQAIME-DAY (out of BE rollup) |
| `era-finance-core/apps/api/__tests__/fin-fa-negative.spec.ts` | AC-FIN-FA |
| `era-finance-core/apps/api/test/rbac/rbac-bridge-sprint.spec.ts` | AC-FIN-RBAC (auditor belt) |
| `era-finance-core/apps/api/test/migration/opening-balances-finance.e2e-spec.ts` | AC-FIN-MIG (legacy 410) |
| `era-finance-core/apps/api/test/migration/migration-machine-gone.e2e-spec.ts` | AC-FIN-MIG (410) |
| `era-finance-core/apps/api/__tests__/migration-machine-authz.spec.ts` | AC-FIN-MIG |
| `era-finance-core/apps/api/__tests__/migration-machine-validate.spec.ts` | AC-FIN-MIG |
| `era-finance-core/apps/api/__tests__/migration-machine-keys.spec.ts` | AC-FIN-MIG |
| `era-finance-core/apps/api/test/trade-credit/trade-credit.service.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-classifier.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-limit.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-policy.apply.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-policy-leak.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-phase2.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/extra-fields/extra-fields.service.spec.ts` | AC-FIN-EXT |
| `era-finance-core/apps/api/test/saved-list-views/saved-list-views.service.spec.ts` | AC-FIN-VIEW |
| `era-finance-core/apps/api/test/invoices/invoice-print-snapshot.spec.ts` | AC-FIN-PRINT |
| `era-finance-core/apps/api/src/audit/mutation-audit-exempt.spec.ts` | AC-FIN-AUD (kit deny-list; out of BE rollup) |
| `era-finance-core/apps/api/test/privacy/data-masking.service.spec.ts` | AC-FIN-AUD (kit `isAuditPiiKey` + Finance extras; out of BE rollup) |
| `era-finance-core/apps/api/src/admin/admin-security-audit.controller.spec.ts` | AC-FIN-AUD (OWNER door; out of BE rollup) |
