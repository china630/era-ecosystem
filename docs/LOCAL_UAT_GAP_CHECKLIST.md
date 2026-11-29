# Local UAT — gap checklist (launcher, auth, super-admin, holding, UI, MDM)

Living checklist for **«потыкать систему на локалке»**: what exists today vs product target.  
Not a delivery % score — use [`READINESS_MATRIX.md`](./READINESS_MATRIX.md) for API levels.

**Last updated:** 2026-11-29

**Last verified:** 2026-11-29 — first-org SHARED multi-tenant (empty launcher, Connect pool URL, Finance SSO org = CP UUID); see [ADR platform-trial-hierarchy](./adr/platform-trial-hierarchy.md) · [INTEGRATION_SSO_EVENTS.md](./INTEGRATION_SSO_EVENTS.md).

### First-org smoke (ERA-365 style)

1. Register new email → create org (new VÖEN) → `/workspace` shows **no** satellite cards (Add only; Workforce hub may offer Enable).
2. **Add → Connect Finance** (and optionally CRM). Platform `/orgs/:id/connections` should show pool Base URLs without hand-typing (SHARED).
3. Open Finance → company name = **your** org (not Autosanatorium/Nafta). If previously glued to demo: remove bad Finance membership, reconnect.
4. Open CRM → SSO into `crm.*` (not `/industry/crm` landing).
5. Sync button / Connect `synced:false` means bind targets missing — fix pool URL env / system_config, not hand-type per org on SHARED.

**Related:** [SETUP_AND_RUN.md](./SETUP_AND_RUN.md) · [CONTROL_PLANE_ARCHITECTURE.md](./CONTROL_PLANE_ARCHITECTURE.md) · [SATELLITE_DOCUMENTATION.md](./SATELLITE_DOCUMENTATION.md) · [INTEGRATION_SSO_EVENTS.md](./INTEGRATION_SSO_EVENTS.md) (SP8 hybrid RBAC)

---

## Legend

| Symbol | Meaning |
|--------|---------|
| **Done** | Usable on localhost for manual UAT |
| **Partial** | Exists but incomplete vs target (gaps listed) |
| **Missing** | Not implemented |
| **N/A** | By architecture — not required on this app |

Columns: **Fin** · **Orch** · **Hot** · **FB** · **Ret** · **Log** · **Con** · **CRM** · **Auto** · **Cli** · **Who**

---

## 1. Platform entry & modules (launcher)

**Product model (SP9 + workspace launcher ADR):** одна **главная точка входа** — **Orchestrator web** (`:3000`). После входа пользователь попадает в **рабочую область активной org** (`/workspace`), а не в маркетплейс с waitlist на недоступных модулях.

| Layer | What it is | Launcher host? |
|-------|------------|----------------|
| **Platform entry** | Orch web — login, org hub, workspace, billing snapshot | **Yes** (only) |
| **Finance module** | Data plane (GL, AR, holding, NAS) — tile on `/workspace` | Opened from workspace (handoff) or deep link |
| **Industry modules (×9)** | Hotel, FB, Retail, … — `industry_*` entitlements | Opened from `/workspace` or `/industry/*` via **SSO**; local `/login` only for ops |

| Capability | Orch (entry) | Finance module | Industry modules (×9) |
|------------|--------------|----------------|------------------------|
| Auth before module grid | **Done** | **N/A** (вход через Orch) | **N/A** |
| Org hub + create org modal | **Done** (`/organizations`) | **N/A** | **N/A** |
| Entitlement-gated workspace tiles | **Done** (`/workspace` — Open / Add module / Renew) | **N/A** | **N/A** (entitlement checked on Orch) |
| Early-access waitlist on home tiles | **Removed** (pricing CTA instead) | **N/A** | **N/A** |
| Open module (SSO or URL) | **Done** | **Done** (JWT handoff `/auth/cp-handoff`) | **Done** (SSO callback on each app) |

