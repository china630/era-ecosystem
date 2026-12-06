# ERA Ecosystem — URLs, ports, and naming

Canonical reference for domains, ports, repo folders, billing slugs, and environment variables.

**Prod domain:** `era-365.online`  
**Rule:** published host port = container `PORT` (no internal-only port drift in dev).

---

## Platform

| # | Display | Repo folder | Docker service | Subdomain | Port | Public URL |
|---|---------|-------------|----------------|-----------|------|------------|
| 0 | ERA (apex) | — | traefik + orchestrator-web | `era-365.online` | 80/443 | public marketing site; `www` → apex; cabinet on `app` |
| 1 | ERA Platform | `era-orchestrator` | `orchestrator` | `app` | 3000 (web), 4000 (api) | `https://app.era-365.online/` |
| — | ERA Platform Console | `era-orchestrator` (`apps/platform-web`) | `orchestrator` | `platform` | 3001 | `https://platform.era-365.online/` |
| 2 | Finance ERP | `era-finance-core` | `finance-web` | `finance-core` | 3100 | `https://finance-core.era-365.online/` |
| 3 | Finance API | `era-finance-core` | `finance-core` | `finance-api` ‡ | 4100 | `https://finance-api.era-365.online/` |
| — | Orchestrator API | `era-orchestrator` | `orchestrator` | `api` | 4000 | `https://api.era-365.online/` |
| 4 | ERA Data Hub | `era-data-hub` | `data-hub` | `data` | 4200 | `https://data.era-365.online/` |
| 5 | Bank Core (API) | `era-bank-core` | `bank-core` | `bank-api` | 4300 | `https://bank-api.era-365.online/` |

Bank Core is a regulated **headless engine** (CBS, second core), **not** an industry satellite and has **no UI**. Typical **appliance** is one process per licensed bank (on-prem capable); product topology is still SHARED / DEDICATED / ONPREM ([era-bank-core.md](./adr/era-bank-core.md) D8–D9). Its operational UI is the `era-bank` satellite (see Industry satellites table).

‡ Finance API public route: enable with `ERA_FINANCE_API_PUBLIC=true` (open architecture). Internal always: `http://finance-core:4100`.

**Platform console cutover:** vendor SuperAdmin UI is `platform.era-365.online` only ([ADR platform-console-cutover](./adr/platform-console-cutover.md)). Client `app.era-365.online/super-admin/*` redirects to platform short paths.

Finance Web proxies `/api/*` → `finance-core:4100` and `/cp/*` → `orchestrator:4000`.

### Orchestrator platform catalog (industry satellites)

Base: `http://127.0.0.1:4000/platform/v1/catalog` (Bearer `SATELLITE_EVENT_SERVICE_TOKEN`, header `X-Organization-Id`).

| Path | Purpose |
|------|---------|
| `GET /calendar/:country/day?date=` | Production calendar day |
| `GET /calendar/:country/days?from=&to=` | Bulk days (hotel BAR warm cache) |
| `GET /calendar/:country/add-business-days?date=&n=` | Business-day offset |
| `GET /fx/convert?from=&to=&amount=&date=` | FX display convert |
| `GET /companies/:voen` | VÖEN company directory |

Orchestrator proxies to data-hub `/registry/v1/*`. See [orchestrator-platform-integration-gateway.md](./adr/orchestrator-platform-integration-gateway.md).

### Orchestrator platform workforce (industry satellites)

Base: `http://127.0.0.1:4000/platform/v1/workforce` (Bearer `SATELLITE_EVENT_SERVICE_TOKEN`, header `X-Organization-Id`).

| Path | Purpose |
|------|---------|
| `GET /policy?satelliteKey=industry_clinic` | Hire mode: `cp_workforce` \| `disabled` |
| `/workspace/workforce/*` | CP Workforce hub (employments, absences, org, security) |

See [workforce-identity-and-hr-provisioning.md](./adr/workforce-identity-and-hr-provisioning.md).

**STAFF_* fan-out (orchestrator → satellite, docker-internal):**

