<!-- moved from era-orchestrator/.cursor/rules/era-orchestrator-module-map.mdc on 2026-12-06; body preserved, links normalized -->


# ERA Orchestrator — module map (web + platform console)

**Acceptance SSOT (Platform):** [Platform-Acceptance-System](../acceptance/Platform-Acceptance-System.md) · [Product-Readiness](../acceptance/Platform-Product-Readiness-Matrix.md) · [Implementation-Matrix](../acceptance/Platform-Implementation-Matrix.md) · edition [`docs/editions/platform.yaml`](../editions/platform.yaml)

## Public / auth

| Route | File | Notes |
|-------|------|-------|
| `/login` | `app/login/page.tsx` | AuthLoginCard; post-login 0/1/N routing (0 → onboarding gate, 1 → `/workspace`, N → `/organizations` picker on every login). Expired JWT → `/login?reason=expired` (session-guard in `lib/orch-api.ts` + `auth-context.tsx`) |
| `/kafe` | `app/kafe/page.tsx` | ERA Kafe chromeless signup. `POST /v1/public/kafe/onboard` bills Gate always; Zal/KDS/QR default off. Provisions F&B owner password + KAFE outlet, then SSO (fallback `/login?org=`). Lab firm: VÖEN `0123456789`, ERA ID `100000`, `owner@demo.com` / `12345678` |
| `/register` | `app/register/page.tsx` | User signup → `/organizations` |
| `/register-org` | `app/register-org/page.tsx` | Fallback org registration (modal preferred) |
| `/pricing` | `app/pricing/**` | Public catalog (TOC, meters, SKU constructor); prefer `/{locale}/pricing` |
| `/calc` | `app/calc/**` | Public subscription calculator (unprefixed; owns `?q=`). Linked from SiteHeader, industries, pricing |
| `/{az\|ru\|en}` | `app/[locale]/**` | Marketing IA: home, satellites, industries, pricing, demo, contact, calculator hub; SiteHeader/Footer from DB `site-catalog` |
| `/satellites`, `/satellites/[slug]` | `app/satellites/**` | Legacy unprefixed → middleware 308 to `/{locale}/satellites…` |
| `/demo`, `/contact`, `/api/demo-request` | `app/[locale]/demo`, `contact`, `app/api/demo-request` | Demo → CRM `form_generic`; contacts from `system_config` site.* |
| `/help`, `/terms`, `/partner` | `app/help`, `app/terms`, `app/partner` | Public |
| `/portal/person-access` | `app/portal/person-access/page.tsx` | MDM Phase 2 citizen consent (guest QR session) |
| `/agency/login` | `app/agency/login/page.tsx` | Hotel agency portal login → pick property → HMAC SSO |
| `/buyer/login` | `app/buyer/login/page.tsx` | Trade-credit buyer portal login → pick seller org → HMAC SSO to Finance `/buyer` (`trade_credit_control`) |

## Post-login IA (workspace launcher)

Left-nav tree (`components/layout/orch-sidebar.tsx`): Workspace → Organization (organizations, org profile, **Structure**, Comms Hub stub, holdings, team) → Workforce → Resources → Settings → Platform admin link (**external** `platform.era-365.online`, not in-app `/super-admin`).

