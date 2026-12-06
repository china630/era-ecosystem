<!-- moved from era-wholesale/.cursor/rules/era-wholesale-module-map.mdc on 2026-12-06; body preserved, links normalized -->


# Wholesale module map

**Acceptance SSOT:** [Wholesale-Acceptance-System](../acceptance/Wholesale-Acceptance-System.md) · [Product-Readiness](../acceptance/Wholesale-Product-Readiness-Matrix.md) · edition [`docs/editions/wholesale.yaml`](../editions/wholesale.yaml)

| Domain | API prefix | Notes |
|--------|------------|-------|
| Auth / SSO | `app/api/auth/` | local + SSO |
| Orders | `app/api/orders/` | confirm, pay, TTN |
| Pick / warehouse | `pick-waves/`, `pick-lists/` | wave picking |
| Credit | `credit-limit/` | B2B credit check: Finance trade-credit facility when SKU on; stub fallback when off. Confirm consume: [finance-trade-credit-control.md](../adr/finance-trade-credit-control.md) |
| EDI | `edi/export` | export integrations |
| MDM | `mdm/voen-lookup` | buyer lookup |
| Events | `events/dispatch` | orchestrator |
| Internal | `GET/POST /api/internal/v1/organization/bind`, `GET/POST /api/internal/v1/runtime-config` | Orch Sync bind + desired-state config; `instrumentation` boot |

**Tenancy (CP-TENANT-01):** `organizationId` on tenant/ops models + kit Prisma extension + `requireSatelliteModule("industry_wholesale")` (AC-WS-TENANT 🟡 — not live SHARED pool).

| Access matrix (WS-RBAC-01) | `app/api/admin/roles`, `admin/roles/[code]`, `admin/roles/[code]/permissions`, `api/internal/v1/workforce/roles`, `admin/users`, `auth/me`, `auth/session/refresh-permissions`, `auth/logout`; page `/admin/access` | `Role` (`isSystem`, `cloneFromCode`, `permissionCatalogVersion`), `SatelliteAuditLog`; catalog `src/lib/auth/permissions.ts`; page map `page-route-permissions.ts`; API map `api-route-permissions.ts` |
| Integration channels | `/admin/links`, `GET/PATCH /api/admin/links` | CP-CHANNELS-01 SatAdmin peer channels + money mode |

**RBAC Variant A (WS-RBAC-01):** `getSatelliteSession()` also builds `permissions` from the role row and checks the stamped API path against `api-route-permissions.ts` (unlisted → 403). Pages: middleware `authorizePage` + `page-route-permissions.ts`. A new staff route or page needs a catalog row in the same change. ADR wholesale-domain-permissions-and-rbac.

## Platform billing status

`GET /api/platform/billing-status` — `app/api/platform/billing-status/route.ts` re-exports `@era/satellite-kit/billing/status-route` (banner in `EraAppRouteShell`). Staff calls the orchestrator denies (SOFT_BLOCK export, HARD_BLOCK write) get 402 from kit `readSatelliteStaffSession`; `handleRouteError` returns `{ error, code, billingStatus }`. ADR `docs/adr/billing-enforcement-satellites.md`.