| Variable | Who | Example (compose) |
|----------|-----|-------------------|
| `CLINIC_API_URL` | orchestrator | `http://clinic:3203` |
| `HOTEL_PMS_API_URL` | orchestrator | `http://hotel-pms:3201` |
| `FNB_POS_API_URL` | orchestrator | `http://fnb-pos:3202` |
| `RETAIL_API_URL` | orchestrator | `http://retail-pos:3204` |
| `CONSTRUCTION_API_URL` | orchestrator | `http://construction:3206` (docker-internal staff fan-out; Nest inside image may be 13206) |
| `SATELLITE_BRIDGE_SECRET` | orchestrator + clinic + hotel-pms + fnb-pos + retail-pos + construction | same value; header `x-satellite-bridge-secret` |
| `CLINIC_BRIDGE_SECRET` | clinic (alias for staff-provision) + hotel → clinic lifecycle | may match `SATELLITE_BRIDGE_SECRET` |
| `ELEKTRAWEB_BRIDGE_ENABLED` | hotel-pms | `1` = process kill switch on (HOT-06); per-org hotel ids are Super-Admin `ElektrawebBridgePolicy`, not env |
| `HOTEL_DATA_DIR` | hotel-pms | optional; letterhead logo storage (default `./data` in the app dir). Mount a volume in compose |
| `CLINIC_INTERNAL_URL` or `CLINIC_URL` | hotel-pms (guest Care proxy) | Nest origin for clinic guest-care S2S, e.g. local `http://127.0.0.1:13203` or compose `http://clinic:3203`. Prefer `CLINIC_INTERNAL_URL`. |
| `SATELLITE_EVENT_SERVICE_TOKEN` | hotel-pms + clinic (guest Care) | Same bearer on hotel Nest Care proxy and clinic `/api/internal/v1/guest-care/*`. Missing either → Care `reason: clinic_unconfigured`. |

Public `ERA_CLINIC_ORIGIN` / launcher URLs are **not** the staff fan-out target.

**clinic, hotel-pms, fnb-pos, retail-pos, and construction** consume `STAFF_PROVISIONED`. Logistics / CRM / auto / wholesale grants still do not create satellite logins — see [INTEGRATION_SSO_EVENTS.md](./INTEGRATION_SSO_EVENTS.md) Plan C table.

---

## Public hub (Orchestrator web `:3000`)

Cross-product marketing and onboarding live on **Orchestrator web**, not Finance. Satellites and Finance login pages link out via `NEXT_PUBLIC_ORCH_WEB_URL` (`orchPublicHref()` from `@era/satellite-kit/ui`).

| Route | Purpose | API (if any) |
|-------|---------|--------------|
| `/login` | Platform login (email + password) | `POST /auth/login` on Orch API |
| `/register` | User signup; captures `?ref=` referral code | Orch auth API |
| `/register-org` | Organization registration (VÖEN) — fallback/deep link; primary path is modal on `/organizations` | Orch auth + MDM |
| `/organizations` | Org hub — list memberships, switch org, **+ Organization** modal | `GET /memberships`, `POST /auth/register-organization` |
| `/workspace` | Active org systems (Finance + industry). Workforce tile only while SKU is off (sidebar otherwise). Department UUIDs / satellite URLs: `/super-admin/orgs/{id}` | `GET /v1/subscription/me` |
| `/settings` | Settings hub (team, subscription) | — |
| `/settings/subscription` | Plan, trial, module chips | `GET /v1/subscription/me` |
| `/pricing` | Public catalog (Foundation, satellites, add-ons, meters) | `GET /v1/public/pricing` (web BFF `/api/public/pricing`) |
| `/satellites`, `/satellites/[slug]` | Public satellite pages (Gate vs core; canon = `/pricing#…`) | same snapshot |
| `/help` | Canonical FAQ (az \| ru \| en) | — |
| `/terms` | User agreement (az \| ru \| en) | — |
| `/partner` | Referral / partner dashboard | `GET /v1/partner/dashboard` |
| `/agency/login` | Agency portal login and password change (hotel B2B extranet) | `POST /agency-portal/login`, `POST /agency-portal/set-password`, `POST /agency-portal/properties/pick` |
| `/buyer/login` | Buyer portal login (trade credit cabinet) | `POST /buyer-portal/login`, `POST /buyer-portal/orgs/pick` |
| `/` | **Marketing hub** (guest, no sidebar) / auth redirect (authed → workspace/orgs) | overlay `GET /v1/public/pricing` |
| `/industry/[vertical]` | SSO deep link for a vertical (entitlement-gated, **not** public marketing) | SSO launch |