| Route | File | Notes |
|-------|------|-------|
| `/` | `app/page.tsx` | Guest marketing hub (no app shell); authed → `/workspace` |
| `/organizations` | `app/organizations/page.tsx` | Org hub; `CreateOrganizationModal`; company-less onboarding gate auto-opens create modal; lists pending invites with Accept; link to `/holdings` |
| `/holdings` | `app/holdings/page.tsx` | Holding SoT: create, attach/detach orgs, report-access members; API `v1/holdings/*` |
| `/workspace` | `app/workspace/page.tsx` | Control Home: Platform apps strip + structure summary counts + Systems tiles (Open / Modules / Settings). `POST connect-satellite`, `POST billing/toggle-module` (+ 7d SKU grace). Home org via `POST /auth/home-organization` |
| `/workspace/structure` | `app/workspace/structure/page.tsx` | Owner hierarchical Org → Dept → System → Outlet; **Add department**; dept `switch-organization`; CatalogField sat select; outlet CRUD; sat/outlet suspend; Open sat SSO. APIs `GET/POST/PATCH/DELETE /v1/structure/*` (CP billing registration — ops materialize is sat→CP upsert) |
| `/workspace/comms-hub` | `app/workspace/comms-hub/page.tsx` | Comms Hub org inbox (CP-COMMS-01): server threads + multi-recipient compose + reply; not FOLIO/REVENUE channels |
| `/workspace/documents` | `app/workspace/documents/{layout,page}.tsx` + `tasks` / `routes` / `archive` / `[id]` | Document register (CP-DOC-01): `PlatformAppsShell` via layout; drafts, filters, card, tasks, route templates, archive tree |
| `/industry/[vertical]` | `app/industry/[vertical]/page.tsx` | SSO launch via registry `GET /v1/satellites/launch-url` then ticket; env fallback; not entitled → pricing link |
| `/settings` | `app/settings/page.tsx` | Settings hub |
| `/settings/team` | `app/settings/team/page.tsx` | Access requests + transfer ownership; invite `organizationRoleCode` from org roles |
| `/settings/access` | `app/settings/access/page.tsx` | CP Variant A matrix — `GET/PATCH /platform/v1/access/roles`, catalog, clone/delete, `POST …/session/refresh-permissions`; ADR cp-domain-permissions |
| `/settings/subscription` | `app/settings/subscription/page.tsx` | Plan + modules + billing constructor (checkout/bundles/premium). Card «F&B edition» (`components/settings/fnb-edition-card.tsx`): `GET /v1/fnb/edition`, `POST /v1/fnb/edition/upgrade` (owner, ERA Kafe → full F&B, no new price line, re-runs Sync) |
| `/settings/invoices` | `app/settings/invoices/page.tsx` | Platform subscription invoices + PDF |
| `/settings/orders` | `app/settings/orders/page.tsx` | Payment orders registry |
| `/super-admin/**` | `app/super-admin/**` | **Cutover:** redirects to `platform.era-365.online` short paths (`next.config` + layout). Do not add new SA UI here |

## Vendor console (`apps/platform-web`, host `platform.era-365.online`, local `:3001`)

Canonical SuperAdmin UI. Session keys `era_platform_*` (not shared with `app`). Login allows `isSuperAdmin` only. Legacy `app` `/super-admin/*` bookmarks redirect here.

| Route | File | Notes |
|-------|------|-------|
| `/login` | `apps/platform-web/app/login/page.tsx` | Operator-only; `showAccountLinks={false}` |
| `/` | `apps/platform-web/app/(console)/page.tsx` | → `/billing/pricing` |
| `/billing/**` | `apps/platform-web/app/(console)/billing/**` | Pricing, addons, quotas, packages, trial-allowlist, settings |
| `/orgs`, `/orgs/[orgId]`, `…/structure`, `…/subscription`, `…/modules`, `…/connections`, `…/payments`, `…/access`, `…/channels`, `…/cutover`, `…/placement` | `apps/platform-web/app/(console)/orgs/**` + `components/orgs/{org-tab-frame,org-section-card,org-list-row}` | Org shell: shared tab chrome (`OrgTabFrame` / section / list-row, channels-style). Card read-only overview; structure mode/depts; license; modules; app URLs + Sync; payments/KKM; access keys; channels; Elektraweb cutover (hotel/clinic); placement Start→DONE. Payment methods `GET/POST/PUT/DELETE /v1/admin/orgs/:orgId/payment-methods`. Access `GET/PUT/POST /v1/admin/orgs/:orgId/access` |
| `/mdm`, `/mdm/companies`, `/mdm/persons`, `/mdm/persons/dedup` | `apps/platform-web/app/(console)/mdm/**` | MDM overview, directories, suspected-person queue |
| `/reference`, `/early-access`, `/referrals`, `/landing`, `/site-catalog`, `/security`, `/vendors/channex` | matching `app/(console)/*` | Landing hub cards; **Site catalog** pick-from-system overlay on deployed `satellites`/`pricing_modules` + industries + `site.*` settings (no invent SKUs) |

## Shared web components

| Component | Path |
|-----------|------|
| App shell (Finance-aligned) | `components/control-plane-shell.tsx` |
| Sidebar | `components/layout/orch-sidebar.tsx` |
| List pagination | `@era/satellite-kit/ui` `ListPaginationFooter` (25/50/100) |
| Header | `components/layout/orch-header.tsx` |
| Notification bell | `components/notifications/orch-notification-bell.tsx` |
| Workspace module modal | `components/workspace/workspace-satellite-modules-modal.tsx` |
| Locale switcher | `components/locale/orch-language-switcher.tsx` |
| Create org modal | `components/organizations/create-organization-modal.tsx` |
| Org card | `components/organizations/org-card.tsx` |
| Workspace access helpers | `lib/workspace-access.ts` |

## API (auth / subscription)

