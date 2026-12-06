# Control plane SSO & satellite event bus

## Public hub (Orchestrator web)

Marketing and onboarding routes live on **Orchestrator web** (`NEXT_PUBLIC_ORCH_WEB_URL`, default `:3000`): `/login`, `/register`, `/register-org`, `/kafe`, `/pricing`, `/help`, `/terms`, `/partner`. Finance and satellites link out via `orchPublicHref()`; Finance `/pricing` and `/register*` redirect to Orch. Canonical FAQ: Orch `/help`. See [ECOSYSTEM_URLS.md](./ECOSYSTEM_URLS.md).

`POST /v1/public/kafe/onboard` (throttled, `@Public`) creates the CP user+org (`subscriptionPlan=kafe`, SHARED F&B endpoint) then S2S `POST {FNB_POS_API_URL}/api/internal/v1/kafe/bootstrap-owner` so the owner password works on satellite `/login` (not PIN). After signup the browser prefers HMAC SSO to the pool (`/sso/callback`); fallback is `/login?org={publicOrgNumber}`. Owner upgrade `POST /v1/fnb/edition/upgrade` sets `settings.edition=fnb` (signup source stays `kafe`, no new price line) and re-runs Sync; runtime-config then carries `edition: "fnb"`. F&B normalizes runtime-config `edition` to `kafe` or `fnb` and never derives hotel mode from it ([era-kafe-edition.md](adr/era-kafe-edition.md) §1a–§1b). Lab org ERA ID **100000** is seeded with the same subscription modules + bind/runtime-config (`npm run seed:lab-demo` in orchestrator).

## SSO (Epic A — Phase A complete)

### Satellite launch HMAC (industry apps)

- **Launch base URL (Wave 8):** owner Open resolves `baseUrl` from orchestrator `SatelliteEndpoint` via `GET /v1/satellites/launch-url?satelliteKey=…` (JWT + org context). Registry row wins; if missing/disabled, API falls back to `NEXT_PUBLIC_SATELLITE_*` / `ERA_*_ORIGIN` (local-dev). Client `satelliteUrlForItem()` remains a last-resort webpack-inlined fallback only — not production SoR. Super-admin still CRUD endpoints at `v1/admin/orgs/:orgId/satellite-endpoints`.
- **S2S peer base URL:** `GET /v1/internal/satellites/peer-endpoint?satelliteKey=` (Bearer `SATELLITE_EVENT_SERVICE_TOKEN` family + `X-Organization-Id`) → `{ baseUrl, source }`. Kit `resolvePeerSatelliteBaseUrl`. Used by Finance→Hotel CL `payment-applied`, Clinic/F&B/Retail→Hotel bridges. ADR [satellite-peer-url-resolution.md](adr/satellite-peer-url-resolution.md).
- **Mint:** `POST /auth/satellite-sso-ticket` (JWT required) — only for an **active membership** of the caller; `financeRole` comes from membership (not client default `OWNER`); includes one-time `jti`.
- **Payload v3 (preferred):** `email|organizationId|expiresAt|financeRole|jti` signed with `ERA_SSO_SHARED_SECRET`.
- **Payload v2:** `email|organizationId|expiresAt|financeRole` (still accepted).
- **Payload v1 (legacy):** `email|organizationId|expiresAt` — still verifies, but satellites **force** `financeRole=USER` (unsigned query role is ignored). See [SECURITY_HYGIENE_PROGRAM.md](./SECURITY_HYGIENE_PROGRAM.md) SEC-SSO-02.
- **Browser callback:** kit `SsoCallbackPage` (`/sso/callback`) must forward query `jti` (and `financeRole`) into `POST /api/auth/sso/exchange`. Dropping `jti` makes v3 HMAC fail as “Invalid SSO signature” even when secrets match.
- **Exchange:** satellite `POST /api/auth/sso/exchange` via `resolveVerifiedSsoFinanceRole` + `consumeSsoSignatureOnce` (SEC-SSO-01 process-local replay guard; Redis planned for multi-instance). The session org is the org named in the signed ticket on every topology; the exchange does not compare it with the process bind (`ERA_SATELLITE_ORGANIZATION_ID`). Module entitlement for that org is checked on each staff request. Hotel agency SSO (`POST /api/auth/agency-sso/exchange`) follows the same rule and scopes the agency lookup to the ticket org. See ADR [`saas-request-tenant-and-vendor-bridges.md`](adr/saas-request-tenant-and-vendor-bridges.md) §2. Ticket `organizationId` remains **UUID**. Local staff `/login` on SHARED (industry **and** `era-bank` ops) uses public `orgNo` (not UUID) — [`org-public-number-and-login-host.md`](adr/org-public-number-and-login-host.md). Finance/orch login do not use `orgNo`.

### Agency portal SSO (hotel B2B extranet)

- **ADR:** [`hotel-agency-portal.md`](adr/hotel-agency-portal.md). Identity SoR = orchestrator `AgencyPortalAccount` + `AgencyPropertyGrant` (not `OrganizationMembership`).
- **Mint:** orchestrator after agency password login + property pick — HMAC with `ERA_SSO_SHARED_SECRET`.
- **Payload:** `agency|{email}|{organizationId}|{agencyId}|{expiresAt}` (+ optional `|jti`). Distinct from owner/staff satellite launch.
- **Exchange:** hotel `POST /api/auth/agency-sso/exchange` → cookie `era_agency_session`. Must **not** map into `Hotel_Admin` / staff roles.
- **Scope:** `/agency/*` and `/api/agency/*` only; FO inbox uses staff session.

### Buyer portal SSO (Finance trade credit)

- **ADR:** [`finance-trade-credit-control.md`](adr/finance-trade-credit-control.md) §7.1. Identity SoR = orchestrator `BuyerPortalAccount` + `BuyerOrgGrant` (not staff membership, not hotel agency).
- **Mint:** orchestrator after buyer password login + org pick (`POST /buyer-portal/login`, `POST /buyer-portal/orgs/pick`) — HMAC with `ERA_SSO_SHARED_SECRET`.
- **Payload:** `buyer|{email}|{organizationId}|{counterpartyId}|{expiresAt}` (+ `|jti`). Distinct from owner/staff satellite launch and hotel agency SSO.
- **Exchange:** Finance `POST /api/auth/buyer-sso/exchange` → cookie `era_buyer_session`. Must **not** map into Finance OWNER/ADMIN/ACCOUNTANT or wholesale sales roles.
- **Scope:** Finance `/buyer/*` and buyer-scoped APIs only. UI entry: Orch `/buyer/login` → Finance launch URL.

- **Issuer:** `era-orchestrator` (`POST /auth/login`, `POST /auth/token/refresh`, `POST /auth/sso/exchange`, `POST /auth/finance-handoff`)
- **Consumer:** `era-finance-core` — `ControlPlaneAuthGuard` and `provisionFromControlPlane` both use `verifyControlPlaneAccessToken` (`ERA_JWT_SECRET` / JWKS, `iss`, `aud`)
- **Handoff:** browser → Orchestrator one-time Redis ticket (`POST /auth/finance-handoff`) → Finance `/auth/cp-handoff` redeems at Orchestrator → stores **CP access + refresh** in `sessionStorage` (`erafinance_cp_*`) → `POST /auth/cp-provision` mints Finance-local session (`erafinance_access_token`). Legacy `?token=` only when CP access JWT is still valid (also stored as CP access for billing proxies).
- **Super-admin:** handoff ticket falls back to the first Orchestrator membership when the JWT has no `organizationId`. Finance `cp-provision` for a normal owner **always** uses/provisions `claims.organizationId` (same UUID as Orchestrator). It must **not** attach the oldest Finance seed org. Super-admin without org may use the platform placeholder org. Fail closed if CP org provision fails. VÖEN is optional when provisioning from the control plane.
- **Finance login form:** if the local user is missing or has `sso:no-password`, Finance verifies email+password at Orchestrator `POST /auth/login` and then runs the same `cp-provision` path as workspace Open. A local bcrypt password is used only when one is actually set. After ensuring `currencies.code=AZN` (`organizations_currency_fkey`), a missing Finance row for the CP org UUID is provisioned — never silently remapped to Nafta/demo.
- **Dual browser tokens:** Finance ERP APIs use the Finance-local JWT. Control-plane proxies (`resolveApiUrl` → `/cp/v1/subscription`, billing, partner, …) use the CP JWT. A 401 from Orchestrator must **not** clear the Finance session or redirect to `/login` (soft-fail + optional `POST /cp/auth/token/refresh`).
- **Rollout:** set `ERA_AUTH_MODE=control-plane` on finance-core API (default `legacy` keeps `JwtAuthGuard` + DB validation)
- **Auth secret:** `ERA_JWT_SECRET` only (Finance `JWT_SECRET` removed). PII/audit use dedicated keys — see [ADR control-plane-jwt-keys](./adr/control-plane-jwt-keys.md).