**Redirects to Orchestrator:** Finance `/` (marketing), `/register`, `/register-org`, `/pricing`, `/partner`, `/companies` → `/organizations`, `/settings/subscription`, `/settings/team`, `/dispute/*`, `/super-admin/*`, `/industry/*`; unauthenticated Finance `/login` → `{ORCH_WEB}/login?next=finance` when CP handoff is enabled.

**Finance buyer portal:** Finance web `/buyer` (trade-credit cabinet) — SSO from Orch `/buyer/login` via HMAC exchange → `era_buyer_session`. See [INTEGRATION_SSO_EVENTS.md](./INTEGRATION_SSO_EVENTS.md) Buyer portal SSO and ADR [finance-trade-credit-control.md](./adr/finance-trade-credit-control.md) §7.1.

---

## Industry satellites (Web + `/api` on same host)

| # | Display | Repo folder | Docker service | Subdomain | Port | Public URL |
|---|---------|-------------|----------------|-----------|------|------------|
| 5 | Hotel PMS | `era-hotel-pms` | `hotel-pms` | `hotel-pms` | 3201 | `https://hotel-pms.era-365.online/` |

**Hotel FO / IA routes:** `/fo/*` (rack, availability, reservations, room-plan, groups, in-house…), `/hk/*`, `/front-cash/*`, `/night-audit/*`, `/distribution/*`, `/settings/*`. Canon: [MENU-IA-CANON.md](../era-hotel-pms/doc/MENU-IA-CANON.md).

**Hotel crons** (Bearer `HOTEL_CRON_SECRET` when set): `POST /api/cron/auto-bar`, `POST /api/cron/allotment-block-cutoff` (soft-release blocks past cutoff — [ADR hotel-booking-hierarchy](./adr/hotel-booking-hierarchy.md)).

| 6 | F&B POS | `era-fnb-pos` | `fnb-pos` | `fnb-pos` | 3202 | `https://fnb-pos.era-365.online/` |
| 7 | Clinic | `era-clinic` | `clinic` | `clinic` | 3203 | `https://clinic.era-365.online/` |

**Clinic nurse tablet:** `apps/clinic-nurse-app`, Android package `online.era365.nurse`. Talks to `https://clinic.era-365.online` (`EXPO_PUBLIC_CLINIC_URL`). Not a separate public host. APK updates: `https://app.era-365.online/tablet-apps/nurse/version.json` (same host, sibling folders `guest` and `hotel-staff`). Files live in `era-orchestrator/apps/web/tablet-apps/<slug>/` or `TABLET_APPS_DIR`. One catalog per app, not per organization.

**Clinic crons** (Bearer `PLATFORM_CRON_SECRET`): `POST /api/cron/procedure-auto-complete`, `POST /api/cron/procedure-no-show-sweep` (closes the **previous** Baku civil day when run before `dayStartHour`; FIXED `SCHEDULED` → `NO_SHOW`, then unpaid extras → `UNPAID_MISSED` for that ymd; **opt-in** tenant `noShowNightSweepEnabled` default **false** — Settings Cron panel; in-process timer also uses `noShowNightSweepHour` 0–23 default **0** → HH:30 Asia/Baku per org — HTTP does not hour-filter; SHARED needs orch pool members — empty → 503 `pool_registry_empty`), `POST /api/cron/episode-walkin-close`, `POST /api/cron/episode-hotel-checkout` (also started by the clinic process at 06:00 and 18:00 Asia/Baku, and once after boot), plus existing inpatient/catalog crons. SuperAdmin manual: `POST /api/admin/procedure-day-close` (session org; no pool; ignores night-sweep flag). Tenant flags: `checkInRequiresQr`, `autoNoShowAfterMin`, `noShowNightSweepEnabled`, `noShowNightSweepHour` (see ADR clinic-procedure-day-ops / clinic-extra-procedure-route / hotel-clinic-lifecycle-outbox).

