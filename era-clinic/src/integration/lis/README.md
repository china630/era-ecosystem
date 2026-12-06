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

Staff session routes: `GET /api/lab-orders/:id/specimens`, `POST /api/lab-specimens/:id/print`, `GET .../label.pdf`, `POST .../recollect`; connector agent **0.3.1+**: `POST /api/lis/connectors/register`, `GET /api/lis/connectors/me?installId=`, `GET /api/lis/labs`, `POST /api/lis/code-maps`. **0.3.2 / v0.4:** `POST /api/lis/raw-results` (+ legacy `device-results` → buffer), `POST /api/lis/unmatched/sync`, `GET /api/lis/unmatched/summary`, `GET /api/lis/patients/board` (patient index), `GET /api/lis/patients/:ref/board` (ordered panels + all analytes + latest raw), `GET /api/patients/:id/lab-unreleased`, `POST /api/lab-unreleased/archive`, cron `lab-distribution-reconcile`. Ops UI: **`/lis/patient-board`** is the LIS buffer desk (staff session; connector pairing is connector-app only). Detail tabs merge ordered services into families **Qan / Biokimya / İnfeksiyon / Sidik** (+ other). Manual/buffer edit → `POST /api/lis/raw-results` with `analyteCode`. **`/lab-orders?lane=lab|diagnostic`** Open/Eye/double-click / create → `LabOrderWorkflowModal` (manual + Word → `LabResult` / BL directly; not the raw buffer). Patient-board stays on its own nav item. Also `/lis/*` connectors/devices/code-map/unmatched/unreleased/labels; legacy `/admin/lis-*` and `/lab-orders/unreleased|unmatched` redirect. Code-map screen: `GET /api/admin/lis-code-maps` (tenant) + `GET /api/admin/lis-analyte-aliases` (platform glossary); both need `lis.connector.admin`. Lab modal: collect without auto-print; Çap et for labels (`labelCode`).

### Ops — v0.4 buffer migrate + alias seed (staging/prod)

Do **not** `db push`. Apply create-only migrations, then optional platform alias seed:

```bash
# from era-clinic
npx prisma migrate deploy
node prisma/load-instrument-analyte-aliases.mjs
```

Required for buffer UI: `20261204100000_lab_raw_result_buffer` (and any sibling `20261204*` LIS migrations in the same wave). Alias CSV: `prisma/seed-data/instrument-analyte-aliases.csv`.

## Admin

- `/lis/connectors` (redirect from `/admin/lis-connectors`) — pairing codes, **approve** / **reject**, revoke, held queue, fingerprint, device SoR, unmatched OPEN counter, **update channel / pinnedVersion**.
- SA only: `GET/POST /api/admin/lis-connector-releases` (+ revoke). Storage/signing keys in `system_config` (`lis_update.storage_dir`, `lis_update.ed25519_private_key_pem`).
- `/lis/devices` — ERA profile catalog sync, create device from template, accept suggestions (S8).
- `/lis/labels` — TSPL template CRUD; Code128 SVG uses `labelCode`.
- File import profiles and panel templates live at `/lis/panel-templates`.

Seed catalog JSON: `prisma/seed-data/lis-profile-templates/catalog.json` (from `apps/era-lab-connector/profiles/builtin`). Migration `20261201120000_lis_profile_templates` is create-only.

## Contracts

Shared Zod types: `packages/era-contracts/src/clinic/lis-connector.ts` (+ `__fixtures__/lis/`).

## Related

- `docs/adr/clinic/lis-connector.md`
- `docs/era-lab-connector-spec.md` §9, §13
- `apps/era-lab-connector` (desktop agent — `0.3.2` unmatched store + Button/Toast; `0.3.1` register/approve, codeMap, CRC hold)