**Code**

| Piece | Path |
|-------|------|
| Redirect `/` | [`era-orchestrator/apps/web/app/page.tsx`](../era-orchestrator/apps/web/app/page.tsx) |
| Org hub | [`app/organizations/page.tsx`](../era-orchestrator/apps/web/app/organizations/page.tsx) |
| Workspace | [`app/workspace/page.tsx`](../era-orchestrator/apps/web/app/workspace/page.tsx) |
| Industry SSO deep link | [`app/industry/[vertical]/page.tsx`](../era-orchestrator/apps/web/app/industry/[vertical]/page.tsx) |
| Workspace catalog | [`packages/satellite-kit/src/platform/workspace-system-catalog.ts`](../packages/satellite-kit/src/platform/workspace-system-catalog.ts) |
| ADR | [`docs/adr/orchestrator-workspace-launcher.md`](./adr/orchestrator-workspace-launcher.md) |

**Local UAT:** Orch `http://localhost:3000` → login → `/organizations` (if no org) → `/workspace` → **Connect** satellites → **Open** (SSO). Ops: `/super-admin/orgs/{orgId}/subscription`. [QUARTET_UAT.md](./QUARTET_UAT.md) · `node scripts/sso-launch-smoke.mjs`.

---

## 2. Authentication & registration

### 2.1 Platform auth (Orch / Finance)

| Capability | Fin | Orch | Satellites |
|------------|-----|------|------------|
| Login | **Done** (links to Orch hub) | **Done** (web + API) | **N/A** (use Finance/Orch) |
| Refresh token | **Done** | **Done** | **N/A** |
| Register user | **Redirect** → Orch | **Done** (`?ref=` referral capture) | **N/A** |
| Register organization (VÖEN) | **Redirect** → Orch | **Done** (MDM + membership) | **N/A** |
| Memberships / switch-org UI | **Done** (CP proxy) | **Done** (API) | **N/A** |
| Join org / team / transfer ownership | **Done** (proxy) | **Done** (API) | **N/A** |

Finance: `/login` (ERP session, Orch links); `/register*`, `/pricing` → redirect to Orch (`NEXT_PUBLIC_ORCH_WEB_URL=:3000`).  
Orch: `POST /auth/login`, public `/pricing`, `/help`, `/terms`, `/partner` — smoke: [UAT-SMOKE-PLATFORM.md](../era-orchestrator/doc/UAT-SMOKE-PLATFORM.md).  
**Bootstrap:** `npm run bootstrap:local` seeds super-admins in **both** `era_orchestrator` and `era_finance`.

### 2.2 Satellite auth (per app)

| App | Local login | SSO `POST /api/auth/sso/exchange` | Local register | Ops roles (local DB) | Platform bar (Finance links) |
|-----|-------------|-----------------------------------|----------------|----------------------|------------------------------|
| **Hot** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** (PMS roles) | **Done** |
| **FB** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** (WAITER/MANAGER) | **Done** |
| **Ret** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** | **Done** |
| **Log** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** | **Done** |
| **Con** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** | **Done** |
| **CRM** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** | **Done** |
| **Auto** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** | **Done** |
| **Cli** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** | **Done** |
| **Who** | **Done** (AuthLoginCard) | **Done** | **N/A** | **Done** | **Done** |

**Gaps**

- [x] End-to-end **Orch → SSO → satellite** documented per app in each `UAT-SMOKE.md` (P2)
- [x] FB/Hotel: launcher SSO smoke in [QUARTET_UAT.md](./QUARTET_UAT.md) when `ERA_SSO_SHARED_SECRET` aligned
- [x] Unified login UI (`AuthLoginCard`) + login/email/phone on all satellites (2026-05-30)
- [x] Locale toggle on `/login` without 401 (`POST /api/locale` public)
- [x] No satellite exposes `/register` — only Orch + Finance redirect (P7)