| 8 | Retail & E-commerce | `era-retail-pos` | `retail-pos` | `retail-pos` | 3204 | `https://retail-pos.era-365.online/` |
| 9 | Logistics & Customs | `era-logistics` | `logistics` | `logistics` | 3205 | `https://logistics.era-365.online/` |
| 10 | Construction | `era-construction` | `construction` | `construction` | 3206 | `https://construction.era-365.online/` |
| 11 | CRM & Communications | `era-crm` | `crm` | `crm` | 3207 | `https://crm.era-365.online/` |
| 12 | Auto Service | `era-auto-service` | `auto-service` | `auto-service` | 3208 | `https://auto-service.era-365.online/` |
| 13 | Wholesale & Distribution | `era-wholesale` | `wholesale` | `wholesale` | 3209 | `https://wholesale.era-365.online/` |
| 14 | Bank (operational satellite) | `era-bank` | `bank` | `bank` | 3210 | `https://bank.era-365.online/` |

API: `https://{subdomain}.era-365.online/api/...` on the same public port as the pages.

Inside a container that has `nest/main.ts`, the public port stays **3201–3211**. Nest listens on **10000 + that port** (hotel **13201**, clinic **13203**, F&B **13202**, retail **13204**, logistics **13205**, construction **13206**, CRM **13207**, auto **13208**, wholesale **13209**, bank **13210**, bank DBO **13211**) and Next on **20000 + that port**. Neither internal port is published. The image entrypoint splits processes only when `nest/main.ts` is present. Local `npm run dev` for F&B, retail, logistics, construction, CRM, auto, wholesale, bank, and bank DBO listens on the Next port (23202–23211). `npm run nest` listens on the Nest port. `npm run front` is the local public origin (default the container port; set `*_FRONT_PORT` when Docker already holds it). Those nine satellites no longer have `app/api/**/route.ts`. `/api` is served by Nest.

**SHARED staff login hosts (ERA ID + white-label):**

| Mechanism | Example | Env / notes |
|-----------|---------|-------------|
| Pool URL + org code | `https://clinic.era-365.online/login` + `orgNo` | — |
| ERA-owned subdomain (included) | `https://{orgNo}.clinic.era-365.online/login` (also `{orgNo}.bank.era-365.online`, `{orgNo}.dbo.era-365.online`) | `ERA_LOGIN_POOL_HOSTS=clinic.era-365.online,hotel-pms.era-365.online,...,bank.era-365.online,dbo.era-365.online` (comma-separated pool apex hosts; wildcard DNS + TLS on edge) |
| White-label CNAME (SKU `platform_domain` / `platform_domain_org`) | `https://pms.client.az/login` | CNAME → pool host (e.g. `clinic.era-365.online`); orch Sync pushes ACTIVE rows to satellite `loginHostnames` map |

**`era-bank`** carries the `industry_banking` gate and is a UI/workflow client of the headless **`era-bank-core`** engine (`:4300`); it holds **no ledger/money state** (ADR D9). Its `/api` is a BFF proxy to the engine. GL reads use **`/api/gl/*`** (trial balance, chart) — not nested under `/api/accounts`.

---

## Port map (quick)

| Port | Service |
|------|---------|
| 3000 | Orchestrator Web |
| 3100 | Finance Web |
| 3201–3211 | Industry satellites, public port (3210 = era-bank, 3211 = bank DBO). Nest inside the container is 10000+port, Next is 20000+port, when `nest/main.ts` is present |
| 4000 | Orchestrator API |
| 4100 | Finance API |
| 4200 | ERA Data Hub API |
| 4300 | Bank Core API (headless engine) |
| 5432 | PostgreSQL |
| 6379 | Redis |
| 8080 | Traefik dashboard (dev) |

---

## Billing slugs and launcher

| Product | Billing slug | Orch path | `vertical` |
|---------|--------------|-----------|------------|
| Hotel PMS | `industry_hotel_pms` | `/industry/hotel` | `hotel` |
| F&B POS | `industry_fnb_pos` | `/industry/fnb-pos` | `fnb-pos` |
| Clinic | `industry_clinic` | `/industry/clinic` | `clinic` |
| Retail | `industry_retail` | `/industry/retail` | `retail` |
| Logistics | `industry_logistics` | `/industry/logistics` | `logistics` |
| Construction | `industry_construction` | `/industry/construction` | `construction` |
| CRM | `industry_crm` | `/industry/crm` | `crm` |
| Auto Service | `industry_auto_service` | `/industry/auto-service` | `auto-service` |
| Wholesale | `industry_wholesale` | `/industry/wholesale` | `wholesale` |
| Bank (satellite) | `industry_banking` | `/industry/banking` | `banking` |