| Endpoint | Handler |
|----------|---------|
| `GET /memberships` | `membership.controller.ts` |
| `POST /auth/register-organization` | `auth.controller.ts` — provisions org-only trial |
| `POST /auth/switch-organization` | `membership.controller.ts` |
| `GET /v1/invites/pending` | `organization.controller.ts` — pending invites for current user email (company-less onboarding) |
| `POST /v1/invites/:id/accept` | `organization.controller.ts` — accept invite → create membership |
| `GET/PATCH /platform/v1/organizations/me/profile` | `organization-profile.controller.ts` — OrgOwner branding SoR (multi-contact/address); CP-ORG-PROFILE-01 |
| `GET/PATCH /platform/v1/organizations/me/guest-app` | `guest-app.controller.ts` — OrgOwner guest-phone brand; CP-GUEST-APP-01. Not letterhead |
| `GET /platform/v1/guest-app/:organizationId/brand` | `guest-app.controller.ts` — public brand for `apps/guest-app` (empty when disabled) |
| `GET /internal/v1/organizations/:id/guest-app-snapshot` | `internal-organizations.controller.ts` — same brand, service token |
| `GET/PATCH /platform/v1/organizations/:id/profile` | same; membership or super-admin |
| `GET /internal/v1/organizations/:id/profile-snapshot` | `internal-organizations.controller.ts` — S2S branding snapshot (service token) |
| `PATCH /internal/v1/organizations/:id/profile-bank-line` | `internal-organizations.controller.ts` — Finance primary bank → denormalized `bankLine` (service token; CP-ORG-PROFILE-01) |
| `GET /internal/v1/organizations/:id/access/:code` | `internal-organizations.controller.ts` — Finance reads org connector id + secret (service token). Inactive codes are not found |
| `GET /v1/subscription/me` | `subscription.controller.ts` — satelliteEntitlements, connectableSatellites |
| `GET /v1/satellites/launch-url` | `satellite-launch-url.controller.ts` — owner launcher baseUrl from SatelliteEndpoint; env fallback only when endpoint not disabled; `403 SATELLITE_SUSPENDED` when entitlement.suspendedAt set |
| `GET /v1/connector/resolve` | `connector-resolve.controller.ts` — public (no bearer) clinic `baseUrl` for Lab Connector by 6-digit `orgCode`; satellite key `industry_clinic`; hard throttle; suspended → 403; no secrets |
| `GET /v1/structure/tree` | `structure.controller.ts` — Org→Dept→Sat→Outlet tree (effective suspend/block) |
| `POST /v1/structure/departments` | `structure.controller.ts` — owner creates DEPARTMENT under STANDALONE root |
| `POST /v1/structure/satellites/:key/suspend` | `structure.controller.ts` — owner kill sat (`suspendedAt` + endpoint disable) |
| `GET/POST /v1/structure/outlets` | `structure.controller.ts` — commercial outlet list/create |
| `PATCH/DELETE /v1/structure/outlets/:id` | `structure.controller.ts` — outlet update/retire |
| `POST /internal/v1/structure/outlets/upsert` | `structure-internal.controller.ts` — F&B/retail register commercial outlet (service token) |
| `GET/PATCH /v1/admin/organizations/:id/channels` | `admin-channels.controller.ts` — SA integration channels |
| `POST /v1/admin/organizations/:id/channels/resync` | `admin-channels.controller.ts` — SA recompute PLATFORM edges (+ children) |
| `POST /v1/admin/channels/resync-all` | `AdminChannelsBatchController` — lab/staging backfill all orgs |
| `GET/PATCH /platform/v1/channels` | `platform-channels.controller.ts` — org JWT list + acceptor disable |
| `GET/PATCH /v1/internal/channels` (+ `/check`) | `internal-channels.controller.ts` — satellite BFF + live gate (service token) |
| `GET /v1/comms/recipients` | `comms.controller.ts` — active-org members as Comms recipients |
| `GET/POST /v1/comms/threads` | `comms.controller.ts` — list / create thread (recipients required) |
| `GET /v1/comms/threads/:id` | `comms.controller.ts` — thread detail (participant only) |
| `POST /v1/comms/threads/:id/reply` | `comms.controller.ts` — reply + notify |
| `POST /v1/comms/threads/:id/read` | `comms.controller.ts` — mark read |
| `/v1/documents/*` | `documents.controller.ts` — cases, files, register, start, archive, tasks/mine, tasks/overdue, tasks/assign, decide (`returnToStep`), locations, templates, `PATCH templates/:id` (blocked while an OPEN route uses it), `PATCH templates/:id/layout`, `PATCH cases/:id/files/:fileId` (CP-DOC-01). Reads require org membership. Edges are a 1→n chain |
| `POST /auth/home-organization` | `auth` / membership — set `isHome` for Control Home default org |
| `POST /v1/subscription/connect-satellite` | `subscription.controller.ts` — owner Connect |
| `POST /v1/billing/toggle-module` | `billing.controller.ts` — owner module enable/disable + 7d SKU grace / late-month `confirmLateMonth`; best-effort `syncForOrg`; response `synced` |
| `POST /v1/billing/toggle-bundle` | `billing.controller.ts` — same Sync notify as toggle-module |
| `GET /v1/billing/module-states` | `billing.controller.ts` — pending deactivation flags |
| `GET /v1/admin/mdm/companies` | `admin-mdm.controller.ts` — legal entities (name decrypt + org fallback) |
| `GET/PATCH /v1/admin/reference/policy` | `admin-reference.controller.ts` — proxies hub reference policy |
| `GET /v1/admin/reference/orgs` | per-org `referenceSource` |
| `PATCH /v1/admin/reference/orgs/:orgId` | set `hub` or `excel`, then runtime-config sync |
| `GET /v1/admin/organizations` | `admin-organizations.controller.ts` — list/search |
| `GET /v1/admin/organizations/:id/subscription-tree` | `admin-billing.controller.ts` |
| `PATCH /v1/admin/organizations/:id/subscription/trial` | `admin-billing.controller.ts` — date / perpetual / ± months |
| `PATCH /v1/admin/organizations/:id/billing-coverage` | `admin-billing.controller.ts` — "covered until" (`billingCoveredUntil` + `expiresAt`, status ACTIVE; null clears). ADR billing-enforcement-satellites |
| `POST /internal/v1/entitlements/validate` | `entitlements.controller.ts` — SOFT/HARD matrix for Finance + kit satellite gate (service tokens as snapshot) |
| `PATCH /v1/admin/organizations/:id/deployment-topology` | `admin-billing.controller.ts` — SHARED/DEDICATED/ONPREM; optional applyLicenseDefault |
| `PATCH /v1/admin/config/trial-allowlist` | `admin-billing.controller.ts` |
| `POST /v1/admin/organizations/:id/connect-preset/sanatorium` | `admin-billing.controller.ts` |
| `GET/PUT /v1/admin/orgs/:orgId/elektraweb-bridge` | `elektraweb-bridge-policy.controller.ts` — hotel Elektraweb dual-run policy (PSA) |
| `GET/PUT /v1/admin/orgs/:orgId/clinic-cutover` | `elektraweb-bridge-policy.controller.ts` — clinic dual-run + hotel org link |
| `POST /v1/admin/orgs/:orgId/sync-satellite-bindings` | `satellite-org-bind-sync.controller.ts` — bind + runtime-config (incl. vendor policies) |
| `POST /v1/admin/orgs/:orgId/placement-batches` | `placement-job.controller.ts` — Start → PROVISION + recipe/composeYaml + process log; inline lab + autopilot→DONE (env); targetHost required; SHARED↔ONPREM → REJECTED |
| `GET /v1/admin/orgs/:orgId/placement-batches` | `placement-job.controller.ts` — batch + jobs + processLogs |
| `POST /v1/admin/orgs/:orgId/placement-jobs` | `placement-job.controller.ts` — legacy single PlacementJob create |
| `GET /v1/admin/orgs/:orgId/placement-jobs` | `placement-job.controller.ts` |
| `POST /v1/admin/placement-jobs/:id/advance` | `placement-job.controller.ts` — configure/freeze/export/import/cutover/smoke/complete/rollback (service) |
| `GET /v1/placement-agent/jobs` | `placement-agent.controller.ts` — host poll PROVISION + recipe (Bearer host token) |
| `POST /v1/placement-agent/jobs/:id/apply-log` | Host agent apply log (+ process log line) |
| `POST /v1/placement-agent/jobs/:id/report-provision` | ok → CONFIGURE (Sync) + autopilot FREEZE→DONE unless ERA_PLACEMENT_AUTOPILOT=0; fail → FAILED |
| `GET /v1/internal/satellite-pool/members` | Pool org list by `satelliteKey`+`baseUrl` (service token; cron SoR) |

