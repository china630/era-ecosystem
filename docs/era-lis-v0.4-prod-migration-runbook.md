# ERA LIS v0.4 — runbook прод-миграций (этап 0)

Документ **инструктивный**: выполнять SQL и перезапуск только после согласования с дежурным, на копии схемы и с бэкапом. Пароли и хосты — **плейсхолдеры**.

**Подключение (пример):**

```text
PGHOST=<PROD_DB_HOST>
PGPORT=5432
PGDATABASE=<CLINIC_DB_NAME>
PGUSER=<DB_ADMIN_USER>
# PGPASSWORD=<секрет из vault>  — не в git
```

Клиент: `psql "$DATABASE_URL"` или `psql -h … -U … -d … -v ON_ERROR_STOP=1`.

---

## (а) Проверки перед применением

```sql
-- Колонки регистрации коннектора (миграция 20261203120000)
SELECT column_name
FROM information_schema.columns
WHERE table_name = 'lis_connector'
  AND column_name IN ('install_id', 'hostname', 'status_reason', 'approved_at');

-- История Prisma (ожидаемые имена с 2026-12-03)
SELECT migration_name, finished_at
FROM "_prisma_migrations"
WHERE migration_name >= '20261203'
ORDER BY 1;

-- Хранилище результатов прибора
SELECT to_regclass('public.lab_device_result') AS lab_device_result;
SELECT typname FROM pg_type WHERE typname IN ('LabDeviceResultRelease', 'LabDeviceResultRecognition');

-- Uyğunsuz / unmatched
SELECT to_regclass('public.lis_unmatched_item') AS lis_unmatched_item;
SELECT typname FROM pg_type WHERE typname = 'LisUnmatchedItemStatus';

-- Политики tenant (lab_* / lis_unmatched_* на Tenant)
SELECT column_name
FROM information_schema.columns
WHERE table_name = 'Tenant'
  AND column_name LIKE 'lab_%' OR column_name LIKE 'lis_unmatched_%'
ORDER BY 1;
```

**Readiness API (после выката образа с этапом 0):** `GET /api/ready` → `200 {ok:true}`; при незастампленных миграциях → `503 {ok:false, pendingMigrations:[…]}`. Liveness: `GET /api/health` → всегда `200` для Docker healthcheck.

---

## (б) Идемпотентные SQL-обёртки (три миграции 2026-12-03)

Выполнять **по порядку**, только отсутствующие объекты. Смысл совпадает с `era-clinic/prisma/migrations/*/migration.sql`.

### 1. `20261203120000_lis_connector_register`

```sql
-- Enum: отдельно, без транзакции (как в миграторе: non-txn ALTER TYPE)
ALTER TYPE "LisConnectorStatus" ADD VALUE IF NOT EXISTS 'REJECTED';

DO $$ BEGIN
  ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "install_id" TEXT;
  ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "hostname" TEXT;
  ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "requested_by_user_id" TEXT;
  ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "approved_by_user_id" TEXT;
  ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "approved_at" TIMESTAMP(3);
  ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "rejected_by_user_id" TEXT;
  ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMP(3);
  ALTER TABLE "lis_connector" ADD COLUMN IF NOT EXISTS "status_reason" TEXT;
END $$;

CREATE INDEX IF NOT EXISTS "lis_connector_organizationId_install_id_idx"
  ON "lis_connector" ("organizationId", "install_id");
```

### 2. `20261203140000_lab_device_results_storage`