**Banking modules** (`catalog_kind = MODULE`, `satellite_key = industry_banking`): `banking_core` (mandatory), `banking_deposits`, `banking_loans`, `banking_cards`, `banking_payments`, `banking_aml`, `banking_treasury`, `banking_dbo`, `banking_regreporting`. Bundles `banking_bundle_retail|universal`. Branch metering quota: `active_branches`. The `industry_banking` gate is carried by the **`era-bank`** satellite; the regulated logic runs in the headless **`era-bank-core`** engine. Customer self-service runs in **`era-bank-dbo`** (`:3211`, module `banking_dbo`).

**Legacy slugs** (read for one release): `industry_fnb_pos`, `industry_retail`, `industry_logistics`, `industry_crm`, `industry_auto_service`. Migrate: `node scripts/migrate-industry-module-slugs.mjs`.

**API `modules` fields:** `industryFnbPos`, `industryRetail`, `industryLogistics`, `industryCrm`, `industryAutoService`, …

---

## Environment variables (canonical)

### Satellite / Finance install bootstrap vs Sync

| Class | Variables | Role |
|-------|-----------|------|
| **Required at install** | Orchestrator base URL (`CONTROL_PLANE_URL` / `ORCHESTRATOR_URL` / `ORCHESTRATOR_INTERNAL_URL` → **orch API `:4000`**, never finance `:4100`), handshake token (`SATELLITE_EVENT_SERVICE_TOKEN` or Finance `CONTROL_PLANE_SERVICE_TOKEN`), `DATABASE_URL`, Redis URL (where used), listen `PORT`, optional `*_RUN_SEED` (default **false** on droplet) | Host compose / `.env` bootstrap only |
| **Optional / emergency** | `ERA_SATELLITE_ORGANIZATION_ID` (or bank alias) — leave unset until bind; **never** `demo-org` / `demo-bank-org-001` | Prefer Super-admin **Sync** bind + runtime-config. SHARED ops HTTP must not treat this as the request tenant — [saas-request-tenant-and-vendor-bridges.md](./adr/saas-request-tenant-and-vendor-bridges.md) |
| **After first Sync** | Org UUID, SSO, event token, edition live in `_era_organization_bind` / runtime-config; compose may keep DNS/ports/tokens | Do not treat compose as SoR for desired state |

`CONTROL_PLANE_URL` = **install bootstrap** for Finance Nest (and industry env fallback). After Sync, `@era/satellite-kit` `resolveOrchestratorBaseUrl()` prefers runtime-config memory. Orchestrator Sync uses `ERA_ORCHESTRATOR_INTERNAL_URL` (`http://orchestrator:4000`) for satellite event ingest, not the public API host. Inventory + CI: [`config/satellite-install-contract.yaml`](../config/satellite-install-contract.yaml) · bind ADR: [satellite-organization-bind.md](./adr/satellite-organization-bind.md).

| Role | Variable | Example (prod) |
|------|----------|----------------|
| Orch Web (cabinet / register) | `ERA_APP_ORIGIN` | `https://app.era-365.online` — Sync → satellite `orchestratorPublicBaseUrl` → `GET /api/public/platform-links` |
| Orch API | `ERA_API_ORIGIN` / `ERA_PUBLIC_ORCHESTRATOR_URL` | `https://api.era-365.online` — S2S / events only; never login register links |
| Platform Console | `ERA_PLATFORM_ORIGIN` | `https://platform.era-365.online` |
| Finance Web | `ERA_FINANCE_ORIGIN` | `https://finance-core.era-365.online` |
| Finance API (public) | `ERA_FINANCE_API_ORIGIN` | `https://finance-api.era-365.online` |
| Finance API (internal) | `ERA_FINANCE_API_INTERNAL_URL` | `http://finance-core:4100` |
| Finance API expose | `ERA_FINANCE_API_PUBLIC` | `false` / `true` |
| Hotel | `ERA_HOTEL_PMS_ORIGIN` | `https://hotel-pms.era-365.online` |
| F&B | `ERA_FNB_POS_ORIGIN` | `https://fnb-pos.era-365.online` |
| Clinic | `ERA_CLINIC_ORIGIN` | `https://clinic.era-365.online` |
| Retail | `ERA_RETAIL_ORIGIN` | `https://retail-pos.era-365.online` |
| Logistics | `ERA_LOGISTICS_ORIGIN` | `https://logistics.era-365.online` |
| Construction | `ERA_CONSTRUCTION_ORIGIN` | `https://construction.era-365.online` |
| CRM | `ERA_CRM_ORIGIN` | `https://crm.era-365.online` |
| Auto | `ERA_AUTO_SERVICE_ORIGIN` | `https://auto-service.era-365.online` |
| Wholesale | `ERA_WHOLESALE_ORIGIN` | `https://wholesale.era-365.online` |