### CP2 RS256 cutover (staging)

| Env | Orchestrator | Consumers (Finance, satellites) |
|-----|--------------|----------------------------------|
| Local Docker | `ERA_JWT_SIGNING_MODE=dual`, `ERA_JWT_RS256_JWK_FILE` (+ HS256 `ERA_JWT_SECRET`) | `ERA_JWT_VERIFY_MODE=dual`, `ERA_JWT_JWKS_URL=http://orchestrator:4000/.well-known/jwks.json` |
| Staging/prod | `ERA_JWT_SIGNING_MODE=rs256` or `dual`, `ERA_JWT_RS256_JWK` (private JWK JSON) | `ERA_JWT_JWKS_URL` pointing at Orchestrator JWKS |

**Smoke (staging):**

1. Orchestrator: configure `ERA_JWT_RS256_JWK` / `_FILE`; login returns RS256 `accessToken` when signing mode is `dual`/`rs256`.
2. Finance: `ERA_JWT_JWKS_URL=http://orchestrator:4000/.well-known/jwks.json` — CP guard and cp-provision accept RS256 tokens.
3. HS256 remains valid during dual period if `ERA_JWT_SECRET` is set on both sides.

JWKS endpoint: `era-orchestrator/apps/api/src/auth/well-known.controller.ts` (`GET /.well-known/jwks.json`). DELIVERY checkbox: [DELIVERY-ORCHESTRATOR.md](../era-orchestrator/doc/DELIVERY-ORCHESTRATOR.md) CP2.
- **Billing:** `ControlPlaneEntitlementGuard` runs after auth; `isOwner` from JWT for owner-only routes

## RBAC (Epic A2 — orchestrator source of truth)

**Source of truth:** `era-orchestrator` for identity, org membership, **`OWNER`**, transfer ownership, access requests, ownership disputes.

Finance keeps **domain policy** guards (e.g. PROCUREMENT cannot Post ledger). With `ERA_AUTH_MODE=control-plane`, roles come from JWT claims.

When `ERA_CONTROL_PLANE_RBAC_PROXY=true` (default), Finance forwards RBAC mutations to orchestrator while preserving legacy route paths for clients.

| Claim / API | Used by |
|-------------|---------|
| `organizationId`, `role`, `roles[]`, `isOwner` | Finance API guards, satellite SSO session |
| `GET /memberships` | Bearer — list orgs for switcher |
| `POST /auth/switch-organization` | Bearer + `{ organizationId }` — new tokens |
| `BUSINESS_OWNER` (satellite alias) | Mapped from `OWNER` or `DIRECTOR` via `executeSatelliteSsoExchange` |

### Orchestrator RBAC endpoints (canonical)

| Method | Path | Role | Description |
|--------|------|------|-------------|
| POST | `/auth/join-org` | Authenticated user | Request access to org by VÖEN (`taxId`, optional `message`) |
| GET | `/team/access-requests` | `OWNER`, `ADMIN` | List pending join requests for active org |
| POST | `/team/access-requests/:id/approve` | `OWNER`, `ADMIN` | Approve request; body `{ role? }` |
| POST | `/team/access-requests/:id/decline` | `OWNER`, `ADMIN` | Decline request |
| POST | `/organizations/transfer-ownership` | `OWNER` | Transfer org ownership `{ newOwnerUserId }` |
| POST | `/admin/organizations/:organizationId/disputes` | Super-admin | Open ownership dispute |
| GET | `/admin/organizations/:organizationId/disputes` | Super-admin | List disputes for org |
| GET | `/admin/organizations/:organizationId/security-state` | Super-admin | Org freeze / dispute mode |
| PATCH | `/admin/organizations/:organizationId/disputes/:disputeId/status` | Super-admin | Update dispute status |
| POST | `/admin/organizations/:organizationId/disputes/:disputeId/execute` | Super-admin | Execute approved transfer |
| GET | `/public/disputes/:id/meta` | Public + token | Counter-claim metadata |
| POST | `/public/disputes/:id/counter-claim` | Public + token | Record incumbent counter-claim |

Finance proxy routes (same Bearer token, forwarded when `ERA_CONTROL_PLANE_RBAC_PROXY=true`):

- `POST /api/auth/join-org`
- `GET /api/team/access-requests`
- `POST /api/team/access-requests/:id/approve|decline`
- `POST /api/organizations/transfer-ownership`

See [SATELLITE_DOCUMENTATION.md](./SATELLITE_DOCUMENTATION.md) § Identity & RBAC.

### JWT access token payload (orchestrator → Finance)

```json
{
  "sub": "<user-uuid>",
  "email": "user@example.com",
  "organizationId": "<org-uuid>",
  "role": "OWNER",
  "roles": ["OWNER"],
  "isOwner": true,
  "isSuperAdmin": false,
  "iss": "era-orchestrator",
  "aud": "era-finance-core"
}
```

Login response also includes `refreshToken` and `claims` mirror.

### Satellite SSO session (`@era/satellite-kit`)

Industry apps call **`executeSatelliteSsoExchange(body, prisma)`** from `packages/satellite-kit/src/auth/sso-exchange.ts`.

After `POST /api/auth/sso/exchange` on a satellite, session JWT includes:

- `role` — mapped satellite code (`BUSINESS_OWNER` or `SATELLITE_OPERATOR`)
- `roles[]` — includes both when owner
- `organizationId`, `isOwner`, `financeRole`

Use `requireRole(session, 'BUSINESS_OWNER')` for executive routes (pilot: `era-retail-pos/app/executive`).

**Platform super-admin only via SSO (SEC-AUTH-04, SEC-AUTH-15).** A satellite session is a platform super-admin only when the SSO exchange minted it (`sso: true`, `ssoSource: "orchestrator"`, `financeRole` present) and the verified ticket e-mail is on `PLATFORM_SUPER_ADMIN_EMAILS`. The allow-list is empty in every environment when that variable is unset — there is no baked-in default — so nobody is a platform super-admin until an operator sets it. Local password and PIN sessions never receive the role, even when their login or e-mail matches the list. `executeSatelliteSsoExchange` maps an allow-listed ticket e-mail to `BUSINESS_OWNER`; `sessionHasRole` and `resolvePlatformCapabilities` then grant owner capabilities from those claims. Tenant user create/update rejects a login or e-mail that equals an allow-list entry with `409 RESERVED_IDENTITY`. An existing local row that already matches is left in place and logs `RESERVED_IDENTITY_LOCAL_LOGIN` (user id and organization id only) on password login.

### RBAC / memberships on industry satellites (hybrid)

Industry apps **do not** expose orchestrator RBAC routes locally (`join-org`, `access-requests`, `transfer-ownership`, `GET /memberships` → **N/A** in matrix §2.1).

| Контур | Где | Пример |
|--------|-----|--------|
| **Платформа** | Orch membership → Finance SSO → `executeSatelliteSsoExchange` | OWNER/DIRECTOR → `BUSINESS_OWNER`; ADMIN/ACCOUNTANT → `PLATFORM_MEMBER` + `financeRole` in JWT |
| **Операции** | Локальная БД спутника | FB `FB_WAITER`, hotel reception — без `financeRole` |

`@era/satellite-kit`: `resolvePlatformCapabilities`, `PlatformAccountBar` (deep links to Finance team/billing), `assertIndustryModuleActive`. Локальный официант **не** получает join-org / billing UI.

Hot + FB: гибрид — local login для ops; SSO для владельца/бухгалтера с Finance launcher.