```sql
DO $$ BEGIN
  CREATE TYPE "LabDeviceResultRelease" AS ENUM ('UNRELEASED', 'RELEASED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "LabDeviceResultRecognition" AS ENUM ('RECOGNIZED', 'UNRECOGNIZED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "lab_device_result" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "patient_ref_id" TEXT NOT NULL,
    "visit_id" TEXT,
    "clinical_episode_id" TEXT,
    "source_lab_order_id" TEXT,
    "source_specimen_id" TEXT,
    "lis_result_set_id" TEXT,
    "lis_device_id" TEXT,
    "device_name" TEXT,
    "connector_id" TEXT,
    "device_code" TEXT NOT NULL,
    "analyte_code" TEXT,
    "recognition" "LabDeviceResultRecognition" NOT NULL,
    "release" "LabDeviceResultRelease" NOT NULL DEFAULT 'UNRELEASED',
    "value" TEXT NOT NULL,
    "unit" TEXT,
    "ref_min" TEXT,
    "ref_max" TEXT,
    "flag" "LabResultFlag" NOT NULL DEFAULT 'NORMAL',
    "device_flags_json" TEXT,
    "observed_at" TIMESTAMP(3) NOT NULL,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "released_lab_order_item_id" TEXT,
    "released_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "archive_reason" TEXT,
    "dedupe_key" TEXT NOT NULL,
    CONSTRAINT "lab_device_result_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "lab_device_result_dedupe_key_key" ON "lab_device_result"("dedupe_key");
CREATE INDEX IF NOT EXISTS "lab_device_result_organization_id_patient_ref_id_release_idx"
  ON "lab_device_result"("organization_id", "patient_ref_id", "release");
CREATE INDEX IF NOT EXISTS "lab_device_result_organization_id_release_received_at_idx"
  ON "lab_device_result"("organization_id", "release", "received_at");
CREATE INDEX IF NOT EXISTS "lab_device_result_organization_id_analyte_code_idx"
  ON "lab_device_result"("organization_id", "analyte_code");

ALTER TABLE "LabOrderItem" ADD COLUMN IF NOT EXISTS "fulfilled_from_specimen_id" TEXT;
ALTER TABLE "LabOrderItem" ADD COLUMN IF NOT EXISTS "fulfilled_from_at" TIMESTAMP(3);
ALTER TABLE "LabOrderItem" ADD COLUMN IF NOT EXISTS "fulfilled_auto" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "DiagnosticService" ADD COLUMN IF NOT EXISTS "stability_hours" INTEGER;
ALTER TABLE "DiagnosticService" ADD COLUMN IF NOT EXISTS "auto_publish" BOOLEAN;
ALTER TABLE "DiagnosticService" ADD COLUMN IF NOT EXISTS "fulfill_required_codes_json" TEXT;

ALTER TABLE "DiagnosticAnalyte" ADD COLUMN IF NOT EXISTS "stability_hours" INTEGER;
ALTER TABLE "DiagnosticAnalyte" ADD COLUMN IF NOT EXISTS "auto_publish" BOOLEAN;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lab_stability_default_hours" INTEGER NOT NULL DEFAULT 2;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lab_auto_publish_default" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lab_unreleased_archive_days" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_auto_archive_days" INTEGER NOT NULL DEFAULT 7;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_retention_days" INTEGER NOT NULL DEFAULT 90;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "lis_unmatched_highlight_hours" INTEGER NOT NULL DEFAULT 24;
```

### 3. `20261203150000_lis_unmatched_sync`

```sql
DO $$ BEGIN
  CREATE TYPE "LisUnmatchedItemStatus" AS ENUM ('OPEN', 'CLOSED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "lis_unmatched_item" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "connector_id" TEXT NOT NULL,
    "install_id" TEXT,
    "device_name" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "pid_raw" TEXT,
    "pid_current" TEXT,
    "reason" TEXT NOT NULL,
    "status" "LisUnmatchedItemStatus" NOT NULL DEFAULT 'OPEN',
    "close_reason" TEXT,
    "close_comment" TEXT,
    "closed_by_user_id" TEXT,
    "auto_archived" BOOLEAN NOT NULL DEFAULT false,
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_event_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lis_unmatched_item_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "lis_unmatched_item_organization_id_connector_id_external_id_key"
  ON "lis_unmatched_item"("organization_id", "connector_id", "external_id");
CREATE INDEX IF NOT EXISTS "lis_unmatched_item_organization_id_status_idx"
  ON "lis_unmatched_item"("organization_id", "status");
CREATE INDEX IF NOT EXISTS "lis_unmatched_item_connector_id_idx" ON "lis_unmatched_item"("connector_id");

CREATE TABLE IF NOT EXISTS "lis_unmatched_event" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "old" TEXT,
    "new" TEXT,
    "by_user_id" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "comment" TEXT,
    CONSTRAINT "lis_unmatched_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "lis_unmatched_event_item_id_at_idx" ON "lis_unmatched_event"("item_id", "at");
CREATE INDEX IF NOT EXISTS "lis_unmatched_event_organization_id_idx" ON "lis_unmatched_event"("organization_id");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'lis_unmatched_event_item_id_fkey'
  ) THEN
    ALTER TABLE "lis_unmatched_event"
      ADD CONSTRAINT "lis_unmatched_event_item_id_fkey"
      FOREIGN KEY ("item_id") REFERENCES "lis_unmatched_item"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
```