**Local UAT (ops):** `waiter`/`admin` from app `UAT-SMOKE.md`.  
**Local UAT (owner):** Orch login → module tile → SSO (not Finance sidebar).

---

## 3. Super-admin

| Capability | Fin Web | Orch API | Orch Web |
|------------|---------|----------|----------|
| Pricing / module catalog | **Redirect** → Orch | **Done** | **Done** (pricing/quotas/packages tabs) |
| Quotas / OCR limits | **Redirect** → Orch | **Done** | **Done** |
| Org security / disputes UI | **Redirect** → Orch | **Done** | **Done** (org lookup form) |
| MDM companies/counterparties UI | **Redirect** → Orch | **Done** (internal API) | **Done** (companies table) |
| Early-access admin | **Redirect** → Orch | **Done** | **Done** |
| NAS / i18n / reference data hub | **Done** (`/admin/data` on Finance web) | **Partial** | **N/A** |
| `isSuperAdmin` gate | **Redirect** → Orch (platform UI) | **Done** | **Done** |

**Local UAT:** `npm run bootstrap:local` from repo root → login `http://localhost:3000` with platform super-admin (see `tmp/era-local-credentials.md`). Orch `/super-admin` for billing/MDM; Finance `/admin/data` for NAS/i18n/customs. Finance `/super-admin/*` redirects to Orch ([ADR](./adr/orch-admin-shell.md)).

---

## 4. Holding structure (холдинг)

| Capability | Fin | Orch | Satellites |
|------------|-----|------|------------|
| `Holding` entity + members | **Done** | **N/A (Finance-only)** | **N/A** |
| Holding UI (`/companies`, `/holding`) | **Done** | **N/A** | **N/A** |
| Attach org to holding | **Done** | **N/A (Finance-only)** | **N/A** |
| Consolidated P&L / dashboard | **Done** (`/holding`, reporting) | **N/A (Finance-only)** | **N/A** |
| Multi-org switcher (user memberships) | **Done** | **Done** (API) | **N/A** |

**Architecture note:** Holding is **financial consolidation**, not control-plane tenant identity. Orch JWT carries **one** `organizationId`; holding does not need to be duplicated on FB/Hotel.

**Closed (2026-05-26):** Holding is **Finance-only** for consolidated reporting. Orch does not model holdings; launcher has no «group of orgs» view.

**Local UAT:** Finance only — create holding, add orgs, open `/holding/[id]/dashboard`.

---

## 5. UI/UX — Finance pattern (tables + CRUD in modals)

Target: main screens = **lists/tables**; create/edit/delete = **`EraModal` / `ModalShell`** ([`DESIGN.md`](../DESIGN.md), [`@era/satellite-kit/ui`](../packages/satellite-kit/src/ui/index.ts)).

| App | DESIGN.md / satellite-kit UI | Modal-based CRUD (admin) | Sidebar / app shell | Finance-level density |
|-----|------------------------------|---------------------------|---------------------|------------------------|
| **Fin** | **Done** | **Done** | **Done** | **Done** (reference) |
| **Orch web** | **Partial** | **Partial** (early-access modal) | **Done** (`APP_SHELL_CLASS`, header nav) | **Partial** |
| **Hot** | **Done** | **Done** (`EraModal`) | **Done** (`EraAppRouteShell`) | **Partial** (strong PMS, not ERP clone) |
| **FB** | **Partial** | **Done** (`/admin/menu`, `/admin/tables`, `/admin/settings`, `/admin/daily-menu`) | **Done** (`EraAppRouteShell`) | **Partial** (floor/KDS ops) |
| **Ret** | **Done** | **Done** (`/admin/replenishment`, `/admin/supplier-match`, `/settings`, `/stock-check`) | **Done** (`EraAppRouteShell`) | **Partial** |
| **Log** | **Done** | **Done** (`/trips` create modal, `/trips/[id]` modals, `/admin/settings`) | **Done** (`EraAppRouteShell`) | **Partial** |
| **Con** | **Done** | **Done** (`/projects` create modal, `/projects/[id]` claim modal, `/material-requisitions`, `/admin/settings`) | **Done** (`EraAppRouteShell`) | **Partial** |
| **CRM** | **Done** | **Done** (`/leads` create modal, `/admin/import` modal, `/admin/settings`) | **Done** (`EraAppRouteShell`) | **Partial** |
| **Auto** | **Done** | **Done** (`/admin/settings`, `/appointments`, `/work-orders`) | **Done** (`EraAppRouteShell`) | **Partial** |
| **Cli** | **Done** | **Done** (admin master-data, modal CRUD) | **Done** (`EraAppRouteShell`) | **Partial** (inpatient ward codes) |
| **Who** | **Done** | **Done** (`/admin/import-orders`, `/pick-lists`, `/admin/settings`) | **Done** (`EraAppRouteShell`) | **Partial** |