**Satellite grants in the staff token (Variant A).** Hotel, F&B, clinic, bank, retail, CRM, wholesale, auto, construction and logistics sign `permissions[]` (catalog keys `screen:` / `api:` / `admin:`) into the staff JWT on local login and on `POST /api/auth/sso/exchange`, taken from the local `Role.permissionsJson` row. `POST /api/auth/session/refresh-permissions` re-signs after an `/admin/access` save. A missing claim means no grants (fail-closed); only platform super-admin and OrgOwner (`BUSINESS_OWNER`) bypass. The SSO payload itself is unchanged: the satellite maps the ticket to a local role and reads the grants from its own DB. ADRs `docs/adr/*-domain-permissions-and-rbac.md`.

### Billing SOFT/HARD block (Finance + industry satellites)

| Contract | Detail |
|---|---|
| `POST /internal/v1/entitlements/validate` | Body `{ organizationId, method, path, userId? }` → `{ allowed, billingStatus, code?, message?, httpStatus? }`. Bearer: `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`, `CONTROL_PLANE_SERVICE_TOKEN` or `SATELLITE_EVENT_SERVICE_TOKEN` |
| Satellite gate | `readSatelliteStaffSession` → `assertSatelliteBillingAllows`; denied → `SatelliteBillingBlockedError` → HTTP 402 `{ error, code, billingStatus }` (`BILLING_SOFT_BLOCK_EXPORTS`, `BILLING_HARD_BLOCK_READ_ONLY`); orchestrator down + no cache + write → 503 `BILLING_STATUS_UNAVAILABLE` |
| Request stamps | The mutation-audit interceptor reads the Express URL (`originalUrl`). A client-sent `x-era-pathname` is not the source. Satellites that still wrap a handler in `runWithNestHttp` also stamp that header on the ALS frame. |
| Banner | `GET /api/platform/billing-status` (kit route, re-exported per satellite) → `{ billingStatus, readOnly, exportsBlocked }` |
| Super-admin coverage | `PATCH /v1/admin/organizations/:id/billing-coverage { coveredUntil: "YYYY-MM-DD" \| null }` → `billingCoveredUntil` + `expiresAt`, status `ACTIVE` |

ADR: [billing-enforcement-satellites.md](adr/billing-enforcement-satellites.md).

## Events (Epic B — Phase A complete)

1. Satellite domain action → typed event in `@era/contracts`
2. `POST http://orchestrator:4100/api/v1/satellite-events` (hotel default `ERA_EVENT_GATEWAY_MODE=orchestrator`)
3. Orchestrator validates with `isSatelliteEvent()` and enqueues BullMQ `era-satellite-events`
4. Finance `SatelliteEventWorker` routes by `type` via `SatelliteEventDispatchService`

Local dev stub: each industry app exposes `POST /api/events/dispatch` (forwards to orchestrator when configured). The service token is required. `organizationId` is taken from the request context (`x-era-organization-id`), not from the JSON body and not from the process bind; an empty context returns 400.

**S2S org header.** Kit staff middleware drops a client-sent `x-era-organization-id` (and `x-user-id`, `x-user-role`) on every path and stamps them from the verified token on staff paths. Only `serviceApiPrefixes` keep the caller's org header, because their handler checks a service secret first: `/api/events/dispatch`, `/api/internal/*` (all apps), clinic `/api/capacity/summary` (`CLINIC_BRIDGE_SECRET`; the hotel proxy `GET /api/clinic/capacity` sends its session org). Hotel POS-bridge paths (`x-pos-bridge-secret`) stay a separate trusted branch in hotel middleware. Internal MDM (`internal/v1/mdm`) still reads `organizationId` from the JSON body. When that field is empty, the controller copies it from the query string, then from `x-organization-id`, before the handler runs.

Env: see root `.env.example` (`SATELLITE_EVENT_SERVICE_TOKEN`, `ERA_SATELLITE_ORGANIZATION_ID`, etc.).

**Organization bind (appliance / on-prem):** after Connect + saving `SatelliteEndpoint` base URLs, Super-admin **Sync satellite bindings** calls `POST /v1/admin/orgs/:orgId/sync-satellite-bindings`, which fan-outs to each industry key in `INDUSTRY_SATELLITE_KEYS` (includes `industry_banking`) plus `finance_core` → `POST /api/internal/v1/organization/bind` (Bearer `SATELLITE_EVENT_SERVICE_TOKEN`). Bank surfaces: `era-bank`, `era-bank-dbo`, `era-bank-core` (Nest path excluded from `/api/v1` prefix so Sync URL matches). Persistence: runtime + DB table `_era_organization_bind` + `.data/organization-bind.json`. Boot: `onSatelliteBoot({ prisma })` hydrates bind (+ runtime config) before first request. Production refuses silent `demo-org`. **Deny:** missing/wrong Bearer → **401** (`assertEnvServiceToken`). ADR: [`docs/adr/satellite-organization-bind.md`](adr/satellite-organization-bind.md).

**Desired-state runtime config (industry API — Wave 2+6):** same Sync also POSTs `POST /api/internal/v1/runtime-config` (event URL, public base URL, PSA emails, SSO shared secret ≥16, event token, `activeModules` / optional `hotelModules`, optional `deploymentTopology` + `edition`, optional **`orgProfile`** branding snapshot — CP-ORG-PROFILE-01). Receivers: hotel/clinic/fnb + thin industry (retail/crm/auto/construction/wholesale/logistics) + bank/dbo + Finance Nest + bank-core Nest (absolute `/api/internal/v1/*`, excluded from `/api/v1` prefix). Kit store: `_era_runtime_config` + `.data/runtime-config.json`; env = bootstrap override. Finance Nest resolves orch URL via `@era/satellite-kit` `resolveOrchestratorBaseUrl()` (memory first; `CONTROL_PLANE_URL` install bootstrap). `deploymentTopology` is informational — never skip tenant filter. Boot: Next `instrumentation.ts` / Nest bootstrap via `onSatelliteBoot`. **Owner module/bundle toggle, connect-satellite, admin module patch, and related billing writers** also best-effort `syncForOrg` after `activeModules` changes ([ADR](adr/billing-module-change-satellite-sync.md)); response may include `synced: false` when push fails. F&B desired-state pull can call `onSharedOrgSnapshot` to heal `fnbOrgProfile`. **Deny:** missing Bearer → **401**; `ssoSharedSecret` shorter than 16 → **400** (Zod / class-validator); orch Sync omits secrets `<16` rather than pushing them.

**Org profile S2S (CP-ORG-PROFILE-01):** SoR is OrgOwner `/workspace/organization`. Pull snapshot: `GET /internal/v1/organizations/:id/profile-snapshot` (Bearer `SATELLITE_EVENT_SERVICE_TOKEN`). Finance publishes primary bank summary: `PATCH /internal/v1/organizations/:id/profile-bank-line` body `{ bankLine: string | null }` (same token; best-effort from Finance bank CRUD). Consumers: Finance invoice print, hotel letterhead, clinic print header, F&B/Retail pay `printChrome` (org snapshot + optional `Outlet` contact overlay). ADR [cp-organization-profile-and-branding.md](adr/cp-organization-profile-and-branding.md).

**Entitlement fail-closed (Wave 9):** satellites use `*-module-gate.ts` / `requireSatelliteModule` — inactive module → 403 (ops) or cron skip. Kit `ERA_DEV_UNLOCK_ALL_MODULES=1` is ignored when `NODE_ENV=production` (prod refuses DEV unlock). **Request org as an argument** (the staff session org from the signed token) — not ALS `enterWith` across Next `await`, not the process bind (kit `requireSatelliteModule`: explicit org, else ALS, else 403). Kit `assertEntitled` via CP snapshot; `GET /internal/v1/subscription/snapshot` accepts `SATELLITE_EVENT_SERVICE_TOKEN` as well as the control-plane token. Host `npm run dev` rewrites Compose DNS (`http://orchestrator:4000`) to `http://127.0.0.1:4000` so entitlement snapshot works outside Docker. Compose images set `ERA_IN_DOCKER=1` and `NODE_ENV=production` so that rewrite **does not** run in the clinic container (loopback inside the container is not the orchestrator). Sync runtime-config `activeModules` is cache when CP is unreachable. The module gate runs inside each app's `getSatelliteSession()` for the token org; `assert*Entitled` helpers are removed (staff session standard, [ADR §2](./adr/saas-request-tenant-and-vendor-bridges.md#2-request-tenant-shared-law)). AC entitlement notes stay 🟡 (not Scaffold ✅).