Повторить проверки из раздела (а).

---

## (в) Штамп `_prisma_migrations` (только отсутствующие)

**Только если** SQL уже применён вручную и схема совпадает с образом. Checksum = `sha256` файла `migration.sql` (как `docker/scripts/docker-migrate-deploy.mjs`).

На станции с репозиторием (плейсхолдер пути):

```bash
# пример: node -e "..." для каждого имени
# NAMES="20261203120000_lis_connector_register 20261203140000_lab_device_results_storage 20261203150000_lis_unmatched_sync"
```

SQL-вставка (подставить `<UUID>`, `<SHA256>` из файла):

```sql
INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, applied_steps_count)
VALUES (
  '<UUID>',
  '<SHA256_HEX_ИЗ_ФАЙЛА>',
  NOW(),
  '20261203120000_lis_connector_register',
  NULL,
  1
)
ON CONFLICT (id) DO NOTHING;
```

Повторить для `20261203140000_lab_device_results_storage` и `20261203150000_lis_unmatched_sync`, только если `migration_name` ещё отсутствует:

```sql
SELECT migration_name FROM "_prisma_migrations"
WHERE migration_name IN (
  '20261203120000_lis_connector_register',
  '20261203140000_lab_device_results_storage',
  '20261203150000_lis_unmatched_sync'
);
```

**Не использовать** `MIGRATE_BASELINE_STAMP=1` на проде, если схема не совпадает — штамп без SQL запрещён мигратором v0.4.

---

## (г) Перезапуск и логи

```bash
# плейсхолдер: каталог compose на прод-сервере
cd <PROD_COMPOSE_DIR>
docker compose -f <COMPOSE_FILE> pull clinic
docker compose -f <COMPOSE_FILE> up -d clinic
docker compose -f <COMPOSE_FILE> logs -f clinic 2>&1 | grep -E '\[migrate\]|\[entrypoint\]'
```

Ожидаемые строки:

- `[migrate] applied N / pending: …` или `database is up to date`
- при ошибке: `[migrate] failed <name>: …` и контейнер **не** стартует (exit 1)
- `[entrypoint] docker-migrate-deploy failed — aborting container start`

Проверка readiness:

```bash
curl -sS -o /dev/null -w "%{http_code}" https://<CLINIC_HOST>/api/ready
```

---

## (д) Проверка UI

1. Вход в клинику под сотрудником с правами LIS.
2. **Admin → LIS connectors:** таблица коннекторов открывается без 503 `schema_not_ready`.
3. Коннектор: саморегистрация → статус **PENDING** → **Təsdiq et** → **ACTIVE**.
4. **Kod yarat** (карта аналитов / code-map): генерируется код без ошибки.
5. При сбое API в UI — сообщение по полю `code`, не сырой текст Prisma.

---

## Справка: поведение мигратора v0.4 (образ GHCR)

- Advisory lock `87261401` на весь прогон (один вызов `psql`).
- Каждая миграция в `BEGIN … COMMIT`, кроме `ALTER TYPE … ADD VALUE` (`[migrate] non-txn ALTER TYPE`).
- Пустая `_prisma_migrations` + существующие таблицы **без** `MIGRATE_BASELINE_STAMP=1` → ошибка, без штампа.
- `SKIP_PRISMA_MIGRATE=1` — пропуск миграций (только аварийно).