**Gaps (ecosystem-wide UI program)**

- [x] UI playbook doc: [`UI_PLAYBOOK_SATELLITES.md`](./UI_PLAYBOOK_SATELLITES.md) (P6)
- [x] Audit each app admin routes: replace full-page forms with modals where Finance does (P06 closed — thin-industry modal CRUD wave)
- [x] Orch web: `APP_SHELL_CLASS` + header nav + early-access modal
- [x] Finance + satellites: **`EraAppRouteShell`** — profile → org → bell → locale → tier bar ([`DESIGN.md`](../DESIGN.md) § App shell)
- [ ] Finance sidebar: long AZ/RU labels — vertical scroll only (no horizontal scroll)
- [ ] Hotel: org **label** in header after profile; hidden for local admin without org
- [ ] Tier bar: quota colors (&lt;70% / 70–90% / ≥90%) when org has subscription

**Local UAT (shell):** Finance `/companies` + org switcher in header; Hotel chessboard with fixed header; new satellite scaffold must not put logout in sidebar footer.

### 5.1 UI i18n (ecosystem)

| Capability | Fin | Orch | Hot | FB | Industry ×7 |
|------------|-----|------|-----|-----|-------------|
| Locales az / ru / en | **Done** | **Done** | **Done** | **Done** | **Done** (shell + feature pages) |
| Cookie `era_i18n_lang` | **Done** | **Done** | **Done** | **Done** | **Done** |
| FAQ + legal footer | **Done** (`/#faq`) | **Done** (`/help`) | **Partial** | **Done** | **Done** (`/help`) |
| Full ERP UI EN copy | **Partial** (fallback → az) | — | — | — | — |

**Local UAT:** locale smoke in [SMOKE_ALL_SERVICES.md](./SMOKE_ALL_SERVICES.md). Finance: `npm run i18n:audit`.

---

## 6. Global registry — MDM (companies & persons)

**Canonical host:** Orchestrator `era_mdm` — [`era-mdm-phase1.md`](../era-orchestrator/doc/adr/era-mdm-phase1.md)

| Capability | Orch API | Fin UI/API | Hot | FB | Ret | Log | Con | CRM | Auto | Cli | Who |
|------------|----------|------------|-----|-----|-----|-----|-----|-----|------|-----|-----|
| `GlobalLegalEntity` (VÖEN) | **Done** | **Done** (super-admin + counterparty adapter) | **Partial** | **Missing** | **Missing** | **Missing** | **Missing** | **Missing** | **Missing** | **Partial** | **Missing** |
| `GlobalNaturalPerson` | **Done** (API) | **Done** (HR + counterparty) | **Done** (guest resolve) | **Partial** (roster gate) | **Missing** | **Missing** | **Missing** | **Missing** | **Missing** | **Done** (patient + practitioner) | **Missing** |
| `globalPersonId` on domain records | — | **Done** (Employee) | **Done** (guest) | **Missing** | **Missing** | **Missing** | **Missing** | **Missing** | **Missing** | **Done** (PatientRef + Practitioner) | **Missing** |
| Org register via `mdm/organizations/register` | **Done** | **Done** (`ERA_MDM_REGISTRATION_CUTOVER` → Orch only) | — | — | — | — | — | — | — | — | — |
| Satellite calls Orch MDM for lookup | **N/A** | **Done** (`linkPersonIdentity`) | **Done** (lookup→resolve) | **Partial** | **Missing** | **Missing** | **Partial** | **Partial** | **Partial** | **Done** | **Partial** (bank CIF) |