**Launcher URLs:** production SoR = orchestrator `SatelliteEndpoint` (`GET /v1/satellites/launch-url?satelliteKey=…`). `NEXT_PUBLIC_SATELLITE_FNB_POS_URL`, `NEXT_PUBLIC_SATELLITE_HOTEL_URL`, … and matching `ERA_*_ORIGIN` are **local-dev fallback only** (webpack inlining + API env fallback when no registry row). Do not treat compose NEXT_PUBLIC_* as the multi-tenant production registry.

**S2S peer URLs (Finance→Hotel CL, Clinic/F&B/Retail→Hotel):** SoR = same `SatelliteEndpoint` via `GET /v1/internal/satellites/peer-endpoint?satelliteKey=` (Bearer service token + `X-Organization-Id`) and kit `resolvePeerSatelliteBaseUrl`. Hairpin: in-cluster fan-out prefers `HOTEL_PMS_API_URL` when registry holds a public host. **Deprecated as SoR:** `ERA_HOTEL_PMS_INTERNAL_URL`, `HOTEL_PMS_URL` — bootstrap / `ERA_PEER_URL_ENV_FALLBACK=1` only (ADR [satellite-peer-url-resolution.md](./adr/satellite-peer-url-resolution.md)).

| Cross-app links | Variable | Example (local Docker) |
|-----------------|----------|------------------------|
| Orchestrator web | `NEXT_PUBLIC_ORCH_WEB_URL` | `http://127.0.0.1:3000` |
| Orchestrator API | `NEXT_PUBLIC_ORCH_API_URL` | `http://127.0.0.1:4000` |
| Finance web | `NEXT_PUBLIC_FINANCE_WEB_URL` | `http://127.0.0.1:3100` |
| Storage add-on gate | `PLATFORM_STORAGE_ENABLED` | `true` — enables upload API routes |
| S3 driver | `STORAGE_DRIVER`, `S3_*`, `AWS_*` | See [PLATFORM_ADDONS.md](./PLATFORM_ADDONS.md) § platform_storage |
| Data Hub (internal) | `ERA_DATA_HUB_URL` | `http://data-hub:4200` |
| Data Hub service token | `DATA_HUB_SERVICE_TOKEN` | Required for finance, bank, and orchestrator hub calls. Empty token skips the call |
| Reference fetch / FX codes | super-admin `/super-admin/reference` | Per-catalog external fetch and dashboard currency codes. Not env |
| Industry reference data | `ORCHESTRATOR_URL`, `SATELLITE_EVENT_SERVICE_TOKEN`, `ERA_SATELLITE_ORGANIZATION_ID` | Industry sync reads via orchestrator `GET /platform/v1/catalog/*` ([ADR](./adr/orchestrator-platform-integration-gateway.md)). Orchestrator backend: `ERA_DATA_HUB_URL`, `DATA_HUB_SERVICE_TOKEN`. HS tariff preview remains Finance-only. Prefer Sync bind + `satelliteOrganizationId()` over baking org UUID into compose. |
| Industry desired-state (Sync + pull) | orch → `POST …/organization/bind` + `POST …/runtime-config`; satellite → `GET /v1/internal/satellites/desired-state` | SSO / PSA / event URL+token / `activeModules` / optional `deploymentTopology` + `edition` / **`orgProfile`** (CP-ORG-PROFILE-01 branding snapshot); env = bootstrap. Boot pull default on when `ERA_IN_DOCKER=1` (`ERA_DESIRED_STATE_PULL`, `ERA_DESIRED_STATE_POLL_MS`). **Module toggle/bundle/connect** also best-effort `syncForOrg` ([ADR](./adr/billing-module-change-satellite-sync.md)). One-time profile seed: `era-orchestrator` `npm run platform:backfill-org-profile` (`DATABASE_URL` + `FINANCE_DATABASE_URL`; `FINANCE_PUBLIC_URL` to absolutize `/files/` logos; optional hotel/clinic + `--with-satellites`; `--apply` to write). See [INTEGRATION_SSO_EVENTS.md](./INTEGRATION_SSO_EVENTS.md) · [cp-organization-profile-and-branding.md](./adr/cp-organization-profile-and-branding.md). |
| Satellite entitlement snapshot | `SATELLITE_EVENT_SERVICE_TOKEN` (hotel pattern). `CONTROL_PLANE_SERVICE_TOKEN` optional alias. | Must not inject folklore `CHANGE_ME_generate_with_openssl_rand_hex_32` when a real event token exists — that 401s snapshot → `Industry module not active`. |
| Finance → Orchestrator S2S | `CONTROL_PLANE_SERVICE_TOKEN` (alias `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`); URL via kit `resolveOrchestratorBaseUrl` (memory → `CONTROL_PLANE_URL` / `ORCHESTRATOR_*` bootstrap) | Same token value on orch + finance. Health reports configured booleans only. |
| Data Hub one-time copy | `FINANCE_RO_DATABASE_URL` | Only `npm run db:sync-from-finance`. Runtime reads `era_data_hub` |
| Data Hub auth | `DATA_HUB_SERVICE_TOKEN`, `DATA_HUB_DEV_API_KEYS` | Internal / MVP external keys |
| Bank Core org | `ERA_BANK_ORGANIZATION_ID` | Emergency / appliance process bind. SHARED request tenant is JWT / `X-Organization-Id` / Host — not this env as login SoT |
| Bank Core ref-data mode | `ERA_DATA_HUB_ONPREM` | `true` for isolated on-prem bank deployments |
| Bank satellite → engine | `ERA_BANK_CORE_URL`, `BANK_CORE_SERVICE_TOKEN` | `era-bank` BFF calls to `era-bank-core` |
| Bank DBO customer JWT | `BANK_DBO_JWT_SECRET` (≥16 chars) | Shared by `era-bank-core` (issue/verify customer JWT) and `era-bank-dbo` (channel session cookie) |
| Bank DBO OTP | `BANK_OTP_MODE`, `BANK_DBO_OTP_PEPPER`, `BANK_OTP_PROVIDER`, `BANK_OTP_API_URL`, `BANK_OTP_API_KEY` | `stub`/`sandbox` only outside production. Production without `live` + provider env fails closed (503) and does not issue a code. Pepper is the HMAC key, at least 16 chars, not a placeholder. See [bank-dbo-customer-auth.md](./adr/bank-dbo-customer-auth.md) |
| Bank satellite origin | `ERA_BANK_ORIGIN` | `https://bank.era-365.online` |
| Sanatorium per-satellite org (docker) | `ERA_HOTEL_ORGANIZATION_ID`, `ERA_FB_ORGANIZATION_ID`, `ERA_CLINIC_ORGANIZATION_ID`, `ERA_RETAIL_ORGANIZATION_ID` | See [NAFTA_SANATORIUM_UAT.md](./NAFTA_SANATORIUM_UAT.md); fallback `ERA_SATELLITE_ORGANIZATION_ID` |
| Hotel guest MDM strict | `ERA_HOTEL_GUEST_MDM_STRICT` | `true` in production templates — create blocked without MDM link after transient resolve |
| Dev module unlock (deprecated) | `ERA_DEV_UNLOCK_ALL_MODULES` | Superseded by [ADR platform-trial-hierarchy](./adr/platform-trial-hierarchy.md) — use owner Connect + super-admin trial UI |