**PlacementBatch (Wave 2):** Super-admin `POST/GET /v1/admin/orgs/:orgId/placement-batches` (Start → `PROVISION` + `recipeJson` + `PlacementProcessLog`; targetHost required); legacy `placement-jobs`; service advance. Host agent `GET /v1/placement-agent/jobs` + `POST …/report-provision` → `CONFIGURE` (`scripts/era-placement-agent.mjs`, lab/compose probe). Direct SHARED↔ONPREM → `REJECTED`. Non-hotel export fail-closed. **Not** live dump/migrate. Live SHARED pool ops still open. ADR: [`docs/adr/deployment-topology.md`](adr/deployment-topology.md).

**Finance → Orchestrator credentials (canonical names):** prefer `CONTROL_PLANE_SERVICE_TOKEN`; accept alias `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` (same value). Base URL: kit runtime-config → `ORCHESTRATOR_INTERNAL_URL` / `CONTROL_PLANE_URL` / `ORCHESTRATOR_URL` bootstrap. Health `GET /api/health` reports booleans only (`controlPlane.*Configured`, `pii*Configured`) — never secret values. Industry satellites resolve deployment org via `satelliteOrganizationId()` (bind Sync), not module-level `process.env.ERA_SATELLITE_ORGANIZATION_ID`.

### All 13 ingress event types — worker status

Validated on orchestrator ingress by `isSatelliteEvent()` in [`packages/era-contracts/src/events/satellite-event.ts`](../packages/era-contracts/src/events/satellite-event.ts). Finance routes each `type` in `SatelliteEventDispatchService`.

| Type | Satellite | Finance worker | Result |
|------|-----------|----------------|--------|
| `SATELLITE_HOTEL_RESERVATION_COMPLETED` | era-hotel-pms | `handleHotelReservation` | No revenue journal. Revenue is the day document. Payload has no payment method (removed 2026-10-15); tenders come from the day document |
| `SATELLITE_HOTEL_NIGHT_AUDIT_CLOSED` | era-hotel-pms | `handleHotelNightAudit` | One NAS day document `hotel-na:{date}`: sku sale lines (folio, paid front cash, housekeeping at price 0), no-sku `revenueLines`, tender split. A recipe writes off components. A good with no recipe is written off itself. A missing catalog sku is rejected and stored. The hotel day still closes. The accountant posts the same document from Finance `/reporting/hotel-day-documents` |

**Hotel revenue split (room vs add-on):** PMS folio charges carry a `RevenueCode` (`ROOM`, `FOOD`, `MEDICAL`, …). The dynamic pricing engine (`quoteStay` in `era-hotel-pms`) emits quotes with separate **Room Revenue** and **Add-on Revenue** lines so each posts to the correct code. Night audit sends `saleLines` (sku, quantity, amount) for folio lines, paid front-cash lines, and housekeeping consumption that have a Finance sku. Housekeeping amount is 0. `revenueLines` are only the lines without a sku. Revenue for a sku comes from `Product.revenueAccountCode` on the hotel organization. A good with no recipe is written off itself. The document does not post a second revenue journal for checkout. See ADR [hotel-dynamic-rate-plans.md](./adr/hotel-dynamic-rate-plans.md).

**Elektraweb live bridge (Nafta dual-run):** temporary browser extension mirrors guests/reservations/open folio into `era-hotel-pms` while FO SoT remains Elektraweb. Ingest must emit the same hotel→clinic lifecycle events as native check-in (`SATELLITE_HOTEL_GUEST_CHECKED_IN` / `OUT`, `ROOM_CHANGED`, `SANATORIUM_BOOKING_CREATED`, `STAY_PRODUCT_CHANGED`) — not Prisma-only upsert. **FOCP / reservation list rows do not carry guest sex or birth date** — those come from Guest Card ingest (`QA_HOTEL_GUEST_RECORD` / `guest-card-simple`); check-in payload may include optional `sex` + `birthDate` (YYYY-MM-DD) for clinic fill-not-clear. During dual-run do **not** emit `SATELLITE_HOTEL_NIGHT_AUDIT_CLOSED` from ERA for mirrored stays. The hotel enforces that: while `ElektrawebBridgePolicy.inboundEnabled` is true, the orchestrator branch logs the night-audit event `SKIPPED` and does not publish it. Extra SPA tickets stay in Elektraweb until hotel hour X (charge at **issue ticket**, not `COMPLETED`; walk-in extras → house folio `TIBB AMBULATOR FOLIO`, not Cash Office). **SaaS Wave 1:** property ids and dual-run flags are per org (Super-Admin `ElektrawebBridgePolicy` / `ClinicCutoverPolicy` + Sync); ingest/outbox org from JWT/body — [saas-request-tenant-and-vendor-bridges.md](./adr/saas-request-tenant-and-vendor-bridges.md). Docs: [inbound ADR](./adr/hotel-elektraweb-live-bridge.md) · [reverse extras](./adr/hotel-elektraweb-reverse-folio-post.md) · [ops guide](../era-hotel-pms/doc/ELEKTRAWEB-LIVE-BRIDGE.md).

**Person-level FO ops (not stay checkout):** `SATELLITE_HOTEL_GUEST_DEPARTED` (required `payload.paxKey`) closes **one** clinic episode; `SATELLITE_HOTEL_GUEST_MOVED` retargets stay/room for that pax only. Do **not** emit stay `GUEST_CHECKED_OUT` for companion departure while other pax remain in-house — [hotel-reservation-card-and-party-ops.md](./adr/hotel-reservation-card-and-party-ops.md) D4/D6. Orchestrator clinic fan-out (`isClinicLifecycleEvent`) **must** include DEPARTED and MOVED alongside check-in/out / room / stay-product. Clinic `POST /api/integration/hotel-lifecycle` calls `enterRequestTenant(event.organizationId)` before any Prisma write (including `ProcessedEvent`). A bridge route that queries first fails closed inside the request: the process organization is not a fallback. Gate: `npm run check:bridge-tenant-bind`.
| `SATELLITE_HOTEL_INVOICE_ISSUED` | era-hotel-pms | `handleHotelInvoiceIssued` | Draft sales invoice in Finance |
| `SATELLITE_HOTEL_CITY_LEDGER_SNAPSHOT` | era-hotel-pms | `handleHotelCityLedgerSnapshot` | Agency city-ledger snapshot persisted (`AgencyCityLedgerSnapshot`); read on Finance counterparty |
| `SATELLITE_HOTEL_AGENCY_COMMISSION_PAYABLE` | era-hotel-pms | `handleHotelAgencyCommissionPayable` | Agency commission payable AP snapshot (`AgencyCommissionPayableSnapshot`); not City Ledger AR. Hotel pay refused (`FINANCE_ONLY_COMMISSION_PAY`); Finance pay with `hotelCommissionBatchId` → hotel `commission-paid`; offset → `commission-offset-applied` — ADR [hotel-agency-commission-payable.md](./adr/hotel-agency-commission-payable.md) |
| `SATELLITE_HOTEL_STAY_PRODUCT_CHANGED` | era-hotel-pms | skip (clinic lifecycle) | Fan-out to clinic remaining replan; payload: `globalPersonId`, `roomNumber`, stay dates, `newProgramCode`; Finance no-op |
| `SATELLITE_RETAIL_SALE_COMPLETED` | era-retail-pos | `handleRetailSale` | GL + draft invoice for a standalone cashier. A Nafta department is skipped; the hotel day document posts it |
| `SATELLITE_RETAIL_SHIFT_CLOSED` | era-retail-pos | `handleRetailShiftClosed` | Cash recon log (meta only) |
| `SATELLITE_FB_SALE_COMPLETED` | era-fnb-pos | skip for a Nafta department | Standalone local cashier still emits the event. A department (`revenueRouting=PARENT` or Front Cash) does not |
| `SATELLITE_FB_SHIFT_CLOSED` | era-fnb-pos | skip for a Nafta department | Standalone shift close still emits. A Nafta department does not |
| `SATELLITE_FB_STOCK_CONSUMPTION_COMPLETED` | era-fnb-pos | `handleFbStockConsumption` | **E8 on pay:** WIP/COGS when a ticket is paid (`FnbSetting` `stock.consumptionEnabled`). Standalone cashier only. A Nafta department is skipped; hotel night-audit **day document** writes off the recipe. Buffet food cost attribution (residual/HYBRID) is a separate Finance cost run — [ADR](./adr/fnb-buffet-cost-attribution.md) |
| `SATELLITE_LOGISTICS_TRIP_COMPLETED` | era-logistics | `handleLogisticsTrip` | GL posting |
| `SATELLITE_CONSTRUCTION_PROGRESS_ACT_APPROVED` | era-construction | `handleConstructionAct` | GL + draft invoice |
| `SATELLITE_CONSTRUCTION_ESTIMATE_PACKAGE_APPROVED` | era-construction | `handleConstructionEstimateApproved` → `seedSovFromEstimatePackage` | Contract SOV seed when `financeContractId` + `lines[]`; idempotent commitment; skip manual SOV; no auto-GL. Known to orch via `isSatelliteEvent` (with change-request ops). |
| `SATELLITE_CRM_LEAD_CONVERTED` | era-crm | `handleCrmLead` | GL + draft invoice |
| `SATELLITE_CRM_VISIT_LOGGED` | era-crm | `handleCrmVisitLogged` | Activity log (meta only) |
| `SATELLITE_CRM_MESSAGE_RECEIVED` | era-crm | (consumers TBD) | Bidirectional inbox inbound |
| `SATELLITE_CRM_MESSAGE_SENT` | era-crm | (consumers TBD) | Outbound message |
| `SATELLITE_CRM_CALL_STARTED` / `SATELLITE_CRM_CALL_ENDED` | era-crm | (consumers TBD) | Telephony |
| `SATELLITE_CRM_LEAD_CAPTURED` | era-crm | (consumers TBD) | Form / unsorted capture |