**Clinic:** `PatientRef.globalPersonId`, `Practitioner.globalPersonId` (strict), sanatorium episodes; ops merge via `/api/mdm/person-merge`.

**Hotel:** `Guest.globalPersonId` only for identity (W4); ops cache local; create/edit via transient FIN/passport → `linkPersonIdentity`; masked display via `/api/mdm/person-ops-profile`; `ERA_HOTEL_GUEST_MDM_STRICT` in prod.

**Finance:** `Employee.globalPersonId`, `Counterparty.globalPersonId` (ИП + FIN); `POST /hr/employees/:id/convert-to-fin`.

**Bank:** CIF natural + `POST /cif/customers/:id/beneficial-owners` (API).

**Audit:** [`MDM_IDENTITY_AUDIT.md`](./MDM_IDENTITY_AUDIT.md) · CI `node scripts/audit-mdm-identity.mjs`.

**CRM / Finance boundary:** lead convert → Finance counterparty; no local MDM duplicate ([`era-crm/doc/clone-spec/01-finance-boundary.md`](../era-crm/doc/clone-spec/01-finance-boundary.md)).

**Gaps**

- [x] Finance org → MDM link on create (`ERA_MDM_REGISTER_VIA_ORCH`, `POST /internal/v1/mdm/organizations/link`)
- [x] Hotel guest ↔ `globalPersonId` + MDM lookup→resolve (`linkPersonIdentity`, `/api/mdm/person-lookup`)
- [x] Clinic practitioner MDM link (Wave 1a)
- [x] Finance employee/counterparty `globalPersonId`
- [x] B2B VÖEN lookup component shared — `@era/satellite-kit` `VoenLookupField` + `fetchVoenPreviewFromRequest` BFF
- [x] Citizen consent portal — orchestrator `/portal/person-access` (MDM Phase 2 MVP)

**Local UAT MDM**

**R1 integration smoke (2026-06-16)** — code + UAT-SMOKE path verification:

| # | Flow | App | R1 |
|---|------|-----|-----|
| U1 | Patient create + MDM link | era-clinic | **PASS** — `patient-identity.ts`, `/patients` UAT-SMOKE |
| U2 | Practitioner via Finance HR provision | finance + clinic | **PASS** — staff-provision + WORKFORCE_HIRE_VIA_FINANCE guard |
| U3 | Hotel guest create + masked ID card | era-hotel-pms | **PASS** — W4 guest-identity + ops-profile BFF |
| U4 | Hotel guest merge FIN | era-hotel-pms | **PASS** — `/api/mdm/person-merge` |
| U5 | VÖEN lookup wholesale/construction | industry + orch | **PASS** — platformVoenLookup BFF |
| U6 | FX badge without finance container | hotel + orch | **PASS** — fx-preview → platform catalog |
| U7 | FNB staff login after HR provision | finance + fnb | **PASS** — staff-provision event path |

```bash
curl -s http://127.0.0.1:4100/internal/v1/mdm/health
# Resolve (service token):
curl -s -X POST http://127.0.0.1:4100/internal/v1/mdm/persons/resolve \
  -H "Authorization: Bearer $MDM_INTERNAL_SERVICE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"fullName":"Test User","fin":"5ABC123","nationality":"AZ"}'
# Finance UI: /super-admin/data/mdm/companies, .../counterparties
```