**JWT issuer (current):** `era-orchestrator`

| Auth / crypto | Variable | Notes |
|---------------|----------|-------|
| Shared HS256 (Orch + Finance) | `ERA_JWT_SECRET` | Only auth secret; Finance `JWT_SECRET` removed |
| Orch signing mode | `ERA_JWT_SIGNING_MODE` | `hs256` \| `dual` \| `rs256` (local Docker default `dual`) |
| Orch RS256 private JWK | `ERA_JWT_RS256_JWK` or `ERA_JWT_RS256_JWK_FILE` | Private key **only** on Orchestrator |
| Finance verify mode | `ERA_JWT_VERIFY_MODE` | `dual` (default) then `rs256` after cutover |
| Finance JWKS | `ERA_JWT_JWKS_URL` | `http://orchestrator:4000/.well-known/jwks.json` |
| Issuer / audience | `ERA_JWT_ISSUER`, `ERA_JWT_AUDIENCE_FINANCE` | Defaults `era-orchestrator` / `era-finance-core` |
| PII at-rest | `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY` | Required; independent of auth rotation |
| Audit chain | `AUDIT_HASH_SECRET` | Required in production |

See [ADR control-plane-jwt-keys](./adr/control-plane-jwt-keys.md).

---

## Local `hosts` (development)