**Shipped v3.0 (2026-07-02):** `SATELLITE_CRM_LEAD_CONVERTED` payload includes `partyKind`, `taxId`, `companyName`, contact fields, `activitySector`, `prospectType`; Finance `handleCrmLead` calls `findOrCreateByVoen` / `findOrCreateIndividualForCrm`. ADR [crm/crm-lead-party-model-and-prospect-import.md](./adr/crm/crm-lead-party-model-and-prospect-import.md).

**Integrations wave (2026-11-25):** message/call/lead-captured event constants in `@era/contracts`; inbound webhooks on CRM `/api/integrations/hooks/:provider/:publicId` (not orch notifications webhook). ADR [crm/01-integrations-architecture.md](./adr/crm/01-integrations-architecture.md).
| `SATELLITE_AUTO_WORK_ORDER_COMPLETED` | era-auto-service | `handleAutoSto` | GL + draft invoice |
| `SATELLITE_CLINIC_VISIT_COMPLETED` | era-clinic | `handleClinicVisit` | GL + draft invoice for a standalone clinic. A Nafta department is skipped |
| `SATELLITE_CLINIC_PROCEDURE_COMPLETED` | era-clinic (auto-complete at `endsAt`, not at check-in) | procedure / folio dispatch | Standalone: tariff and TTK lines to Finance. A Nafta department is skipped; stock moves with the hotel day document. Retail HTTP write-off does not publish an event |
| `SATELLITE_CLINIC_WARD_DAY_CHARGE` | era-clinic cron | `handleClinicWardDayCharge` | GL + draft invoice for a standalone clinic. A Nafta department is skipped |
| `SATELLITE_CLINIC_LAB_ORDER_COMPLETED` | era-clinic | `handleClinicLabOrder` | GL + draft invoice for a standalone clinic. A Nafta department is skipped |
| `SATELLITE_WHOLESALE_ORDER_CONFIRMED` | era-wholesale | `handleWholesaleOrder` | GL + draft invoice |

**Hotel outbound only** (custom ERP webhooks on `HotelProfile.integrationSettingsJson`; not in `isSatelliteEvent`): `SATELLITE_HOTEL_FOLIO_CHARGE_POSTED`, `SATELLITE_HOTEL_FOLIO_PAYMENT_RECEIVED`, `SATELLITE_HOTEL_FOLIO_CHARGE_VOIDED`, `SATELLITE_HOTEL_MASTER_DATA_SYNC`, `SATELLITE_HOTEL_PAYMENT_FISCALIZED`. See [HOSPITALITY_FINANCE_BOUNDARY.md](./HOSPITALITY_FINANCE_BOUNDARY.md).

Idempotency: table `satellite_events_processed` — replay same `correlationId` → skip (no duplicate postings).

Implementation: [`satellite-event-dispatch.service.ts`](../era-finance-core/apps/api/src/integration/satellite-event-dispatch.service.ts).

### Settlement hub HTTP bridge (Nafta unified Front Cash)

When org `settlementPolicy.settlementHub=HOTEL_FRONT_CASH` (see [unified-settlement-hub.md](./adr/unified-settlement-hub.md)):

| Direction | Endpoint | Auth |
|-----------|----------|------|
| fb-pos / clinic → hotel | `POST /api/settlement/pending` | `POS_BRIDGE_SECRET` / `x-pos-bridge-secret` |
| clinic → hotel (dual-run extras) | `POST /api/integrations/elektraweb-bridge/outbox` | same POS secret; widget drains with bridge JWT |
| hotel → fb-pos / clinic | `POST /api/integration/settlement-confirmed` | same secret; clinic body includes `organizationId` (`sourceOrgId`) and binds it before Prisma |
| Front Cash UI | `GET /api/settlement/pending`, `POST …/[id]/pay`, `POST …/[id]/void` | session + `api:folio.payment` / `api:folio.void` |

Policy snapshot: orchestrator `GET /v1/subscription/me` → `settlementPolicy` (`deferWalkInToHub`, `pendingSettlementNaPolicy`). Client: `@era/satellite-kit` `resolveSettlementPolicy`, `shouldDeferWalkInToHub`.

Night audit on hotel-pms blocks when open pending count > 0 and `pendingSettlementNaPolicy=BLOCK` (default Nafta).

### Bank Core events (`industry_banking` / `era-bank-core`)

Implemented in `packages/era-contracts/src/events/banking.events.ts`:

| Type | Consumer |
|------|----------|
| `SATELLITE_BANK_GL_DAILY_SUMMARY` | Finance worker → summarized NAS journal (idempotent by business date) |
| `SATELLITE_BANK_ACCOUNT_OPENED` | Analytics (planned) |
| `SATELLITE_BANK_LOAN_DISBURSED` | Analytics (planned) |
| `SATELLITE_BANK_PAYMENT_POSTED` | Analytics (planned) |
| `SATELLITE_BANK_AML_ALERT_RAISED` | Compliance hub (engine publish on alert) |
| `SATELLITE_BANK_REG_REPORT_EXPORTED` | Analytics (engine publish on reg export) |
| `SATELLITE_BANK_DBO_PAYMENT_SIGNED` | Analytics (engine publish on DBO sign) |
| `SATELLITE_BANK_CARD_ISSUED` | Analytics (engine publish on issue) |
| `SATELLITE_BANK_CARD_TXN_DECLINED` | Platform notify (optional) |
| `SATELLITE_BANK_TREASURY_GAP_SNAPSHOT` | Analytics (engine publish on GAP run / EOD) |

**These are non-money events only** — notifications, analytics, reconciliation, and summarized corporate-journal handoff to finance. **Money never flows over the event bus**; all bank postings are ACID inside `bank-core` (ADR [era-bank-core.md](./adr/era-bank-core.md) D6). Inbound `STAFF_PROVISIONED` / `STAFF_DEACTIVATED` reuse the HR contract family. Spec: [era-bank-core/TZ.md](../era-bank-core/TZ.md) §9.

## Reference data (FX, calendar, HS)