---

## 7. Platform RBAC consumer (SP8 — post-quartet)

| Capability | 7 SSO apps | Hot | FB |
|------------|------------|-----|-----|
| `PlatformSessionBarServer` | **Done** | **Done** | **Done** |
| `financeRole` in JWT (SSO) | **Done** | **Done** | **Done** |
| Executive / owner gating (`canViewExecutive`) | **Partial** (Ret, Cli) | **Done** (`/executive`) | **Done** (`/executive`) |
| Integration/billing admin (platform SSO only) | **Partial** | **Partial** | **Done** (FB integration API 403 without SSO) |
| Local join-org / memberships API | **N/A** | **N/A** | **N/A** |

---

## 8. Recommended local smoke order

```mermaid
flowchart TD
  start[Docker_or_local_stack] --> orchReg[Orch_register_and_login]
  orchReg --> orchHome[Orch_module_launcher]
  orchHome --> ssoSat[SSO_or_Finance_handoff]
  orchHome --> superAdmin[Orch_super_admin]
  orchReg --> orchApi[Orch_API_health_RBAC]
  orchApi --> mdm[MDM_health_curl]
  ssoSat --> quartet[Quartet_HOT_FB_bridge]
  orchHome --> finHolding[Finance_holding_optional]
```

| Step | Action | Pass criteria |
|------|--------|---------------|
| 1 | `docker compose up` or per-service dev | Health endpoints 200 |
| 2 | Orch `/register` + `/register-org` + login | JWT + org; `GET /v1/subscription/me` |
| 3 | `node scripts/quartet-smoke.mjs` | Orch/Fin/Hot/FB health |
| 4 | Orch launcher → Hotel / FB (SSO) | Module entitled or trial |
| 5 | Hotel `test-pos-bridge.mjs` + FB pay/room-charge | Bridge 201 |
| 6 | Orch `/super-admin` | Billing + MDM (Finance `/super-admin` redirects) |
| 7 | Orch `UAT-SMOKE-RBAC.md` curls | memberships, switch-org |
| 8 | Per-satellite `doc/UAT-SMOKE.md` | Domain flows |

---

## 9. Priority backlog (product)

| Priority | Item | Owner area |
|----------|------|------------|
| ~~P0~~ | Orch web launcher + SSO | **Done (SP9)** |
| ~~P1~~ | Super-admin UI (billing, MDM, early-access, security) | **Done (Post-SP9 P1)** |
| ~~P2~~ | SSO paths in each `UAT-SMOKE.md` | **Done (P2)** |
| ~~P3~~ | Finance JWT handoff | **Done (P3)** — [cp-finance-handoff ADR](./adr/cp-finance-handoff.md) |
| ~~P4~~ | Early-access modal on Orch | **Done (P4)** |
| ~~P5~~ | Hotel MDM guest lookup | **Done (P5)** |
| ~~P6~~ | UI playbook FB/Clinic/Who + Orch shell | **Done (P6)** |
| ~~P7~~ | Register audit, executive FB/Hot | **Done (P7)** |
| ~~SP7~~ | Seven industry modules depth | **Done (SP7)** — see DELIVERY SP7 sections |
| P01–P08 | ERA Program Orchestrator (UAT sync, CP2, addons Live) | **Done** — see `.cursor/plans/era_program_orchestrator_1fe445ab.plan.md` |
| H-BL-01 … H-BL-10 | Hospitality P2 product gaps | **Partial** — core flows Done; split pay / meal gate see [BACKLOG](../era-hotel-pms/doc/BACKLOG-PRODUCTION.md) |
| H-BL-30 … H-BL-31 | B2B contract mgmt / full MICE | **Future** — confirm with Nafta |

---

## 10. Refresh this checklist

When closing a gap:

