<!-- moved from era-data-hub/.cursor/rules/era-data-hub-module-map.mdc on 2026-12-06; body preserved, links normalized -->


# Data Hub module map

**Acceptance SSOT:** [Data-Hub-Acceptance-System](../acceptance/Data-Hub-Acceptance-System.md) · [Product-Readiness](../acceptance/Data-Hub-Product-Readiness-Matrix.md) · edition [`docs/editions/data-hub.yaml`](../editions/data-hub.yaml)

| Module | Path | Role |
|--------|------|------|
| Auth | `apps/api/src/auth/` | Service-to-service auth |
| Ingest | `apps/api/src/ingest/` | Inbound data pipelines |
| Registry | `apps/api/src/registry/` | Reference/catalog registry (`fx`, `banks`, `companies`, `hs`, `geo`, `uom`, `currencies`, `tax-rates`, `chart-of-accounts`, `calendar`, `iban`, `construction/materials`) |
| Cache | `apps/api/src/cache/` | Cached lookups |
| Prisma | `apps/api/src/prisma/` | DB access (`referenceDb()` → `era_data_hub` only) |
| Reference policy | `GET/PATCH /registry/v1/admin/reference-policy` | Per-catalog external fetch + FX code lists |
| FX display codes | `GET /registry/v1/fx/display-codes` | Dashboard and CBAR-check codes |
| FX rates | `GET /registry/v1/fx/rates` | FINAL on the date. `fallback=previous` is dashboard-only. Convert uses FINAL on the date, or the latest FINAL on or before it (the bulletin CBAR keeps on weekends, holidays, and before today's publish). Ingest 09:30 Asia/Baku then every 30 min until today's FINAL |

**Schema:** `packages/database/prisma/schema.prisma` (includes ISO `Currency` catalog — distinct from `CbarOfficialRate` FX).

Cross-system catalog sync: `db:sync-from-finance` (includes currencies upsert by code). See `docs/adr/era-data-hub.md`.
