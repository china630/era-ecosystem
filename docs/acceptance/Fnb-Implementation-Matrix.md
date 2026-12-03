# F&B — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Fnb-Product-Readiness-Matrix.md`](./Fnb-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**BE deepen (2026-08-17):** Negative-path suites landed — `__tests__/fnb-pos-negative.spec.ts`, `fnb-inv-negative.spec.ts`, `fnb-labor-negative.spec.ts`.

**Closeout (2026-12-03 Stage1 residual close):** split modes + undo/long-press move, modifier CSV + portions, Garson/PrintJob, PWA+catalog cache, CRM phone shell, password `clock-session`, X print + e-Qaimə stub; hotel PAID closed-actions. Still **AC-FNB-STAGE1 🟡** (UAT unsigned). Prior deepen closeout stands. No Scaffold ✅ / Pilot. Gate/edition unchanged. `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 native handlers):** Public Nest handlers invoke the async wrapper. Health proof is `HealthController` in `__tests__/api-health.spec.ts`. Generated health route stays deleted. No new Scaffold ✅. Pilot field stays [ ]. Gate/edition unchanged. `fnb.yaml` untouched.

**Civil date labels (2026-10-30, controls 2026-10-31):** Buffet plan and forecast dates render `дд.мм.гггг` via `bakuDateDisplay`. Forecast, admin, page chrome, daily menu, and the calendar use kit `DatePicker`. Request bodies stay `YYYY-MM-DD`. No Scaffold ✅ / Pilot change.

---

## AC rollup

| AC ID | Intent (PRD) | Scaffold | Pilot-ready | Proof | Notes / COVERAGE |
|-------|--------------|----------|-------------|-------|------------------|
| AC-FNB-POS | POS floor + courses / KDS | ✅ | [ ] | `__tests__/fnb-pos-negative.spec.ts` | Negative: module gate 403; CLOSED ticket; hotel-folio pay block. **2026-11-06** LOCAL_CASHIER / Z-close assert `REVENUE_EVENT` before mutate (Platform AC-CP-CHANNELS second-pass) — does **not** reopen Scaffold ✅ |
| AC-FNB-INV | Recipe depletion / stock events | ✅ | [ ] | `__tests__/fnb-inv-negative.spec.ts` | Negative: stock off unless enabled; VOID lines excluded |
| AC-FNB-LABOR | Labor roster / PIN clock | ✅ | [ ] | `__tests__/fnb-labor-negative.spec.ts` | Negative: module gate; invalid PIN hash. **FNB-CEDVEL-01** weekly cədvəl is a separate SCREEN/API capability — does **not** reopen this Scaffold ✅ |
| AC-FNB-CEDVEL | Weekly staff cədvəl (WEEK_PERSON) | 🟡 | [ ] | ADR hotel-department-duty-schedules; `/admin/cedvel` (before Settings); COVERAGE FNB-CEDVEL-01; `fnb-rbac`; `__tests__/fnb-cedvel-catalog.spec.ts`; UAT-SMOKE FNB-CEDVEL-01 | **Out of BE rollup.** Click-cell + copy week; P2002-safe binding/week; settings collapsed; UAT open — max 🟡; PIN StaffRoster unchanged |
| AC-FNB-RBAC | Configurable role×permission matrix + custom roles (Variant A) | 🟡 | [ ] | `fnb-rbac` + `entity-matrix` + page inventory + role-name grep + staff-provision unknown; ADR fnb-domain-permissions-and-rbac; `/admin/access` entity grid, catalog v7 | **Out of BE rollup** until field UAT; do not flip Scaffold ✅ without Pilot evidence |
| AC-FNB-AUD | Mutation audit Layer A (HTTP belt) + Layer B enrich | 🟡 | [ ] | ADR era-mutation-audit-standard; FNB-AUD-01; kit belt + `/admin/audit`; CI fail-closed; Wave B PAY/DISCOUNT/ROOM_CHARGE/DEFER_HUB + PosShift; Wave E compound `(organizationId, createdAt)` | **Out of Scaffold BE rollup.** Belt + SCREEN + Layer B money/shift + Wave E index landed; UAT open — max 🟡; hash-chain deferred. Does not darken BE ✅. |
| AC-FNB-STAGE1 | Stage 1 full web (fiscal route, multi-tender, EXTERNAL card, hub fiscal mirror, day-close) | 🟡 | [ ] | prompt v4; FNB-STAGE1-01; `__tests__/fiscal-route.spec.ts` + `fiscal-close-routes` + `external-card-no-bank-auth` + `closed-check-payment-actions`; hotel `settlement-pending-pay`; UAT-FNB-STAGE1 | **Out of Scaffold BE rollup.** Residual close landed (split/touch/PWA/Garson/portions/CRM/labor); UAT unsigned — **no Scaffold ✅**. Does not reopen AC-FNB-POS ✅ |

**Topology note (out of BE rollup):** F&B tenant roots carry `organizationId` + kit filter (CP-TENANT-01 API). Wave 3: login/SSO JWT org + `enterSatelliteTenant` + ops `requestOrganizationId()`. SHARED F&B pool still not an AC this edition — see Fnb-Acceptance-System.

**Edition / wave rollup (BE only)** = worst(Scaffold of in-scope ACs except AC-FNB-RBAC / AC-FNB-AUD / AC-FNB-CEDVEL / AC-FNB-STAGE1) → **✅**.  
Do not call this table «product readiness».

AC-FNB-RBAC is 🟡 (Variant A shipped; field UAT open) and stays **out of Scaffold BE rollup**.
AC-FNB-AUD is 🟡 (belt + `/admin/audit` SCREEN + Wave B money/shift Layer B + Wave E compound index; UAT open; hash-chain deferred) and stays **out of Scaffold BE rollup**.
AC-FNB-CEDVEL is 🟡 (WEEK_PERSON `/admin/cedvel`; UAT open) and stays **out of Scaffold BE rollup**.
AC-FNB-STAGE1 is 🟡 (Stage1 v4 API/SCREEN; residual engineering closed; UAT open) and stays **out of Scaffold BE rollup**.

### Residual register

| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| Pilot lab / field | UAT signoff / customer | Out of BE plan | Owned by UI/lab plan |
| AC-FNB-STAGE1 | Signed UAT-FNB-STAGE1 + applied migrations; live CRM / e-Qaimə S2S / hotel kit fiscal deepen | Out of BE rollup | API/SCREEN until signoff; see `era-fnb-pos/doc/FNB-STAGE1-TODO.md` |
| (no TENANT AC) | SHARED F&B pool | Out of BE rollup | Wave 3 request tenant code; topology note only — not an AC this edition |
| AC-FNB-RBAC | Field UAT / SHOW | Out of BE rollup | SCREEN until signoff |
| (no AC) | Edition / hall preset / hotel mode split + owner upgrade (FNB-09 / FNB-10) | Out of BE rollup | API: unit tests `fnb-rbac.spec.ts` (edition resolve, preset clamp, metered kitchen; `hotelMode=false` on `fnb` stays `fnb`), orch `fnb-edition.service.spec.ts` + `kafe-foundation.spec.ts`; UAT step open |
| (no AC) | Nafta hall till (FNB-HALL-01) | Out of BE rollup | `hallMode`, limit/ikram/move grants, fired-line void grant, two slip copies (day number, last 8, precheck, floor room charge), manager journal colors, X + handover. No PRD AC. UAT FB-HALL-01 unsigned — **no Scaffold ✅**. Open: ikram vs house-use, void-closed binding, Naftani a-la-carte |
| (no AC) | Outlet capabilities + Elektra gate (FNB-09 deepen) | Out of BE rollup | Caps/shape on Outlet; `/select-outlet`; kill invent `RESTAURANT` (rename→NAFTANI when twin missing); Settings DELETE; nav `when` caps; negative: `OUTLET_RETIRED` / `OUTLET_NO_TILL` (shift/ticket/terminal). Staging Nafta: RESTAURANT→NAFTANI applied 2026-10-29. **No Scaffold ✅** — UAT FB-OUTLET-01 open. ADR fnb-outlet-capabilities-and-gate |
| (no AC) | Buffet Planner module (FNB-BUFFET-01) | Out of BE rollup | API/SCREEN only — **no Scaffold ✅** (no PRD AC row; UAT FB-5 unsigned; FIN-INV-SCOPE-01 open). Proof: route map + waste math + list aggregates + submodule deny in `__tests__/fnb-buffet-planner.spec.ts`; spawn factor `__tests__/fnb-buffet-production-factor.spec.ts`; playbook pass (PageHeader.actions, composition modal, nav collapse) · ADR fnb-buffet-planner |
| (no AC) | Buffet cost attribution (FNB-BUFFET-COST-01) | Out of BE rollup | Waves 1–6 + Phase A–D + chef-ready + playbook + Hotel/HR S2S peer fix — **no Scaffold ✅** (no PRD AC; punchlist/UAT open — not Pilot). Proof: hybrid-handoff + Settings Finance URL only · `__tests__/fnb-pms-bridge-url.spec.ts` · `__tests__/fnb-buffet-hr-workforce-org.spec.ts` · UAT/punchlist unsigned · SSOT [fnb-buffet-chef-ready-backlog.md](../adr/fnb-buffet-chef-ready-backlog.md) (C3 won't-do; C8 = future RBAC). Do not sell |
| AC-FNB-AUD | UAT for `/admin/audit` | Out of BE rollup | Wave B PAY/PosShift Layer B + Wave E compound index landed 2026-10-29; hash-chain deferred; FNB-AUD-01 API until UAT |

### Negative-path proof index

| Suite | AC |
|-------|----|
| `era-fnb-pos/__tests__/fnb-pos-negative.spec.ts` | AC-FNB-POS |
| `era-fnb-pos/__tests__/fiscal-route.spec.ts` | AC-FNB-STAGE1 |
| `era-fnb-pos/__tests__/fiscal-close-routes.spec.ts` | AC-FNB-STAGE1 |
| `era-fnb-pos/__tests__/external-card-no-bank-auth.spec.ts` | AC-FNB-STAGE1 |
| `era-fnb-pos/__tests__/closed-check-payment-actions.spec.ts` | AC-FNB-STAGE1 |
| `era-hotel-pms/__tests__/settlement-pending-pay.spec.ts` | AC-FNB-STAGE1 / HOT-CASH-02 F6.H |
| `era-fnb-pos/__tests__/fnb-inv-negative.spec.ts` | AC-FNB-INV |
| `era-fnb-pos/__tests__/fnb-labor-negative.spec.ts` | AC-FNB-LABOR |
| `era-fnb-pos/__tests__/fnb-rbac.spec.ts` | AC-FNB-RBAC |
| `era-fnb-pos/__tests__/fnb-page-route-inventory.spec.ts` | AC-FNB-RBAC |
| `era-fnb-pos/__tests__/fnb-rbac-role-name-grep.spec.ts` | AC-FNB-RBAC |
| `era-fnb-pos/__tests__/staff-provision.spec.ts` | AC-FNB-RBAC (unknown role) |
| `era-fnb-pos/__tests__/fnb-buffet-planner.spec.ts` | FNB-BUFFET-01 (capability; out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-production-factor.spec.ts` | FNB-BUFFET-01 spawn factor math (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-hybrid-handoff.spec.ts` | FNB-BUFFET-COST-01 Phase A handoff + chef-ready staff/COGS (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-finance-unit-cogs.spec.ts` | FNB-BUFFET-COST-01 chef-ready A1 Finance unit COGS map (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-forecast-pack.spec.ts` | FNB-BUFFET-COST-01 Wave 6 + Phase B band/SKU guards (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-comp-attribution.spec.ts` | FNB-BUFFET-COST-01 Wave 4 (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-cost-settings.spec.ts` | FNB-BUFFET-COST-01 Wave 1 (out of AC rollup) |
| `era-finance-core/apps/api/__tests__/buffet-food-cost-run.math.spec.ts` | FNB-BUFFET-COST-01 Wave 5 (out of AC rollup) |
| `era-finance-core/apps/api/__tests__/outlet-budget-run.math.spec.ts` | FNB-BUFFET-COST-01 Wave 6 (out of AC rollup) |