Internal ERA apps consume **era-data-hub** via service token (`DATA_HUB_SERVICE_TOKEN`), not the satellite event bus.

| Data | Hub API | Primary consumers | Industry path |
|------|---------|-------------------|---------------|
| CBAR FX | `/registry/v1/fx/*` | finance-core, bank-core | Orchestrator `GET /platform/v1/catalog/fx/convert` via satellite-kit (`platformFxConvert`; legacy alias `financeFxPreview` until W2) |
| Production calendar | `/registry/v1/calendar/*` | finance HR, bank EOD | Orchestrator `GET /platform/v1/catalog/calendar/*` via satellite-kit; hotel auto-BAR bulk |
| HS tariffs | `/registry/v1/hs/*` | finance customs | Finance deep link only |
| VÖEN directory | `/registry/v1/companies/:voen` | finance voen-preview | Orchestrator `GET /platform/v1/catalog/companies/:voen` via satellite-kit |
| ICD-10 (WHO 2019) | — (not on data-hub) | clinic | Orchestrator `GET /platform/v1/catalog/icd10` **in-process** from shared generator (`platformIcd10Search`); clinic local `IcdCode` + optional sync. **Not** a data-hub proxy |

### Workforce policy (platform read — Wave 3)

| Endpoint | Auth | Response |
|----------|------|----------|
| `GET /platform/v1/workforce/policy?satelliteKey=` | Bearer `SATELLITE_EVENT_SERVICE_TOKEN` + `X-Organization-Id` | `{ hireMode: "cp_workforce" \| "disabled", workforceModuleActive, hrModuleActive, satelliteEntitled }` |

Client: `@era/satellite-kit` `fetchWorkforcePolicy`. Clinic SatAdmin: `GET /api/admin/workforce-policy` (session BFF).

**Satellite staff picker (housekeeping link):** hotel `GET /api/housekeeping/personnel` calls orchestrator `GET /internal/v1/workforce/organizations/:organizationId/picker` with `SATELLITE_EVENT_SERVICE_TOKEN`. Returns active CP employments `{ items: [{ id, globalPersonId, name }] }` (MDM display name, no rates). Finance `Employee` is the payroll mirror only and is not the picker source.

ADR: [workforce-identity-and-hr-provisioning.md](./adr/workforce-identity-and-hr-provisioning.md). · [fx-rates-ecosystem.md](./adr/fx-rates-ecosystem.md) · [production-calendar-ecosystem.md](./adr/production-calendar-ecosystem.md) · Consumer guide: [era-data-hub/doc/DATA-HUB-CONSUMER.md](../era-data-hub/doc/DATA-HUB-CONSUMER.md).

Readiness snapshot: [READINESS_MATRIX.md](./READINESS_MATRIX.md).

## MDM natural-person identity (internal API)

**SoR:** Orchestrator `era_mdm` — `GlobalNaturalPerson` + `PersonIdentifier`. Person core stores **name parts** (`firstName` / `middleName` / `lastName` ciphers + denorm `fullName`), **`sex`** (`MALE` \| `FEMALE` \| `UNKNOWN`; no OTHER), **`birthDate`**, and **`nationality`** as ISO citizenship. Satellites store **`globalPersonId`** for identity links; identifier values in MDM. Hotel `Guest` retains documented **ops cache** (not plaintext FIN/passport after W4) including gender/DOB cache — [hotel-guest-pii-ops-cache.md](./adr/hotel-guest-pii-ops-cache.md). Canon: [era-mdm-natural-person-identity.md](./adr/era-mdm-natural-person-identity.md).

**Auth:** `Authorization: Bearer` with `MDM_INTERNAL_SERVICE_TOKEN` (alias `SATELLITE_EVENT_SERVICE_TOKEN` in some apps).

**Canonical client:** `linkPersonIdentity` in `@era/satellite-kit` — resolve-or-create (writes name parts + sex/DOB when provided). Accepts `firstName`/`middleName`/`lastName` and/or legacy `fullName`. Pass `globalPersonId` to fill an existing person. Fill-not-clear per field.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/internal/v1/mdm/health` | Liveness |
| POST | `/internal/v1/mdm/persons/lookup-by-fin` | Consent-aware read / prefill (name parts + fullName + sex + birthDate when granted) |
| POST | `/internal/v1/mdm/persons/resolve` | Find-or-create (FIN / passport / VNJ + name parts or fullName + optional sex/birthDate); `globalPersonId` updates that row |
| GET | `/internal/v1/mdm/persons/:id/ops-profile` | Masked identifiers + name parts + fullName + sex + birthDate |
| POST | `/internal/v1/mdm/persons/merge` | Foreigner → citizen (explicit workflow) |
| POST | `/internal/v1/mdm/organizations/register` | VÖEN → `GlobalLegalEntity` |

**Super-admin MDM (JWT + SuperAdminGuard, not service token):**

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/v1/admin/mdm/persons` | Paginated directory (`fin`, name parts/`fullName`, `phone`, `birthDate`, `includeMerged`); decrypts name for operators |
| POST | `/v1/admin/mdm/persons/lookup-by-fin` | Exact FIN lookup |
| POST | `/v1/admin/mdm/persons/resolve` | Resolve/create |
| POST | `/v1/admin/mdm/persons/merge` | Merge duplicates |
| GET | `/v1/admin/mdm/persons/:id/identifiers` | Identifier rows |

**Clinic cutover `#21` glue (hotel stay → MDM person):** clinic wizard calls hotel `GET /api/internal/v1/stays/by-external-ref?externalRef=&organizationId=` (Bearer `SATELLITE_EVENT_SERVICE_TOKEN`) then `linkPersonIdentity` with that `globalPersonId` so re-import does not mint a second person. Import hotel guests/reservations before clinic patients.

### Holdings (S2S)

**Auth:** `Authorization: Bearer` + optional `x-service-token` (`ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` / `SATELLITE_EVENT_SERVICE_TOKEN`).

