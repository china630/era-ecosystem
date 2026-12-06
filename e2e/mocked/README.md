# Mocked-API Playwright harness (`e2e/mocked`)

Cheap UI verification without Docker. Lab connector runs locally via Vite (`VITE_MOCK=1`). Clinic runs for real in CI only; locally use `npm run qa:ui:list` and `npx tsc --noEmit -p e2e/mocked`.

## Run

```bash
npm run qa:ui -- --project=lab-connector
npm run qa:ui:list
```

Workers are fixed to 1. Screenshot baselines are Linux/CI only (`UPDATE_BASELINE=1` on `workflow_dispatch`). Local runs always write PNGs under `e2e/mocked/artifacts/<app>/<locale>/`.

## Add a fixture / scenario

1. Create `e2e/mocked/fixtures/<app>/<scenario>/<path>.json` (or `default.json`).
2. `installMockApi(page, { app, scenario })` routes `**/api/**`. Unmocked calls fulfill `501` and fail in `afterEach` via `assertNoUnmocked()`.
3. Lab connector scenarios are URL-driven (`?scenario=rows5|rows500|era500|offline|empty|loggedOut`) via `src/mocks/bindings.ts`.

## Clinic boot notes (CI)

- Middleware: `era-clinic/middleware.ts` uses satellite staff session + permission map. Public pages are limited; mocked runs seed a session cookie (`era_clinic_session`) — CI must also set dummy env so `next start` boots without a DB.
- Env names (values only in CI workflow, never commit secrets): `DATABASE_URL`, `CONTROL_PLANE_URL`, `CONTROL_PLANE_SERVICE_TOKEN`, `SATELLITE_EVENT_SERVICE_TOKEN`, `ERA_SSO_SHARED_SECRET`, `NEXTAUTH_SECRET` (if referenced), `ERA_SATELLITE_ORGANIZATION_ID` only via runtime config — prefer Sync/DB.
- Pages call relative `/api/...` rewritten by Next to Nest. Most pages are client-only; a few print pages import Prisma on the server (`app/print/**`). Pilots: reception, lab-orders, `/lis`, cashier — client-first.
- Port: **3203**.

## Update screenshot baselines

Only on Linux CI with `UPDATE_BASELINE=1` (workflow_dispatch input). Baselines live under `e2e/mocked/snapshots/`.