## Platform catalog gateway (API — industry satellites)

Auth: `Authorization: Bearer` (`SATELLITE_EVENT_SERVICE_TOKEN` or `CONTROL_PLANE_SERVICE_TOKEN`) + `X-Organization-Id`. Entitlement: `platform_reference_data` (skip locally: `REFERENCE_DATA_SKIP_ENTITLEMENT=1`). Calendar / FX / VÖEN proxy to data-hub `/registry/v1/*`. **ICD-10 is not proxied** — served in-process from `packages/satellite-kit/icd10`.

| Endpoint | Handler |
|----------|---------|
| `GET /platform/v1/catalog/calendar/:country/day` | `catalog-calendar.controller.ts` |
| `GET /platform/v1/catalog/calendar/:country/days` | `catalog-calendar.controller.ts` |
| `GET /platform/v1/catalog/calendar/:country/is-working-day` | `catalog-calendar.controller.ts` |
| `GET /platform/v1/catalog/calendar/:country/add-business-days` | `catalog-calendar.controller.ts` |
| `GET /platform/v1/catalog/fx/convert` | `catalog-fx.controller.ts` |
| `GET /platform/v1/catalog/icd10` | `catalog-icd10.controller.ts` — WHO ICD-10 2019 + RU/AZ titles in-process from `@era/satellite-kit/icd10/catalog` (not data-hub; `selectable=0` = all kinds) |
| `GET /platform/v1/workforce/policy` | `workforce-policy.controller.ts` |
| `GET/POST /platform/v1/workforce/employments` | `workforce-employments.controller.ts` — list/detail include active `roleBindings` (⋯ Reprovision + satellite filter) |
| `GET/POST/PATCH /platform/v1/workforce/absences/*` | `workforce-absences.controller.ts` |
| `GET/POST/PATCH /platform/v1/workforce/vacation-plans/*` | `workforce-vacation-plans.controller.ts` — department submit → HR approve; event `WORKFORCE_VACATION_PLAN_APPROVED` (Finance mirror HEADLESS — no local table yet) |
| `GET/POST /platform/v1/workforce/personnel-orders/*` | hire/transfer/terminate/LEAVE_ANNUAL printable orders + templates + `POST …/templates/preview-pdf` + cancel + PDF; `GET/PATCH …/personnel-orders/settings` → `settings.workforce.requireOrderIssuedBeforeTerminate` — [ADR cp-personnel-orders](../adr/cp-personnel-orders.md); wave 4 [evrostar-wave-4](../runbooks/evrostar-wave-4.md) |
| `GET/POST /platform/v1/workforce/staff-schedule/*` | ştat cədvəli revisions (occupied/vacant snapshot) + approve + PDF |
| `GET /platform/v1/workforce/holding-directory?holdingId=` | Federated HR people (paginate by person); holding ∩ OWNER/HR_MANAGER orgs; STANDALONE only |
| `GET /platform/v1/workforce/persons/:globalPersonId/employments` | Person card; `holdingId` optional — omit unions OWNER/HR_MANAGER STANDALONE memberships (dual-VÖEN without Holding) |
| `GET …/security/audit?holdingId=` | Optional union of visible HR org audit rows |
| `POST …/timesheets/:id/autofill\|sync-absences\|approve` `PATCH …/entries/batch` | autofill and batch stop at Asia/Baku today; autofill, sync, and approve drop future cells that are not an absence lock; sync-absences writes APPROVED leave for the whole month including future days; skip APPROVED cells; empty month approve → 400; emits `WORKFORCE_TIMESHEET_APPROVED` with row `type` |
| `GET /platform/v1/workforce/roster/preview?year=&month=&placeId=&orgUnitId=` | Read-only person × day plan grid plus `persons` display names; no timesheet write |
| `POST …/timesheets/:id/materialize-roster` | **410** `ROSTER_MATERIALIZE_RETIRED` — plan is not copied into timesheet cells |
| `GET/POST/PATCH /platform/v1/workforce/places\|shift-types\|shift-cycles\|brigades\|shift-assignments` + `PUT/DELETE day-overrides` + `POST roster/ensure-defaults` | CP-WF-ROSTER-01 labor constructor; PATCH brigades/:id name only (no employmentIds) |
| `POST /platform/v1/workforce/brigades/transfers` | Dated move/join (`employmentIds`, `toBrigadeId`, `effectiveFrom`, optional `fromBrigadeId`) — [cp-workforce-brigade-membership](../adr/cp-workforce-brigade-membership.md) |
| `POST /platform/v1/workforce/brigades/leaves` | Close open membership as of Baku day |
| `GET /platform/v1/workforce/brigades/:id/members?asOf=` | As-of roster for one brigade |
| `GET /platform/v1/workforce/brigade-memberships?employmentId=&brigadeId=&from=&to=&page=&pageSize=` | Membership history |
| `POST /platform/v1/workforce/attendance/punches` | **Public** device ingest (`att_*` Bearer, optional HMAC + Nest `rawBody`) — CP-WF-ATT-01; Zod `@era/contracts` batch; optional lat/lng → Wave 9 review flags |
| `GET …/attendance/floor?date=&orgUnitId=&placeId=` | Live floor board + suspicious queue — CP-WF-FLOOR-01 |
| `GET …/attendance/punches/:id` + `POST …/punches/:id/accept` | Punch + journal; ACCEPT sets `reviewStatus=ACCEPTED` (immutable raw) |
| `GET/POST …/attendance/devices\|identities\|punches` + `POST rebuild\|import-csv` | HR admin; rebuild body or `?from&to`; CSV/xlsx; nightly cron Asia/Baku 00:15; rebuild skips `SUSPICIOUS`; Wave 10 minute buckets + BREAK_START/END |
| `POST …/timesheets/approve` | **410** `TIMESHEET_USE_MONTH_APPROVE` (cherry-pick retired) |
| `GET/POST /platform/v1/workforce/scope/*` | `workforce-org.controller.ts` |
| `GET/POST/PATCH/POST archive /platform/v1/workforce/org-units/*` | `workforce-org-units.service.ts` + controller |
| `GET/POST/PATCH/POST archive /platform/v1/workforce/positions/*` | `workforce-positions.controller.ts` — `?orgUnitId=` / `?status=`; archive rejects active employments |
| `PATCH /platform/v1/workforce/employments/:id/reprovision` | `workforce-provision.service.ts` — optional `satelliteKeys` replaces per-person access (revoke + `STAFF_DEACTIVATED` / upsert `HIRE_DEFAULT` + `STAFF_PROVISIONED`); omitted = classic fan-out; `LOGIN_REQUIRES_BINDING` only when login/pin sent with no bindings **and** `satelliteKeys` omitted; empty `satelliteKeys` does not throw; `LOGIN_TAKEN` via `assertSatelliteLoginAvailable`; partial unique index on `(organization_id, lower(satellite_staff_login))` for ACTIVE |
| `GET/PUT/DELETE /platform/v1/workforce/role-templates/*` | `workforce-role-templates.controller.ts` |
| `GET /platform/v1/workforce/security/overview` | summary widgets only (small tails) |
| `GET /platform/v1/workforce/security/bindings` | paginated bindings (`page`/`pageSize`, search, orgUnit, position, satellite, role, provisionState) + MDM `persons` map |
| `GET /platform/v1/workforce/security/audit` | paginated audit |
| `GET/POST /platform/v1/workforce/manual-grants/*` (+ `POST :id/restore`) | `workforce-manual-grants.controller.ts` — list: `employmentId`, `satelliteKey`, `revoked`, `search`, `page`, `pageSize` → `{ items, total, page, pageSize }` |
| `GET /platform/v1/workforce/export/*` | `workforce-export.controller.ts` |
| `POST /platform/v1/workforce/import/roster` | `workforce-import.controller.ts` — CSV/xlsx hire (dryRun); empty satellites = headcount; `ADDITIONAL` = second job, no seat |
| `POST /platform/v1/workforce/import/absences` | `workforce-import.controller.ts` — CSV/xlsx absences (dryRun); `staffCode`/`globalPersonId` |
| `POST /platform/v1/workforce/import/org-structure` | `workforce-import.controller.ts` — CSV/xlsx units+positions upsert (dryRun); no deletes |
| `GET /platform/v1/workforce/migration` | `workforce-migration.controller.ts` — nine-step status + prior-step warning |
| `POST /platform/v1/workforce/migration/:stepId/preview` | dry-run one pack step (CSV/xlsx); year-grid → 400 no write |
| `POST /platform/v1/workforce/migration/:stepId/apply` | apply one pack step; leave = APPROVED + ISSUED `source=import`; salary/vacation via Finance opening |
| `POST /platform/v1/workforce/migration/:stepId/skip` | mark skippable step unused; org-structure → 400 |
| Web `/workspace/workforce/security` | matrix + seats; **ACTIVE positions only**; optimistic cell save (no full reload); client filters (search, org unit `{ items }`, position, satellite, access state); deep-link `?orgUnitId=` / `?positionId=`; SSOT `@/lib/workforce-satellites` |
| Web `/workspace/workforce/security/grants` | manual grants; server page + `satelliteKey`/`revoked`/`search`; client org/position/role on page; status default Active (`revoked=false` = `revokedAt` null). One active grant per employment + satellite + role; a second POST is `409 GRANT_ALREADY_ACTIVE` |
| Web `/workspace/workforce/security/bindings` | server-paginated bindings (not overview); person column; filters parse org-unit `{ items }` + provisionState |
| Web `/workspace/workforce/security/audit` | audit log |
| Web `/workspace/workforce/org-structure` | drill-down to positions (`?orgUnitId=`) + xlsx/csv import; manager + `unitKind` — CP-WF-ORG-01 |
| Web `/workspace/workforce/positions` | filters + archive; drill-down to employments (`?positionId=`); optional `jobId` + `parentPositionId` |
| Web `/workspace/workforce/job-architecture` | grades + jobs CRUD — CP-WF-JOB-01 (API until UAT) |
| Web `/workspace/workforce/org-chart` | read-only tree `mode=units\|positions\|people` — CP-WF-JOB-01 |
| Web `/workspace/workforce/group` (+ `/persons/:id`) | Federated HR directory + person card; mutate via org switch — CP-WF-GROUP-01 |
| Web `/workspace/workforce/employments` | hire; employee card; Login & access per-person satellite checkboxes (any non-terminated employment); provisionState Sync failed badge + eventual-sync hint; server page/filters (status/org/position/satellite); SSOT `@/lib/workforce-satellites` |
| Web `/workspace/workforce/absences` (+ `/[id]`) | Period presets (month-to-today, this month, ±30 days, custom); overlap filter |
| Web `/workspace/workforce/vacation-plans` | list/create/submit/approve/reject |
| Web `/workspace/workforce/personnel-orders` | create/issue/cancel/PDF + HTML templates + terminate gate checkbox (settings PATCH) |
| Web `/workspace/workforce/staff-schedule` | revisions submit/approve/PDF |
| Web `/workspace/workforce/timesheets` | full-month grid; future cells visible, hand/batch/autofill stop at today; sync absences fills approved leave including future days |
| Web `/workspace/workforce/places` | labor places CRUD (CatalogField) + geofence radius/grace/allowOutside — CP-WF-ROSTER-01 / CP-WF-FLOOR-01 |
| Web `/workspace/workforce/shifts` | shift types + seed defaults; local subnav |
| Web `/workspace/workforce/shifts/cycles` | shift cycles table |
| Web `/workspace/workforce/shifts/brigades` | as-of roster + transfer/leave modal + membership history (SCREEN, not SHIPPED) — ADR `docs/adr/cp-workforce-brigade-membership.md` |
| Web `/workspace/workforce/shifts/assignments` | assignment register (place, cycle, dates); not shown on the month plan canvas |
| Web `/workspace/workforce/roster` | plan grid for employments with a shift assignment this month; coverage gaps; same-day conflict mark; assignment modal; no timesheet write |
| Web `/workspace/workforce/plan-fact` | read-only plan vs timesheet fact, 1st through today, exceptions by default; cells with `source=roster_plan` are not fact |
| Web `/workspace/workforce/floor` | live floor board + suspicious accept queue — CP-WF-FLOOR-01 (API until UAT); pending-request cards wave 12 |
| Web `/workspace/workforce/requests` | HR queue: submitted absences / hourly / advances + announcements — CP-WF-SELF-01 |
| Web `/workspace/me` | Employee phone cabinet (own employment) — CP-WF-SELF-01 (API until UAT) |
| Web `/workspace/workforce/employments` fitness zone | Wave 13 fitness upload/download on employment card — CP-WF-FIT-01 (API until UAT); floor `FITNESS_ISSUE` |
| `GET/PATCH /platform/v1/workforce/fitness/policy` | Org `requiredKinds` + `criminalRecordFreshnessDays` |
| `GET/POST /platform/v1/workforce/employments/:id/fitness` | List + attach fitness file (quota + disk key) |
| `GET /platform/v1/workforce/employments/:id/fitness/:kind/file` | HR download; not on self cabinet |
| Web `/workspace/workforce/attendance` | punches (UNMAPPED/OPEN queue), rebuild, CSV; local subnav — CP-WF-ATT-01 |
| Web `/workspace/workforce/attendance/devices` | devices table + add device (token once) |
| Web `/workspace/workforce/attendance/identities` | personRef → employment identities |
| Web `/workspace/workforce/export` | export + import roster/absences (xlsx/csv) |
| Web `/workspace/workforce/migration` | CP-WF-MIG-01 nine-step pack wizard (SCREEN, not SHIPPED) |
| BFF `/api/platform/workforce/*` | `apps/web/app/api/platform/workforce/[[...path]]/route.ts` |
| BFF `/api/platform/mdm/workforce/*` | `apps/web/app/api/platform/mdm/workforce/[[...path]]/route.ts` — JWT + `x-service-token` (`ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`); injects `organizationId` query |
| `PATCH /internal/v1/workforce/employments/:id/finance-link` | `workforce-registry.controller.ts` — Finance hire-mirror write-back (`financeEmployeeId` on `WorkforceEmployment` + assignments); Bearer `CONTROL_PLANE_SERVICE_TOKEN` / internal token |
| `GET /platform/v1/workforce/timesheets?year=&month=&page=&pageSize=` | Month grid; employment pagination; `employmentOptions` for batch (full ACTIVE roster); `calendar` from data-hub AZ days; `norms` fact vs weekly-hours regime (null hours → no invented norm) |
| `GET/PUT /platform/v1/workforce/hr-settings` + `PUT …/hr-settings/routes` | Org weekly hours, advance caps, pay day, employee/manager/HR submit flags; approval routes with audience, over-limit, MANAGER_CHAIN / POSITION_HOLDER / MATRIX_MANAGER / GRADE_AT_LEAST — [ADR cp-workforce-hr-routes](../adr/cp-workforce-hr-routes.md) + [job-architecture](../adr/cp-workforce-job-architecture.md); UI `/workspace/workforce/hr-settings` |
| `GET/POST/PATCH/POST archive /platform/v1/workforce/grades` | Grade catalog — CP-WF-JOB-01 |
| `GET/POST/PATCH/POST archive /platform/v1/workforce/jobs` | Job catalog — CP-WF-JOB-01 |
| `PATCH /platform/v1/workforce/employments/:id/reporting` | Solid + matrix manager — CP-WF-JOB-01 |
| `GET /platform/v1/workforce/org-chart?mode=` | Org chart nodes — CP-WF-JOB-01 |
| `GET /platform/v1/workforce/employments/:id/pay-snapshot` | Contract gross and last posted net from Finance (not stored on employment) |
| `GET /platform/v1/workforce/export/cadre` | One-way cadre xlsx; FIN and ID series/number are access-logged |
| `POST /platform/v1/workforce/requests/on-behalf` | Unit manager files a request when `allowManagerSubmit` is on |
| `PATCH /platform/v1/workforce/employments/:id/cadre` | `contractEndDate`, `workRegime`; list SAA display + full FIN (`WORKFORCE_HR_FIN_LIST`) |
| `GET/PUT /internal/v1/mdm/persons/:personId/identity-documents` | ID card / passport ciphered in MDM (`PersonIdentityDocument`) |
| `POST /platform/v1/workforce/absences/:id/correct` + `POST …/cancel` | Approved absence: correction is a new SUBMITTED row; cancel needs a reason. Vacation plan `POST …/correct` snapshots lines and returns DRAFT; `POST …/cancel` |
| `POST …/timesheets/:id/autofill` | Chunked autofill + audit `TIMESHEET_AUTOFILL` |
| `GET /internal/v1/workforce/owners/:ownerUserId/assignments` | `workforce-registry.controller.ts` — S2S assignment list |
| `GET /internal/v1/workforce/organizations/:organizationId/assignments` | `workforce-registry.controller.ts` — S2S org assignments |
| `GET /internal/v1/workforce/organizations/:organizationId/picker` | `workforce-employment-picker.controller.ts` — S2S active employments for a satellite staff picker (name only; hotel `/api/housekeeping/personnel`) |
| `GET /v1/admin/mdm/persons` | `admin-mdm.controller.ts` — paginated directory (FIN/DOB/name/phone filters) |
| `GET /v1/admin/mdm/persons/dedup`, `POST …/dedup/dismiss` | suspected duplicates (ten hotel rules); UI `platform…/mdm/persons/dedup` |
| `POST /v1/admin/mdm/persons/lookup-by-fin\|resolve\|merge` | super-admin write; resolve polishes phone via `normalizePersonPhone` |
| `POST /internal/v1/mdm/persons/ops-profile/batch` | `mdm.controller.ts` — workforce batch display (+ `hrProfile` when grant allows) |
| `GET/PATCH /internal/v1/mdm/persons/:id/hr-profile` | `mdm.controller.ts` — grant-gated PersonHrProfile + PersonAddress |
| `POST /internal/v1/mdm/persons/workforce-resolve` | `mdm.controller.ts` — hire intake |
| `POST /portal/v1/mdm/access/session` | `mdm-consent-portal.controller.ts` |
| `GET /portal/v1/mdm/access/requests` | `mdm-consent-portal.controller.ts` |
| `POST /portal/v1/mdm/access/requests/:id/decide` | `mdm-consent-portal.controller.ts` |

Module: `platform/catalog/catalog-gateway.module.ts`. Client in satellites: `@era/satellite-kit` `platform-catalog.client.ts`.

See ADR: `docs/adr/platform-trial-hierarchy.md`, `docs/adr/orchestrator-workspace-launcher.md`, `docs/adr/orchestrator-platform-integration-gateway.md`.
