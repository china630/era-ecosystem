# ERA ecosystem laws (reference)

Moved from `.cursor/rules/era-common-laws.mdc` and condensed architecture tables on 2026-12-06. Standing hard stops live in `.cursor/rules/00-era-core.mdc`.

## Common laws (full text)


# ERA — common laws (all systems)

Inherits nothing; app-specific rules add detail on top. User chat — **Russian**. Code, comments, commits, repo docs — **English**.

## Source of truth

| Layer | Where |
|-------|--------|
| Product / scope | Each app's `PRD.md` / `TZ.md` — attach `@PRD.md`, `@TZ.md` for nontrivial work |
| Cross-cutting architecture | `docs/adr/`, `docs/CONTROL_PLANE_ARCHITECTURE.md`, `docs/INTEGRATION_SSO_EVENTS.md` |
| Ports / URLs | `docs/ECOSYSTEM_URLS.md` |
| Doc upkeep | Root `documentation-upkeep.mdc` |

## Multi-tenancy

- **Finance + Orchestrator:** tenant-scoped models use `organizationId`; Prisma tenant extension; raw SQL must filter by org; BullMQ jobs carry tenant from payload (or documented global-only jobs).
- **Industry satellites (target):** same `organizationId` discipline. Topology (`SHARED` / `DEDICATED` / `ONPREM`) is placement — [deployment-topology.md](../../docs/adr/deployment-topology.md). Do not treat “one deployment = one org” as the schema law.
- **Industry satellites (Nafta hotel, clinic, retail, F&B):** SHARED pool — many `organizationId` in one DB. DEDICATED/ONPREM is placement for other customers, not the Nafta fact. Hotel and F&B child and line tables carry `organizationId` (backfill from the parent; F&B column name `"organizationId"`, same as hotel). Retail uses the same Postgres name `"organizationId"` on every tenant table (`20261001160000_retail_organization_id_rename`). New tenant tables and uniques must be org-scoped. Do not capture `ERA_SATELLITE_ORGANIZATION_ID` at module import — use `satelliteOrganizationId()` / runtime config.
- **Outlet** = point of sale inside one org; **DEPARTMENT/STANDALONE** = legal/money; never use those words for VM topology.
- **Person identity:** satellites store `globalPersonId` only; PII lives in MDM (`era_mdm`). Do not duplicate FIN/passport in satellite DBs when MDM-linked.

## Security

- **NestJS apps:** global `ValidationPipe` — `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`.
- **Mutations** (POST/PATCH/PUT/DELETE): audit trail per [era-mutation-audit-standard.md](../../docs/adr/era-mutation-audit-standard.md) — Layer A HTTP belt (Finance `AuditMutationInterceptor` is the Nest reference; satellites use kit + `SatelliteAuditLog`) plus Layer B domain enrich on high-risk ops. Deny-list only with `// audit-exempt:` reason.
- **Internal / event APIs:** `Authorization: Bearer` service token (`SATELLITE_EVENT_SERVICE_TOKEN`, MDM internal token). Do not leave write endpoints unauthenticated in production paths.
- No loose `any` on API inputs; use DTO + `class-validator` / Zod.

## Compliance (Azerbaijan)

- Currency **AZN**; phone **+994**; legal entity **VÖEN** (10 digits); citizen **FIN** (7 chars, no I/O) when applicable.
- Foreigners: passport + `issuingCountry` as alternate identifier; FIN optional until residency.
- Dates: **UTC in DB**; display and operational calendar in **Asia/Baku** — [asia-baku-clock.md](../../docs/adr/asia-baku-clock.md). Use `@era/satellite-kit/time` (`todayBakuYmd`, `bakuDayBounds`, …). Do not use `toISOString().slice(0,10)` as “today”, `toLocale*` without `timeZone`, or `setHours(0,0,0,0)` as day bounds; do not set container `TZ=Asia/Baku` as the platform fix. Gate: `npm run lint:baku-clock`.

## Data integrity