```text
127.0.0.1 era-365.online app.era-365.online platform.era-365.online api.era-365.online
127.0.0.1 finance-core.era-365.online finance-api.era-365.online
127.0.0.1 hotel-pms.era-365.online fnb-pos.era-365.online clinic.era-365.online retail-pos.era-365.online
127.0.0.1 logistics.era-365.online construction.era-365.online crm.era-365.online
127.0.0.1 auto-service.era-365.online wholesale.era-365.online bank.era-365.online dbo.era-365.online
127.0.0.1 data.era-365.online
```

---

## PostgreSQL databases

| Env variable | Database name |
|--------------|---------------|
| `ORCHESTRATOR_DB` | `era_orchestrator` |
| `FINANCE_DB` | `era_finance` |
| `HOTEL_DB` | `era_hotel_pms` |
| `FNB_POS_DB` | `era_fnb_pos` |
| `RETAIL_POS_DB` | `era_retail_pos` |
| `LOGISTICS_DB` | `era_logistics` |
| `CONSTRUCTION_DB` | `era_construction` |
| `CRM_DB` | `era_crm` |

### CRM integrations (platform ENV only)

| Variable | Purpose |
|----------|---------|
| `CRM_INTEGRATIONS_KEK` | AES-256-GCM key (base64 ≥32 bytes) for per-tenant `IntegrationConnection.secretsEnc` — **required** to enable connections (fail-closed; no `JWT_SECRET` fallback) |
| `NOTIFICATIONS_WEBHOOK_SECRET` / `WHATSAPP_WEBHOOK_SECRET` | HMAC / query token for orch `platform/notifications/v1/webhooks/:provider` |
| `PUBLIC_BASE_URL` / `CRM_PUBLIC_URL` | Public origin used when rendering webhook URLs in admin integrations |
| `REDIS_URL` | BullMQ queues `integration-inbound` / `integration-outbound` (workers) |
| `META_APP_ID` / `META_APP_SECRET` | Meta OAuth for Instagram / Messenger / WA Cloud page tokens (callback `/admin/integrations/oauth/callback`) — platform only; tenant tokens in `IntegrationConnection` |
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | Gmail + Google Calendar OAuth (same callback) — platform only |
| `MICROSOFT_OAUTH_CLIENT_ID` / `MICROSOFT_OAUTH_CLIENT_SECRET` | Graph mail + M365 calendar OAuth — platform only |
| `AUTO_SERVICE_DB` | `era_auto_service` |
| `WHOLESALE_DB` | `era_wholesale` |
| `CLINIC_DB` | `era_clinic` |
| `DATA_HUB_DB` | `era_data_hub` |
| `BANK_CORE_DB` | `era_bank_core` |
| `BANK_SATELLITE_DB` | `era_bank` (operational/UI state only) |

After DB name changes: reset dev volume (`docker compose down` + remove `docker-data/postgres`) or run rename migration.

---

## Related docs

- [SETUP_AND_RUN.md](./SETUP_AND_RUN.md) — how to start the stack
- [SMOKE_ALL_SERVICES.md](./SMOKE_ALL_SERVICES.md) — health checks
- [INTEGRATION_SSO_EVENTS.md](./INTEGRATION_SSO_EVENTS.md) — SSO and JWT
