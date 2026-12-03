# Clinic LIS integration port (CLI-23)

**Status:** **API** — ERA Lab Connector server path is implemented; live analyzer UAT is not signed off.

## Modes

| Mode | Behavior |
|------|----------|
| `disabled` | Default env adapter flag (`ERA_CLINIC_LIS_ADAPTER=disabled`). Manual import via `LisFileProfile` still available. |
| `connector` | Windows **ERA Lab Connector** uses `/api/lis/v1/*` (pairing, worklist, print jobs, result ingest). |
| `file` | Watch-folder / SFTP via `lab_import` + `LisFileProfile`. |
| `hl7` | Reserved legacy listener; not used when connector is active. |

## Specimen barcodes

- Collect (`POST /api/lab-orders/:id/collect`) creates `LabSpecimen` per diagnostic `containerType` (default `DEFAULT`).
- Barcodes: 9-digit org counter + Luhn check digit (10 digits total), unique per `organizationId`.
- Recollect marks old specimen `REJECTED` and issues a new barcode.

## Connector API (Bearer `lisc_*`)

| Area | Routes |
|------|--------|
| Pairing | `POST /api/lis/v1/pair` |
| Sync | `GET /api/lis/v1/config`, `POST /api/lis/v1/heartbeat` |
| Worklist | `GET /api/lis/v1/worklist`, `.../by-barcode/:barcode`, `.../search` |
| Print | `GET /api/lis/v1/print-jobs/next`, `POST .../:id/ack` |
| Ingest | `POST /api/lis/v1/raw-results` (v0.4 buffer → distributor); legacy `result-sets` / staff `device-results` also land in `LabRawResult` |
| Staff PIN | `POST /api/lis/v1/staff/verify` (local user login + PIN/password) |
| Profiles | `GET /api/lis/v1/profile-templates`, `POST /api/lis/v1/profile-suggestions` |
| Operator update | `GET /api/lis/v1/update/check`, `GET .../update/download/:id` (Range), `POST .../update/report` |

HMAC signs the **raw HTTP body** (`express.json` `verify` → `req.rawBody`). Unverified device profiles coerce `AUTO_SEND` → `TECH_REVIEW`.

Staff session routes: `GET /api/lab-orders/:id/specimens`, `POST /api/lab-specimens/:id/print`, `GET .../label.pdf`, `POST .../recollect`; connector agent **0.3.1+**: `POST /api/lis/connectors/register`, `GET /api/lis/connectors/me?installId=`, `GET /api/lis/labs`, `POST /api/lis/code-maps`. **0.3.2 / v0.4:** `POST /api/lis/raw-results` (+ legacy `device-results` → buffer), `POST /api/lis/unmatched/sync`, `GET /api/lis/unmatched/summary`, `GET /api/lis/patients/:ref/board`, `GET /api/patients/:id/lab-unreleased`, `POST /api/lab-unreleased/archive`, cron `lab-distribution-reconcile`. Ops UI: **`/lis/*`** (connectors/devices/code-map/unmatched/unreleased/labels); legacy `/admin/lis-*` and `/lab-orders/unreleased|unmatched` redirect. Lab modal: collect without auto-print; Çap et for labels (`labelCode`).

## Admin

- `/lis/connectors` (redirect from `/admin/lis-connectors`) — pairing codes, **approve** / **reject**, revoke, held queue, fingerprint, device SoR, unmatched OPEN counter, **update channel / pinnedVersion**.
- SA only: `GET/POST /api/admin/lis-connector-releases` (+ revoke). Storage/signing keys in `system_config` (`lis_update.storage_dir`, `lis_update.ed25519_private_key_pem`).
- `/lis/devices` — ERA profile catalog sync, create device from template, accept suggestions (S8).
- `/lis/labels` — TSPL template CRUD; Code128 SVG uses `labelCode`.
- File import profiles remain at `/admin/lis-profiles`.

Seed catalog JSON: `prisma/seed-data/lis-profile-templates/catalog.json` (from `apps/era-lab-connector/profiles/builtin`). Migration `20261201120000_lis_profile_templates` is create-only.

## Contracts

Shared Zod types: `packages/era-contracts/src/clinic/lis-connector.ts` (+ `__fixtures__/lis/`).

## Related

- `docs/adr/clinic/lis-connector.md`
- `docs/era-lab-connector-spec.md` §9, §13
- `apps/era-lab-connector` (desktop agent — `0.3.2` unmatched store + Button/Toast; `0.3.1` register/approve, codeMap, CRC hold)