- Ledger, stock+GL, payroll posting, invoice payment/netting, fiscal issuance — **atomic transactions** (`prisma.$transaction` or equivalent).
- Money routing respects org operating mode (`shouldRouteRevenueToParent`, `shouldFiscalizeOnParent` from `@era/satellite-kit`).

## Code placement

- Domain logic in **services**, not controllers/route handlers (thin HTTP layer).
- Cross-satellite contracts in **`packages/era-contracts`**; shared satellite behavior in **`packages/satellite-kit`**.
- Do not add parallel app roots without updating TZ/ADR.


## Architecture boundaries (full text)


# ERA — architecture boundaries

## Three planes

| Plane | Repo | Owns |
|-------|------|------|
| **Control plane** | `era-orchestrator` | Identity launcher, billing, entitlements, MDM API, satellite event ingest, org operating mode |
| **Finance satellite** | `era-finance-core` | GL, documents, inventory, HR/payroll, tax, CRM counterparty MDM for accounting |
| **Industry satellites** | `era-hotel-pms`, `era-fnb-pos`, … | Vertical operational data only |

**Rule:** cross-tenant, cross-satellite, or commercial logic → orchestrator. Ledger and accounting events → finance.

## Tenancy layers (do not conflate)

**Axis A — legal / money / POS**

| Need | Mechanism |
|------|-----------|
| Bar + restaurant, same VOEN, same org | Multiple **`Outlet`** rows in satellite DB |
| Clinic/shop as department of hotel | Orchestrator org `DEPARTMENT` + `parentOrgId`; revenue/fiscal may route **PARENT**; ops data stays in that org’s satellite rows |
| Separate legal entity | Separate org `STANDALONE` + unique `taxIdBlindIndex` (VOEN) |

**Axis B — placement** (`docs/adr/deployment-topology.md`) — not the same as DEPARTMENT:

| Topology | Meaning |
|----------|---------|
| **SHARED** | One process + one **per-satellite** DB → many `organizationId` |
| **DEDICATED** | One process + one DB → one org (filter still required) |
| **ONPREM** | Same image as DEDICATED, customer iron |

DEPARTMENT ≠ dedicated VM. Hotel DEDICATED + clinic SHARED is a valid mix (endpoints + MDM/events). Source license is a SKU, not a topology.

See `docs/adr/org-operating-mode.md`. Detach department → standalone: routing only, no data migration.

## Identity and auth

| Actor | Login | Org resolution |
|-------|-------|----------------|
| Operational staff (waiter, reception, housekeeping) | Local form on satellite UI (`/api/auth/login`) | Deployment-bound; no org picker |
| Owner / management | SSO from orchestrator launcher | Signed `organizationId` in SSO payload → satellite session |
| Finance / platform user | Orchestrator or finance login | `organizationMembership`; multi-org switcher for owners only |

SSO: HMAC payload `email|organizationId|expiresAt`. Local staff users use `passwordHash`; SSO users use `sso:no-password` and cannot local-login.

## MDM and globalPersonId

- MDM DB: `era-orchestrator/packages/mdm-database` — `GlobalNaturalPerson`, identifiers, access grants.
- Satellites: optional `globalPersonId` on Guest/Patient/Employee refs; resolve via `internal/v1/mdm/*`.
- Future: multi-identifier (FIN, passport), merge foreigner → citizen when FIN obtained.

## Event bus

- Publish: `publishToOrchestratorGateway` → `POST /api/v1/satellite-events` (Bearer `SATELLITE_EVENT_SERVICE_TOKEN`).
- Queue: `era-satellite-events` (BullMQ). Envelope: `@era/contracts` `satelliteEventBaseSchema` + `type` + `payload`.
- Finance worker consumes for accounting dispatch; HR provisioning events are planned, not yet wired.

## Where to put new code

- New billable SKU / satellite gate → orchestrator `pricing_modules` + `satellites` table.
- New hotel operational screen → `era-hotel-pms` only; accounting truth stays finance.
- New shared auth/SSO helper → `packages/satellite-kit` first, then thin wrapper per app.