1. Update the table cell to **Done** or **Partial** with a one-line note.
2. Tick the bullet under **Gaps**.
3. Update related `DELIVERY*.md` and optionally [READINESS_MATRIX.md](./READINESS_MATRIX.md) §2.1.
4. Run `node scripts/delivery-readiness.mjs` if DELIVERY checkboxes changed.

Skill: `era-readiness-matrix` for matrix sync.

---

## 11. CP workforce absence (Plan A UAT-SMOKE)

| Step | Path | Expected |
|------|------|----------|
| 1 | Orch OWNER → `/workspace/workforce/employments` | Hire with MDM `globalPersonId` |
| 2 | `/workspace/workforce/absences/new` → submit | Status SUBMITTED |
| 3 | Detail → Approve | Status APPROVED; event enqueued |
| 4 (optional Finance) | `/payroll` → absences list + syncAbsences | Mirror row; locked M/X cells |
| 5 | i18n spot-check az/ru on absence screens | Labels render |

## 12. CP workforce org structure (Plan B UAT-SMOKE)

| Step | Path | Expected |
|------|------|----------|
| 1 | `/workspace/workforce/org-structure` → bootstrap | Scope + root org unit |
| 2 | Create Med Block under root | Flat list shows tree nodes |
| 3 | `/workspace/workforce/positions` → create (2 slots) | Position listed |
| 4 | `/workspace/workforce/employments` → hire ×2 | OK; 3rd hire → slots error |
| 5 (optional Finance) | `/hr/structure` | Mirror read-only + Workspace banner |

## 13. CP workforce roles + Security Admin (Plan C UAT-SMOKE)

| Step | Action | Expected |
|------|--------|----------|
| 1 | `/workspace/workforce/security` → role matrix | Therapist → clinic DOCTOR |
| 2 | `/workspace/workforce/employments` → hire (clinic checked) | Bindings + STAFF_PROVISIONED |
| 3 | Clinic login as hired staff | Doctor routes OK |
| 4 | Security → manual grant CLINIC_ADMIN → revoke | Admin routes toggle; audit tail |
| 5 | Terminate employment | Clinic login disabled |

## 14. v3 Workforce clean cutover (Plan E UAT-SMOKE)

Prerequisite: Plans A–D merged; `platform_workforce` on Nafta parent org; `node tools/bootstrap-local.mjs --workforce-seed`.

| Step | Action | Expected |
|------|--------|----------|
| W1 | `/workspace/workforce/security` | Role matrix seeded (Therapist → clinic DOCTOR) |
| W2 | Hire via CP (MDM FIN → Med Block → Therapist + Clinic) | Employment ACTIVE; clinic POST practitioners **403** |
| W3 | Clinic login as doctor | Reception/doctor routes OK |
| W4 | Submit + approve vacation in CP | Absence APPROVED |
| W5 | (Optional Finance) sync absences on timesheet | Locked M/X |
| W6 | Terminate employment | Clinic login disabled |
| W7 | `node scripts/v3-workforce-smoke.mjs` + `npm run audit:integration:strict` | 0 issues |

See also [NAFTA_SANATORIUM_UAT.md §6](./NAFTA_SANATORIUM_UAT.md) and [v3-workforce-cutover.md](./runbooks/v3-workforce-cutover.md).

## 15. Plan F extensions (export, seats, construction timesheet)

| Step | Action | Expected |
|------|--------|----------|
| F-EXP | `/workspace/workforce/export` → roster CSV | Active employments; no FIN column |
| F-SEAT | Security Admin seats widget | used/limit; 11th distinct hire blocked at tier limit |
| F-AUD | Grant role → `/workspace/workforce/security/audit` | Row with action + globalPersonId |
| F-TS | Construction import with `cpEmploymentId` → CP approve → (optional Finance) | WORK rows on payroll timesheet |
| F-QA | `node scripts/v3-workforce-f-smoke.mjs` | All static checks pass |