User JWT composition API: `v1/holdings/*` (create, attach org, members). Web: Orchestrator `/holdings`. ADR: [holdings-control-plane.md](./adr/holdings-control-plane.md).

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/internal/v1/holdings?userId=` | Holdings where user may view consolidated reports |
| GET | `/internal/v1/holdings/:id?userId=` | Composition + `canViewReports` for Finance consolidation |

**Finance consumer:** `GET /api/holdings`, reporting under `/api/holdings/:id/*` — live-lookup CP, no local holding SoT.

**MDM satellite proxies:** `POST /api/mdm/person-lookup` (hotel, clinic), `POST /api/mdm/person-merge` (SatAdmin).

**HR events:** `STAFF_PROVISIONED` payload includes `globalPersonId` when Finance employee is MDM-linked ([workforce-identity ADR](./adr/workforce-identity-and-hr-provisioning.md)).

**CP workforce absence events (Plan A):** Orchestrator → `era-satellite-events` → Finance worker when `hr_full`:

| Event | Purpose |
|-------|---------|
| `WORKFORCE_ABSENCE_APPROVED` | Upsert Finance `Absence` mirror (`cpAbsenceId`) |
| `WORKFORCE_ABSENCE_UPDATED` | Update mirror dates/kind |
| `WORKFORCE_ABSENCE_CANCELLED` | Soft-delete mirror + unlock timesheet cells |
| `WORKFORCE_VACATION_PLAN_APPROVED` | Annual vacation plan approved (CP master). Finance mirror **HEADLESS** for now (event published; no local table/consumer yet) |
| `WORKFORCE_PERSONNEL_ORDER_ISSUED` | CP audit + optional future satellite event. Wave 4: ISSUED freezes `contextJson` (leave remaining via Finance S2S). See [evrostar-wave-4.md](./runbooks/evrostar-wave-4.md). |
| `WORKFORCE_STAFF_SCHEDULE_APPROVED` | (audit in CP) Approved ştat cədvəli revision snapshot |

**Finance S2S (wave 4 leave/salary snapshot):** CP → Finance `GET /internal/v1/workforce/employees/by-cp-employment?organizationId=&cpEmploymentId=` (`FINANCE_INTERNAL_SERVICE_TOKEN`). Returns contract `salary` + `vacationDaysBalance` when `hr_full`; otherwise nulls (template «—»). Client: `finance-workforce-mirror.client.ts`. Not a browser route.

**Planned (Evrostar pilot, not in contracts yet):** the labor roster stays CP-local and does not write timesheet cells (`materialize-roster` is 410). Optional later: `WORKFORCE_MGMT_LABOR_DELTA_POSTED` (Finance MGMT book only). ADR: [evrostar-workforce-pilot.md](./adr/evrostar-workforce-pilot.md).

**Attendance punches (wave 6 + wave 9 + wave 10):** Vendor-agnostic HTTP ingest — not a satellite event. `POST /platform/v1/workforce/attendance/punches` with per-device Bearer `att_*` (optional HMAC). Schema: `@era/contracts` `workforceAttendancePunchBatchSchema` including optional `latitude` / `longitude` and directions `IN` / `OUT` / `BREAK_START` / `BREAK_END`. Rebuild pairs presence and breaks → DRAFT timesheet `source=faceid` with minute buckets; skips `reviewStatus=SUSPICIOUS` until HR Accept. Floor board: `GET /platform/v1/workforce/attendance/floor` (+ `OPEN_BREAK`). See [evrostar-wave-6.md](./runbooks/evrostar-wave-6.md), [evrostar-wave-9.md](./runbooks/evrostar-wave-9.md), [evrostar-wave-10.md](./runbooks/evrostar-wave-10.md). Do **not** use `SATELLITE_EVENT_SERVICE_TOKEN` on tablet URLs. Dedicated phone app remains later — [cp-workforce-floor-attendance.md](./adr/cp-workforce-floor-attendance.md).

Absence `kind` (TK AZ set): `VACATION` (əmək məzuniyyəti) → Finance `LABOR_LEAVE`, `SICK` → `SICK_LEAVE`, `UNPAID` → `UNPAID_LEAVE`, `SOCIAL_LEAVE` (maternity) → `SOCIAL_LEAVE`, `EDUCATIONAL_LEAVE` → `EDUCATIONAL_LEAVE`, `ADMINISTRATIVE` → `UNPAID_LEAVE`. `BUSINESS_TRIP` (ezamiyyət) is an attendance record, not a payroll leave, so it is **not** mirrored to Finance (sync skips it).

Schema: `packages/era-contracts/src/events/workforce.events.ts`. ADR: [cp-workforce-absence-split.md](./adr/cp-workforce-absence-split.md).

**MDM HR profile (WS2):** `GET/PATCH /internal/v1/mdm/persons/:personId/hr-profile?organizationId=` (PersonAccessGrant). Ops-profile + batch include decrypted `hrProfile` when grant allows. Finance reads via `OrchestratorMdmClientService.getHrProfile` / `batchHrProfiles` — never persists blood/address/education/marital/stats/photo on `Employee`.

**STAFF_PROVISIONED / STAFF_DEACTIVATED (Plan C):** Publisher = **Orchestrator CP** (`WorkforceProvisionService`). Payload v2 requires `cpEmploymentId`; optional `financeEmployeeId` for payroll extension. `fullName` in payload is **T3 ops-cache display stamp only** — composed from MDM ops-profile `firstName`/`middleName`/`lastName` (fallback legacy `fullName`); not authoritative — see [cp-workforce-pii-tiers.md](./adr/cp-workforce-pii-tiers.md). Schema: `packages/era-contracts/src/events/hr.events.ts`. ADR: [cp-workforce-role-templates-and-security-admin.md](./adr/cp-workforce-role-templates-and-security-admin.md).

**Workforce roster CSV (orch import):** canonical headers `fin,firstName,middleName,lastName,sex,birthDate,orgUnit,position,hireDate,workplace,satellites`. Prefer explicit name parts — a bare `fullName` blob is ambiguous for 2-token AZ surname-first. Legacy `fullName` is still accepted: MDM `splitFullNameToParts` uses given-first by default, and treats **≥3 tokens ending in** `oğlu`/`qızı` (and latin/cyrillic variants) as **AZ surname-first** (`Soyad Ad Ata`). Repair scrambled cipher parts: `FORCE=1` on `packages/mdm-database/prisma/scripts/backfill-person-name-parts.ts`. Nafta HR cutover `Tam adı` (surname-first) is parsed in `era-clinic/scripts/nafta-cutover/map.cjs` → three columns before orch import. Export roster adds parts + `displayName`.

Fan-out: `SatelliteEventsService` → queue `era-satellite-fanout` → `POST {baseUrl}/api/integration/staff-provision` with header `x-satellite-bridge-secret`. The path is session-public (`DEFAULT_PUBLIC_API_PREFIXES`); auth is the bridge secret, not a staff cookie. Endpoint resolution: `SatelliteEndpoint` row, else docker-internal env (`CLINIC_API_URL` / `HOTEL_PMS_API_URL` / `FNB_POS_API_URL` / `RETAIL_API_URL` / `CONSTRUCTION_API_URL`). Do **not** point those env vars at public `https://*.era-365.online` from the orchestrator container (Traefik loop). Shared secret: `SATELLITE_BRIDGE_SECRET` (clinic also accepts `CLINIC_BRIDGE_SECRET`). Handlers bind tenant via `enterRequestTenant(event.organizationId)` and stamp `organizationId` on local User (required on SHARED; Nafta DEDICATED also uses the event org). User `passwordHash` is kit **scrypt** from `resolveStaffSecret({ pin, pinHash })` so `/login` works. F&B floor PIN on `StaffRoster.pinHash` accepts scrypt (preferred) and legacy SHA-256 hex64 with upgrade-on-login. **Hotel + clinic + construction** `staff-provision` **ensure** the mapped Role row (with hotel `ROLE_PERMISSIONS` JSON / construction system roles) when missing — do not require a prior full seed for CP hire/grant to succeed.

**Staff PIN (WP5):** CP stores `satelliteStaffPinHash` (scrypt `saltHex:hashHex`) and emits `STAFF_PROVISIONED.payload.pinHash` — never plaintext `pin` for new jobs. Deprecated optional `pin` remains only for already-queued events. Hire/reprovision UI: operator sets PIN or uses **Generate PIN**; no autofill default. Satellites: new user without `pin`/`pinHash` → `PIN_REQUIRED`; existing user without secret keeps password. Deploy order: (1) satellites that accept `pinHash`, (2) CP code + migration `20261206180000_workforce_staff_pin_hash`, (3) `npm run db:backfill-staff-pin-hash -- --apply`, (4) DevOps purge old Redis jobs in `era-satellite-events` / `era-satellite-fanout` that still carry plaintext `pin`. Clinic ops can still change local password after first login (`/account/password`). SSO users (`sso:no-password`) cannot set a local password.

**Satellite login hardening (2026-09):** CP stores `satelliteStaffLogin` / `satelliteStaffPinHash` (legacy `satelliteStaffPin` cleared by backfill) on `WorkforceEmployment`. Partial unique index: one login per org among **ACTIVE** employments. `PATCH …/reprovision` and hire reject `LOGIN_TAKEN` (409) on collision and `LOGIN_REQUIRES_BINDING` when login/pin is sent without an active role binding **and** `satelliteKeys` is omitted. Sending `satelliteKeys: []` (or a set with no remaining keys) revokes access without that error; login/PIN is not saved. Workspace **Login & access** is enabled for any non-terminated employment. Satellite handlers (`era-hotel-pms`, `era-clinic`, `era-fnb-pos`, `era-retail-pos`, `era-construction`, `era-crm` `/api/integration/staff-provision`) resolve user by `cpEmploymentId` first; login fallback never steals another employment's row — collision → **409** `{ code: "LOGIN_TAKEN" }` (also Prisma unique `P2002` on `User.login`). **STAFF_DEACTIVATED** disables User by `satelliteUserId`, else exactly one User by `{ organizationId, cpEmploymentId }` (0 → idempotent OK; >1 → **409** `TARGET_AMBIGUOUS`). Clinic also sets `Practitioner.active=false` where `userId` matches; F&B sets `StaffRoster.active=false` for the unique `cpEmploymentId` row. Excel-only practitioners (`userId` null) stay untouched. Binding `provisionState` (`PENDING`/`APPLIED`/`FAILED`) + `lastProvisionError` updated by fan-out worker; UI badge + Reprovision = Retry. Fan-out worker marks `FAILED` on bridge errors (`LOGIN_TAKEN` when bridge returns **409** with that code). List SoR: `GET …/security/bindings` (includes MDM `persons`), paginated `manual-grants` / `employments` — not overview tails. ADR: [cp-workforce-satellite-provision-sync.md](./adr/cp-workforce-satellite-provision-sync.md), [cp-workforce-role-templates-and-security-admin.md](./adr/cp-workforce-role-templates-and-security-admin.md).

**Reprovision UI:** Workspace → Workforce → Employments → row **⋯** → Reprovision (confirm) re-emits current bindings (disabled until at least one active binding). **Login & access** (same overflow) edits **per-person** Hotel / Clinic / F&B checkboxes — including hire-default bindings, not only `MANUAL_GRANT`. Save sends `PATCH …/reprovision` with `satelliteKeys` (empty array = revoke all satellites for this employment). Role matrix remains position defaults; Bindings remains a journal. `GET /platform/v1/workforce/employments` and employment detail include those bindings. Creating a manual grant also calls the same `reprovision` internally. A second active grant for the same employment, satellite, and role returns **409** `{ code: "GRANT_ALREADY_ACTIVE" }` and does not insert another row.

**Clinic Excel cutover vs workforce (name match):** imported `Practitioner` rows have `cpEmploymentId` / `globalPersonId` null. Link order is `cpEmploymentId` → `globalPersonId` → **unique** name match among unlinked same `staffKind`. Unique means **exactly one** imported card looks like the MDM FIO (latinized tokens; e.g. `Rəna Kəngərli` ↔ `Kangarli Rana Kamil qizi`). Zero matches → create a new practitioner (imported card stays unlinked). Two or more matches → do **not** guess; create a new card rather than attach the login to the wrong doctor.

**Who consumes STAFF_PROVISIONED today**

| Satellite | Local staff login from CP hire/grant | Handler |
|-----------|--------------------------------------|---------|
| Clinic | Yes (`User` + `Practitioner`) | `era-clinic` `/api/integration/staff-provision` |
| Hotel PMS | Yes (`User`, role `Receptionist` for CP `RECEPTION`) | `era-hotel-pms` same path. Bridge: extension Settings uses this login. |
| F&B POS | Yes (`User` + `StaffRoster` PIN) | `era-fnb-pos` same path |
| Retail POS | Yes (`User`, roles `CASHIER` / `SHIFT_SUPERVISOR` / `OUTLET_ADMIN`; CP `STAFF` → `CASHIER`) | `era-retail-pos` same path. Fan-out env `RETAIL_API_URL`. |
| Construction | Yes (`User`, roles `PROJECT_MANAGER` / `SITE_MANAGER` / `ESTIMATOR`; CP aliases via `ROLE_ALIASES`) | `era-construction` same path. Fan-out env `CONSTRUCTION_API_URL`. |
| Logistics, CRM, auto, wholesale | **Not yet.** Owner/manager use SSO from the launcher. Security Admin grant is recorded in CP but **no satellite User is created**. Floor staff of those verticals do not get `emp-*` / a staff PIN until a handler + `FANOUT_URL_ENV` entry exists. | none |
| Bank | Different bus: bank-core `/internal/v1/staff-provisioning` (finance HR family), not this industry fan-out. | bank-core |

Do not treat a grant to logistics, CRM, auto, or wholesale as a working floor login. Disconnecting clinic, hotel, F&B, retail, or construction revokes that org's active bindings and emits `STAFF_DEACTIVATED` before the module entitlement is removed.

**CP workforce org events (Plan B / Evrostar wave 0):** Orchestrator → `era-satellite-events` → Finance worker when `hr_full`:

| Event | Purpose |
|-------|---------|
| `WORKFORCE_ORG_UNIT_UPSERTED` | Upsert Finance `Department` CostCenter mirror (`cpOrgUnitId`). Ensures Finance `Organization` UUID exists first. Missing parent dept → throw/retry (not silent skip). |
| `WORKFORCE_ORG_UNIT_ARCHIVED` | Soft-delete Department mirror |
| `WORKFORCE_POSITION_UPSERTED` | Upsert Finance `JobPosition` mirror (`cpPositionId`, slots). Missing dept mirror → throw/retry. |
| `WORKFORCE_EMPLOYMENT_HIRED` | Create Finance `Employee` (`cpEmploymentId`, `globalPersonId`); `salary: 0`. Ensures org; missing position → throw/retry. After create (and on idempotent re-delivery) **PATCH** CP `PATCH /internal/v1/workforce/employments/:id/finance-link` to set `financeEmployeeId`. |
| `WORKFORCE_EMPLOYMENT_TERMINATED` | **Consumed (wave 0):** set Finance `Employee.employmentStatus=TERMINATED` + `contractEndDate` for `(organizationId, cpEmploymentId)` only — does not touch a second VÖEN employment for the same person. Skip without `hr_full`; unknown employment → skip (no throw-loop); duplicate TERMINATED → idempotent. |
| `WORKFORCE_EMPLOYMENT_TRANSFERRED` | Update Finance `Employee.positionId`; resolve Employee by `financeEmployeeId` **or** `cpEmploymentId`; missing employee/position → throw/retry |

**Absence mirror (wave 0):** `WORKFORCE_ABSENCE_*` resolve Finance Employee by `financeEmployeeId` **or** `payload.employmentId` (`cpEmploymentId`). Missing employee → throw/retry (do not silent-skip — worker idempotency would bury vacations published before hire write-back).

**Holding / dual-VÖEN:** two STANDALONE orgs + Holding + two WorkforceScopes. Wave 0 Day-1 UX = org switcher. Federated holding HR UI (`CP-WF-GROUP-01`) = API + UI in wave 3 (not SHIPPED until UAT-SMOKE). Runbooks: [evrostar-wave-0.md](./runbooks/evrostar-wave-0.md), [evrostar-wave-3.md](./runbooks/evrostar-wave-3.md).

**CP workforce timesheet events (Plan F):**

| Event | Direction | Purpose |
|-------|-----------|---------|
| `WORKFORCE_TIMESHEET_BATCH_IMPORTED` | construction → orchestrator | Upsert cells on CP month `WorkforceTimesheet` |
| `WORKFORCE_TIMESHEET_APPROVED` | orchestrator → Finance (`hr_full`) | Mirror hours + optional `rows[].type` + optional `rows[].minutes` (wave 10 buckets → Finance minute columns; optional `hourlyLeavePaid`). **Wave 11:** when minute columns are present, Finance `hr_full` DRAFT payroll prices them into `OVERTIME_PREMIUM` / `NIGHT_PREMIUM` / `HOLIDAY_PREMIUM` / `REST_PREMIUM` / `UNPAID_TIME` (legacy `overtimeHours`/`nightHours`/`eveningHours` ignored to avoid double pay; paid hourly leave excluded from unpaid). **Set Finance `Timesheet.status=APPROVED`** for touched year/month (idempotent; Evrostar wave 1). Finance mutations 409 `TIMESHEET_MASTER_IS_CP` when `platform_workforce`; Finance sidebar hides the timesheet item (also on TIER_3); direct `/hr/timesheet` is a banner link (no local edit). CP cherry-pick approve retired (410). |
| Advance line (wave 12) | orchestrator → Finance internal | `POST /internal/v1/workforce/payroll/advance-line` (Bearer `FINANCE_INTERNAL_SERVICE_TOKEN`): attach `ADVANCE` on an existing DRAFT slip and reduce `net`, or store `PayrollAdvanceHold` until the next draft. Never POSTED/PAID. Payslip read: `GET /internal/v1/workforce/payroll/payslip` (POSTED only, no `internalRate`). |

ADR: [workforce-timesheet-construction-bridge.md](./adr/workforce-timesheet-construction-bridge.md).

ADR: [cp-workforce-org-units.md](./adr/cp-workforce-org-units.md).

ADR: [era-mdm-natural-person-identity.md](./adr/era-mdm-natural-person-identity.md) · [mdm-satellite-integration-contract.md](./adr/mdm-satellite-integration-contract.md).
