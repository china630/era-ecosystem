# ERA LIS v0.4: исполняемый промпт (коннектор 0.4.0 + веб-LIS + backend)

Репозиторий: `D:\My Projects\era-ecosystem`. Коннектор: `apps\era-lab-connector` (Go + Wails v3 + React/TS). Backend/веб: `era-clinic` (Next.js + Nest-native, Prisma, next-intl). Контракты: `packages\era-contracts`. Деплой: `docker/`, `docker-compose.prod.yml`, `.github/workflows/`.

**Сначала прочитай описание целиком:** `docs/era-lis-v0.4-spec.md` (решения D1–D17, алгоритм §5.4, критерии §12). Справочники: `docs/era-lis-analyte-glossary.md`, `docs/era-lis-analyte-map.csv` (seed), `docs/era-lis-web-audit.md` (аудит веба с файлами/строками).
**v0.4 заменяет v0.3.2** (`docs/era-lab-connector-v0.3.2-lab-workflow-cursor-prompt.md`): всё ещё актуальное из v0.3.2 перенесено ниже. Где v0.3.2 противоречит этому файлу, прав этот файл (таблица в §1.3). v0.3.1 (`docs/era-lab-connector-v0.3.1-fixes-cursor-prompt.md`) считается применённым; проверь это на этапе 0 и ничего из него не откатывай.
Версия коннектора после промпта: **0.4.0** (`build/config.yml`, `build/windows/info.json`, `Version()` в `internal/app/connector_api.go`).

## 0. Правила (обязательны)
- **Без коммитов:** не делай `git commit`/`push`/веток/stash/reset. Рабочая копия грязная (коннектор 0.3.2 не закоммичен), чужие изменения не трогать и не откатывать.
- **Миграции только create-only:** новые таблицы, новые NULL-колонки или колонки с DEFAULT, новые индексы, новые enum через `CREATE TYPE` (новые статусы делать строками или новыми enum, без `ALTER TYPE … ADD VALUE`). Нельзя DROP, RENAME, `SET NOT NULL`, смену типа или default, перенос/правку данных в миграции. Уже существующие миграции **не редактировать**. Писать SQL с `IF NOT EXISTS`, где Postgres это позволяет (для `CREATE TYPE` использовать `DO $$ … EXCEPTION WHEN duplicate_object …`). Не запускать `migrate deploy/dev`, `db push` и БД; проверка через `npx prisma validate` + `npx prisma generate`.
- **`.env` не трогать** и новых env-переменных для настроек организаций не вводить: настройки организаций в БД (`Tenant`, каталоги), платформенные в существующих механизмах.
- **Без хардкода Nafta:** никаких кодов панелей/пакетов/услуг/организаций в коде; всё из каталога/настроек/глоссария. Префикс refCode (`P-`) и длину номера не хардкодить, только через `src/domain/patient/patient-ref-code.ts`.
- **Тесты лёгкие, максимум 2 воркера:** `jest --maxWorkers=2` только по затронутым spec-файлам и LIS/lab-профилю; `go test -p 2` (с `GOMAXPROCS=2`). Тяжёлые команды не запускать параллельно. Не запускать exe, службы, dev-серверы, e2e.
- Код, комментарии, имена в БД: английский. UI: **az/ru/en** через i18n (коннектор `frontend/src/i18n/{az,en,ru}.ts`, ERA `messages/{az,en,ru}.json`), одинаковые ключи, без голых ключей и смеси языков.
- Не ломать: приём с приборов, ACK, фреймеры, idempotency, DPAPI-токены, статусы `PENDING/ACTIVE/REJECTED/REVOKED`, outbox, существующие контракты (только необязательные поля).
- Не писать ФИО/результаты пациентов в логи и фикстуры. Не придумывать клинические значения (окна стабильности, автопубликацию по аналитам): только настройки + консервативные дефолты + `TODO(verify)`.
- Поиск по коду точечный (`Select-String`/`Get-ChildItem` по узким папкам).

## 1. Контекст

### 1.1 Что уже в коде (проверено 03.12.2026; номера строк ориентировочные)
- **Регистрация/привязка:** `src/domain/lis/lis-connector-register.service.ts` (`registerLisConnector` :47, `create` :70, `getLisConnectorMe` :113 → 404 «Install not registered» :118, `approve` :158, `reject` :215, `upsertLisCodeMap` :288); `src/domain/lis/lis-pairing.service.ts` (`createLisConnectorPending` :25–48); `nest/native/controllers/lis_connectors-session.controller.ts` (`toHttpException` :23–29, отдаёт `e.message` любого Error как 400); `admin_lis-connectors.controller.ts` (create :108–122 без перехвата → 500; маппинг ошибок :508); `src/domain/lis/lis-connector-admin.service.ts` (`listLisConnectors` :5–31 выбирает новые колонки).
- **Миграции 3.12** (все в HEAD, на проде, по симптомам, не применены): `20261203120000_lis_connector_register` (идемпотентна, есть `ALTER TYPE … ADD VALUE IF NOT EXISTS 'REJECTED'`), `20261203140000_lab_device_results_storage` и `20261203150000_lis_unmatched_sync` (**не идемпотентны**: `CREATE TYPE`/`CREATE TABLE` без `IF NOT EXISTS`).
- **Деплой:** `docker/Dockerfile.satellite` (генерирует `prisma/baseline.sql`, копирует `docker/scripts/docker-migrate-deploy.mjs` и `satellite-entrypoint.sh`); `satellite-entrypoint.sh:10-12` при ошибке мигратора только `WARN`; `docker-migrate-deploy.mjs`: lock в отдельной psql-сессии (:161), штамп без выполнения при пустой истории (:176–180), каждая миграция без транзакции (:145); `era-clinic/Dockerfile` + `era-clinic/docker-entrypoint.sh:10-12` (нет скрипта в образе, `npx prisma db push … || true`). Какой Dockerfile реально собирает clinic, проверь в `.github/workflows/build-images.yml` (матрица из шага `plan`).
- **Хранилище v0.3.2:** `LabDeviceResult` (`schema.prisma` ~3486, `patientRefId` NOT NULL, `dedupeKey` unique), `src/domain/lab/lab-device-results.service.ts` (`storeDeviceLines`, `claimUnreleasedForItems`, `archiveExpiredUnreleased`, `restoreUnreleased`, `findFreshUnreleasedByAnalyte`, `rematchUnrecognizedAfterCodeMaps`), `lab-order-fulfill-from-storage.service.ts` (`fulfillOrderFromStorage`), `lab-release-policy.ts` (`decideRelease`, `effectiveAutoPublish`, `effectiveStabilityHours`), `src/domain/lis/lis-device-results.service.ts` (`resolveIngestDeviceLines`, `ingestDeviceLines`), `lis-ingest.service.ts` (машинный канал), `lab-order-write.service.ts`, кроны `cron_lab-unreleased-archive`, `cron_lis-unmatched-archive`; страницы `app/lab-orders/unreleased|unmatched`.
- **Словари:** `AnalyteDictionary` (~1199, глобальный, `code` unique, без LOINC/decimals), `DiagnosticAnalyte` (на панель), `LisCodeMap` (~3368, на устройство: `deviceCode → analyteCode → serviceCode`, `unitFactor/unitOffset`). Seed `prisma/seed-data/analyte-dictionary.json` (333 аналита), `diagnostic-lab-catalog.json` (51 панель).
- **Штрихкод/этикетка:** `src/domain/lab/lab-specimen.service.ts` (`issueBarcode` :16–31 = счётчик 9 цифр + Luhn; `createSpecimensForOrder` :39; `collectLabOrderWithSpecimens` :175, `printRoute` по умолчанию `BROWSER` :225), `lab-orders__id_collect.controller.ts:45` (`print` по умолчанию true), `src/domain/lis/luhn.ts` (`normalizeBarcodeCandidate`), `lab-specimens__id_label_pdf.controller.ts` (SVG с `Content-Type image/svg+xml` под `.pdf`), `src/domain/lis/lis-label-template.ts` (`buildPdfLabelSvg` без штрихкода и без экранирования), `src/components/LabOrderWorkflowModal.tsx` (`window.open` :413 и :457).
- **Меню:** `src/domain/nav/clinic-nav.ts` (Laboratoriya-подпункты :214–249; LIS-админка в `setup:templates` :530–557). Права: `src/lib/auth/clinic-permissions.ts`.
- **i18n-пропуски:** `app/admin/note-templates/page.tsx` (`admin.noteTemplatesTitle`, `admin.noteTemplatesHint`, `admin.noteTemplatesEditSections`, `admin.version`, `common.saving` нет в az/en/ru), `app/lab-orders/page.tsx` (`common.yes`, `common.no`).
- **Коннектор (рабочая копия 0.3.2):**
  - URL сервера: `internal/app/connector_era.go:44-52` (fallback `https://clinic.era-365.online`);
  - сессия 8 ч и сохранение: `connector_era.go:123,138`, `connector_runtime.go:116-122`;
  - слушатели по умолчанию: `internal/core/capture/config.go:54` (`finecare-udp-8001`, `finecare-udp-20035`), тест `config_test.go:100`;
  - профили: `internal/core/profile/builtin/*`;
  - маппинг: `internal/core/labmap/map.go` (`mythicDirect`);
  - UI: `frontend/src/App.tsx`, `screens/*` (`AnalysesEra`, `UnmatchedScreen`, `Queue`, `Audit`, `Lab`, `LoginScreen`), `ui/{Button,Toast,Checkbox,Spinner}.tsx`, `ui/tokens.css`.
- **Control plane («Архитектор»):** `docs/CONTROL_PLANE_ARCHITECTURE.md`. URL сателлита: `SatelliteEndpoint.baseUrl` на `(organizationId, satelliteKey)`, `GET /v1/satellites/launch-url` (`era-orchestrator`).

### 1.2 Проверка v0.3.1/v0.3.2 (этап 0, занести в отчёт таблицей «есть/нет/частично»)
Регистрация ПК (`connector_register.go`, `register`/`me`, Approve/Reject/Revoke), codeMap P0 (`POST /api/lis/code-maps`, «Kod təyin et» в коннекторе), частичная отправка и `WAITING_APPROVAL`, служебные кадры Mythic не в Uyğunsuz, `internal/core/unmatched` (ID daxil et, закрытие с причиной, авто-архив, архив/восстановление), зеркало `LisUnmatchedItem` + `summary`, общий Button/Toast/Checkbox и охранный тест «нет голых `<button`», хранилище `LabDeviceResult` + докупка + `decideRelease` + `publishLabOrder`. Что есть, переиспользуй; чего нет, делай в рамках соответствующего этапа v0.4.

### 1.3 Конфликты v0.3.2 → решение v0.4
| v0.3.2 | v0.4 |
|---|---|
| §3.3: машинный и staff-каналы применяют строки к заказу (`writeLabResultsForOrder`) и параллельно пишут хранилище | Каналы пишут **только** в буфер `LabRawResult`; в `LabResult` пишет только раскладчик (этап 1). Старые эндпоинты остаются совместимыми, но внутри идут в буфер. |
| §4.3: AssignID → сразу отправка в заказ через `/api/lis/device-results` | AssignID → отправка строк в буфер с исправленным ID (или PATCH ID у уже отправленных строк буфера) → раскладка. |
| Хранилище = только незаказанные значения | Буфер = **все** значения; `LabDeviceResult` = хранилище невыданного (раскладчик создаёт строку при `STORED`). |
| `RERUN_DIFFERS` только как причина остановки | Любое расхождение с уже записанным значением → `CONFLICT` (без перезаписи) с решением в UI. |
| Ручной ввод в вебе пишет `LabResult` напрямую | Через буфер (`source=MANUAL`) + синхронная раскладка. |
| Штрихкод не затрагивался | Этикетка = ID пациента (этап 4). |
| `codeMap` клиники = единственный источник | Цепочка: `LisCodeMap` (override) → платформенный алиас → нераспознано (этап 3). |
| Сессия коннектора сохраняется | Вход после каждого запуска, 4 ч (этап 6). |

## 2. Порядок этапов (строго по порядку; если не успеваешь, остановись после завершённого этапа и отчитайся)
| Этап | Содержание | Приоритет |
|---|---|---|
| **0** | Проверка состояния + регистрация/миграции/мигратор/ошибки + runbook для прода | P0 |
| **1** | Буфер `LabRawResult`, раскладчик, задачи + cron 5 мин, конфликты, ручной ввод через буфер | P0 |
| **2** | Округление (decimals) | P0 |
| **3** | Платформенный глоссарий (словарь, алиасы, seed, цепочка, UI с автодополнением) | P1 (схема и цепочка P0) |
| **4** | Этикетка/штрихкод/печать по кнопке/XSS | P0 (XSS и авто-открытие) / P1 (Code128 по шаблону) |
| **5** | Веб-LIS: меню, страницы, i18n, модал | P1 |
| **6** | Коннектор 0.4.0: контракт буфера, вход/сессия, URL, UDP, окно пациента, UI, Uyğunsuz из v0.3.2 | P0 (контракт, вход, UDP) / P1 (UI) |
| **7** | Тесты, gates, UAT, итоговая сводка | обязательно |

## 3. Этап 0: регистрация, миграции, ошибки
1. Заполни таблицу §1.2.
2. **Runbook (документ, не выполнять):** создай `docs/era-lis-v0.4-prod-migration-runbook.md` (по-русски):
   - (а) проверки:
     - `SELECT column_name FROM information_schema.columns WHERE table_name='lis_connector' AND column_name IN ('install_id','hostname','status_reason','approved_at');`
     - `SELECT migration_name, finished_at FROM "_prisma_migrations" WHERE migration_name >= '20261203' ORDER BY 1;`
     - существование `lab_device_result`, `lis_unmatched_item`, типов `LabDeviceResultRelease`, `LisUnmatchedItemStatus`, колонок `Tenant.lab_*`;
   - (б) **идемпотентные** SQL-обёртки для трёх миграций: `DO $$ BEGIN CREATE TYPE … EXCEPTION WHEN duplicate_object THEN NULL; END $$;`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, FK через проверку `pg_constraint`. Текст выводится из существующих `migration.sql` без изменения смысла;
   - (в) штамп в `_prisma_migrations` (checksum = sha256 файла, как в мигаторе) только для отсутствующих имён;
   - (г) `docker compose … restart clinic`, где смотреть логи (`[migrate]`);
   - (д) проверка UI: «Kod yarat» → код; таблица коннекторов видна; авто-регистрация → PENDING → Təsdiq et → ACTIVE.

   Команды прод-доступа не придумывать (хост, пароли): только плейсхолдеры.
3. **Мигратор** `docker/scripts/docker-migrate-deploy.mjs`:
   - весь прогон одной сессией `psql` (lock + SQL) или lock-таблица; каждая миграция в транзакции (`BEGIN … COMMIT`), кроме файлов с `ALTER TYPE … ADD VALUE` (их без транзакции, с пометкой в логе);
   - штамп без выполнения (ветка `done.size===0 && tables>0`) только при `MIGRATE_BASELINE_STAMP=1` (переменная деплоя, не настройка клиники), иначе ошибка с понятным текстом;
   - лог `[migrate] applied N / pending list / failed <name>: <err>`;
   - код выхода ≠0 при ошибке.
4. **Entrypoint** `docker/scripts/satellite-entrypoint.sh`: при ошибке мигратора `exit 1` (контейнер не стартует), кроме `SKIP_PRISMA_MIGRATE=1`. В `era-clinic/docker-entrypoint.sh` убрать «тихие» `2>/dev/null || … || true`: если файл используется в сборке, вызвать мигратор так же (скопировать скрипт в образ в `era-clinic/Dockerfile` и поставить `postgresql-client`); если не используется, пометить устаревшим и описать в отчёте.
5. **Readiness:** `/api/health` (или новый `/api/ready`) отвечает `503 {pendingMigrations:[…]}`, если в БД нет ожидаемых миграций (сравнить список папок `prisma/migrations` с `_prisma_migrations`, кэш 60 с). Healthcheck в Dockerfile не ломать (проверь порт: в `era-clinic/Dockerfile` `EXPOSE 3203`, но healthcheck на `3306`; исправь, если файл используется).
6. **Ошибки API:** общий маппер для LIS-контроллеров (`lis_connectors-session`, `admin_lis-connectors`, `lis_v1`, `lis_device-results`, `lis_unmatched`):
   - `LisConnectorServiceError` → его код/статус;
   - `Prisma.PrismaClientKnownRequestError` (P2002 → 409 `conflict`, P2025 → 404, P2022/P2021 → 503 `schema_not_ready`) и прочие → 500 `internal` с `requestId`;
   - сырой текст только в лог.

   Фронты (коннектор, `/admin/lis-connectors`) показывают локализованный текст по `code`.
7. Тесты: маппер ошибок (P2022 → 503 без текста Prisma); мигратор (unit на функцию выбора ветки: пустая история + таблицы без флага → ошибка).

## 4. Этап 1: буфер и раскладка (ядро; спецификация §5)
### 4.1 Миграция `…_lab_raw_result_buffer` (create-only)
- Таблица `LabRawResult` (`lab_raw_result`), поля по спецификации §5.2 (`distState` строкой + CHECK не нужен; валидировать в коде).
- Индексы: `(organization_id, dist_state, received_at)`, `(organization_id, patient_ref_id, dist_state)`, `(organization_id, patient_id_raw)`, `(organization_id, connector_id, received_at)`; `dedupe_key` unique.
- Таблица `LabDistributionJob` (`lab_distribution_job`): `id`, `organizationId`, `patientRefId?`, `rawResultId?`, `reason` (`insert|order_created|item_added|paid|reconcile|manual`), `status` (`PENDING|RUNNING|DONE|FAILED`), `attempts`, `lastError?`, `runAfter`, timestamps; частичный unique `(organization_id, patient_ref_id) WHERE status='PENDING'` (в SQL миграции, в Prisma как `@@index`).
- NULL-колонки: `LabDeviceResult.rawResultId`, `LabResult.rawResultId`, `LabResult.valueRaw`.

### 4.2 Сервисы
- `src/domain/lab/lab-raw-results.service.ts`: `storeRawResults(input[])`. Нормализует пациента: `patientIdRaw` → парсер refCode → `patientRefId?`; 6-значный номер, старый 10-значный Luhn-штрихкод (`luhn.ts`), `labOrderIdHint`. Считает `dedupeKey`, `createMany skipDuplicates`, возвращает `{accepted, duplicates, ids}`. После commit ставит задачи `enqueueDistribution(org, patientRefId|rawResultId, reason)` и обрабатывает их in-process (без ожидания ответа клиенту).
- `src/domain/lab/lab-distributor.service.ts`: `distributeForPatient(org, patientRefId)` по алгоритму спецификации §5.4: advisory lock по `(org, patient)`; цепочка кода (этап 3; до этапа 3 `LisCodeMap` + встроенные алиасы); единицы (`unitConverted`); округление (этап 2); кандидаты (визит → эпизод → день Asia/Baku); 0/1/>1 и `AMBIGUOUS`; `WAITING_PAYMENT`; запись `LabResult` или `CONFLICT`; `STORED` → `storeDeviceLines` в `LabDeviceResult` с `rawResultId`; шаги `collect → results → RESULT_READY` через существующие gate-функции (`labCollectDenied`, `labResultsDenied`, `labPublishDenied`, pay-gate), без обхода; `decideRelease` → `publishLabOrder` (если нет, вынести из контроллера publish, как в v0.3.2 §3.5); `complete` не вызывать. Аудит `lab_distributed {rawIds, device, observedAt}`. Строки без пациента → `UNMATCHED`, без кода → `UNRECOGNIZED`, ignore-алиасы → `IGNORED`.
- `resolveConflict(rawId, choice: keep_existing|take_raw, actor)` с аудитом; `reassignRawResult(rawId, patientRefId|labOrderId, actor)` (ручное назначение для `UNMATCHED/AMBIGUOUS`) → раскладка; `closeRawResult(rawId, reason, comment)`.
- Хуки: после создания заказа/позиции (найди все пути: `createLabOrderWithItems` и добавление позиций в `src/domain` и `nest/native/controllers`) и после оплаты (`settledAt` в `src/domain/cashier`) ставить задачу `order_created|item_added|paid` для пациента. Существующий вызов `fulfillOrderFromStorage` оставить (он забирает `STORED`) и вызывать из раскладчика/cron, без дублей логики.
- Cron `nest/native/controllers/cron_lab-distribution-reconcile.controller.ts` (по образцу `cron_lab-unreleased-archive`: `runCronForEachTenant`, секрет cron из существующей конфигурации, регистрация в `clinic-native.module.ts`). Каждые 5 мин (где задаётся расписание других кронов, найди; если вне репо, опиши в runbook): PENDING/FAILED с backoff, `PENDING/WAITING_PAYMENT` буфера, пациенты с UNRELEASED и новыми/оплаченными заказами.

### 4.3 Каналы (все пишут только в буфер)
- Машинный: `POST /api/lis/v1/result-sets` (как сейчас по контракту) → `storeRawResults` (без прямой записи в заказ). Новый явный `POST /api/lis/v1/raw-results`.
- Staff/сессия: `POST /api/lis/device-results` (v0.3.2) → `storeRawResults`. Новый `POST /api/lis/raw-results` (в т.ч. ручной ввод из коннектора: `source:"MANUAL"`, `enteredByUserId` из сессии, `idempotencyKey`).
- Веб-модал «Nəticələri daxil et» (`POST /api/lab-orders/:id/results`) → `storeRawResults` (`MANUAL`, `labOrderIdHint`) + **синхронная** `distributeForPatient` и ответ в прежнем формате (`savedCodes/skippedCodes` + `conflicts`).
- Чтение: `GET /api/lis/patients/:ref/board` (окно пациента коннектора: открытые заказы визита, позиции, значения с источником/автором/временем/`distState`, конфликты, неразобранное пациента); `GET /api/lis/raw-results?state=UNMATCHED|AMBIGUOUS|CONFLICT|UNRECOGNIZED` (веб Uyğunsuz); `PATCH /api/lis/raw-results/:id` (`reassign`, `resolveConflict`, `close`).
- Контракты в `packages/era-contracts/src/clinic/lis-connector.ts` (zod) + spec-тесты; только добавления.
- Права: чтение `lis.unmatched.overview`/`lab.unreleased.view`, действия `lis.results.match` (есть `LIS_RESULTS_MATCH`) или `lab.unreleased.manage`; ручной ввод `api:lab_orders.write`.
- Охранный тест v0.3.2 (импорт `labDeviceResult` только из белого списка) расширить на `labRawResult`. Портал, карта пациента, бланк и печать буфер не читают.

## 5. Этап 2: округление
- Миграция: `AnalyteDictionary.decimals Int?`, `DiagnosticAnalyte.decimals Int?`, `LisCodeMap.decimals Int?`.
- `src/domain/lab/lab-value-format.ts`: чистая функция `roundLabValue(raw: string, decimals: number): string` на строковой/Decimal-арифметике (без float): half-up от нуля; нечисловые не трогать; `<`/`>` + число → округлить число; запятая как разделитель → нормализовать. Эффективная точность: `LisCodeMap.decimals` → `DiagnosticAnalyte.decimals` → `AnalyteDictionary.decimals` → **1**.
- Раскладчик пишет `LabResult.value` = округлённое, `LabResult.valueRaw` = сырое; флаг по округлённому. Веб-показ и PDF/портал используют сохранённое `value`; коннектор показывает округлённое, сырое в подсказке (тот же алгоритм в TS: `frontend/src/lib/roundLabValue.ts` с теми же тест-векторами).
- Админка каталога: поле «Onluq rəqəm sayı / Знаков после запятой / Decimals» (0..4) у аналита.
- Тест-векторы (общие для Go/TS/Jest): `56.672→56.7`, `56.65→56.7`, `0.176→0.2`, `-1.25→-1.3`, `12→12.0` (если decimals=1, нули добавлять: да), `<0.05→<0.1`, `pos→pos`, `3,456→3.5`, decimals=0: `4.5→5`.

## 6. Этап 3: платформенный глоссарий (спецификация §8)
- Миграция: `AnalyteDictionary` + `loincCode?`, `ucumUnit?`, `status String @default("ACTIVE")`; новая глобальная `InstrumentAnalyteAlias` (поля §8 спецификации, без `organizationId`); `LisCodeMap` + `state String @default("CONFIRMED")`, `aliasId?`.
- `LisDevice`: при наличии профиля заполнить `vendor/model/protocol` (если колонок нет, добавить NULL-колонки) для поиска алиасов.
- Seed: скрипт `prisma/seed-data/instrument-analyte-aliases.csv` (скопировать из `docs/era-lis-analyte-map.csv` с теми же колонками) + идемпотентный загрузчик в существующем `db:seed` (платформенный, не tenant): `evidence=capture` → `ACTIVE`, `assumed` → `PROPOSED`, `no_era_pair`/ignore → `IGNORED`-алиас. Добавить в словарь `GRA#`, `GRA%` со `status=PROPOSED` (labelAz/Ru/En, unit `10^9/L`/`%`). LOINC из CSV **не** переносить в `loincCode` (не сверены), только в `note`.
- Резолвер `src/domain/lis/lis-analyte-resolver.ts`: `resolve({orgDeviceId, vendor, model, firmware, protocol, deviceCode, deviceName, unit})` → `{analyteCode, unitFactor, unitOffset, decimals, source: tenant|platform, aliasId}` или `unrecognized`/`ignored`. Нормализация имени (регистр, пробелы, суффикс метода в скобках, `µ` из Latin-1). Identity-fallback только если код есть в словаре **и** не в списке коллизий (`PCT` и т. п., список в таблице алиасов с `status=REJECTED` для identity). Тесты: Mythic `PCT→PLT-PCT`, `HGB` ×10, Mindray `Glucose (GOD-POD Method)→GLU`, `AST/ALT→ignored`, Finecare `30→VITD`, `27→TT3`, неизвестное → unrecognized.
- Коннектор: локальный `labmap` оставить как офлайн-подсказку для UI, но **источником правды** считать сервер (коннектор шлёт сырые коды; `unitConverted:false` по умолчанию в 0.4.0). Убедись, что двойной конверсии нет (тест).
- Веб `/lis/code-map` («Kod xəritəsi / Qlossari»):
  - таблица (прибор, код/имя, аналит, единицы/коэффициент, точность, источник, состояние), фильтры (нераспознанные / предложения / подтверждённые / по прибору);
  - **выбор аналита автодополнением** из `AnalyteDictionary` (`searchAnalyteDictionary` в `diagnostic-catalog-admin.service.ts:217`), не свободный текст;
  - действия «Təsdiq et» (предложение → клиника), «Dəyiş» (override), «Rədd et», импорт CSV (предпросмотр + применить), история (аудит);
  - перераскладка после сохранения (`rematchUnrecognizedAfterCodeMaps` + задача раскладки).

  Платформенные алиасы правит только `lis.glossary.platform`. Клиника может «предложить» (`TENANT_PROMOTED`, `PROPOSED`).

## 7. Этап 4: этикетка и штрихкод (спецификация §7)
- Миграция: `LabSpecimen.labelCode String?`.
- `createSpecimensForOrder`: `barcode` = прежний внутренний ключ (`issueBarcode`, не печатается), `labelCode` = номер пациента из refCode (через `patient-ref-code.ts`: без префикса, 6 цифр с ведущими нулями, если формат такой). Если номера нет (гость), `labelCode=null` и печать с предупреждением.
- Приём: `normalizeBarcodeCandidate` и `storeRawResults` принимают номер пациента (по правилу ID) → `patientRefId`; старый 10-значный Luhn → specimen → order (совместимость).
- `collect`: `print` по умолчанию `false`; `printRoute` возвращается как подсказка. В `LabOrderWorkflowModal.tsx` удалить оба `window.open` (:413, :457); у каждой пробирки «Çap et», сверху «Hamısını çap et». Если коннектор онлайн с принтером → очередь; иначе кнопка «Brauzerdə çap et» открывает PDF только по клику.
- Рендер: один модуль из шаблона админки (`LisLabelTemplate`):
  - TSPL для коннектора (`BARCODE … "128" … "{{labelCode}}"`);
  - PDF/SVG для браузера с **настоящим Code128** (реализовать кодировщик Code128-B/C без новых тяжёлых зависимостей или использовать уже имеющуюся в `package.json`; проверь);
  - поля: номер крупно, ФИО, дата Asia/Baku;
  - все значения XML-экранировать;
  - `Content-Type` соответствует формату, для SVG `Content-Security-Policy: default-src 'none'` и `Content-Disposition: attachment` или PDF.

  Плейсхолдер `{{labelCode}}` добавить; `{{barcode}}` оставить для совместимости (= labelCode, если есть).
- Тесты: XSS (ФИО `<script>` → экранировано), Code128 checksum, labelCode из refCode разных форматов, приём 6-значного ID и старого Luhn, `collect` без авто-печати.

## 8. Этап 5: веб-LIS (спецификация §10; детали в `docs/era-lis-web-audit.md`)
- `clinic-nav.ts`: новая группа `lis` («Laboratoriya / LIS», иконка FlaskConical):
  - Sifarişlər (`/lab-orders?lane=lab`), Diaqnostika (`?lane=diagnostic`);
  - Konnektorlar və sorğular (`/lis/connectors`), Cihazlar (`/lis/devices`), Kod xəritəsi / Qlossari (`/lis/code-map`), Uyğunsuz (`/lis/unmatched`), Tətbiq olunmamış (`/lis/unreleased`), Etiketlər (`/lis/labels`).

  Убрать LIS-пункты из `setup:templates` и подпунктов «Laboratoriya» в `clinical`. Старые URL (`/admin/lis-connectors`, `/admin/lis-connectors/templates`, `/admin/lis-profiles`, `/admin/lis-label-templates`, `/lab-orders/unreleased`, `/lab-orders/unmatched`) → редирект. Обнови `clinic-permissions.ts` (маршрут → право, :827 и др.). Бейдж «ожидают одобрения N» и «uyğunsuz N» на пункте меню.
- **Konnektorlar:**
  - вкладки Gözləyir [N] / Aktiv / Rədd edilib / Ləğv edilib;
  - карточка ПК (hostname, кто запросил, версия, last seen, принтер);
  - кнопки по иерархии: primary «Təsdiq et», danger «Rədd et»/«Ləğv et» с причиной, secondary «Cihazlar»;
  - «Əl ilə bağlama kodu (ehtiyat)» свёрнуто;
  - право `lis.connector.approve` (новое) для заведующего.
- **Cihazlar:** устройства по коннекторам + «Kataloqdan cihaz əlavə et» (vendor/model) с **выбором коннектора из списка** вместо «Konnektor id»; блок-объяснение «Что такое профиль прибора»; предложения профилей внизу.
- **Uyğunsuz / Tətbiq olunmamış:** новый дизайн на общих компонентах:
  - фильтры (дата, прибор, ПК, причина, состояние), счётчики, подсветка >24 ч;
  - действия: назначить пациента/заказ (поиск пациента), решить конфликт (два значения рядом), закрыть с причиной, в архив/восстановить;
  - история событий;
  - данные из `LabRawResult` + `LisUnmatchedItem` (зеркало коннектора).
- **Etiketlər:** визуальная форма (размер мм, gap, поля и порядок: номер, Code128, ФИО, дата; размер шрифта), живой предпросмотр SVG, default-переключатель, редактирование/удаление (soft); вкладка «Genişləndirilmiş (TSPL)» с сырым текстом и списком плейсхолдеров.
- **i18n:** добавить `admin.noteTemplatesTitle`, `admin.noteTemplatesHint`, `admin.noteTemplatesEditSections`, `admin.version`, `common.saving`, `common.yes`, `common.no` в `messages/{az,en,ru}.json`; новые ключи `lis.*`. Guard-тест (jest): для файлов `app/**/page.tsx` и `src/components/**` все статические `t("…")` с известным namespace существуют во всех трёх локалях.
- **Модал заказа (`LabOrderWorkflowModal.tsx`):**
  - шаги компактной полосой;
  - одна главная кнопка текущего шага (внизу справа);
  - пробирки списком (номер, тип, «Çap et»);
  - блок «Nəticələr» с `distState` (из прибора/вручную, конфликт, ждёт оплату);
  - без авто-открытия, без «ID посередине»;
  - понятные тосты.

## 9. Этап 6: коннектор 0.4.0 (спецификация §9)
1. **Контракт буфера:** `internal/core/eraapi` → `POST /api/lis/v1/raw-results` (машинный, при `ACTIVE`) или `POST /api/lis/raw-results` (сессия). Отправка **всех** строк пакета с `vendor/model/firmware/protocol`, `patientIdRaw`, `sampleKey`, `observedAt`, `valueRaw`, `unitRaw`, флагами, `unitConverted:false`. Прямые вызовы `/api/lab-orders/:id/results` из коннектора убрать (оставить только как fallback для старого сервера по `capabilities` из `GET /api/lis/v1/config`, если сервер не знает `raw-results`). Outbox/ретраи/idempotency сохранить.
2. **Вход:**
   - при старте сессия **не** восстанавливается (удалить/игнорировать сохранённую пользовательскую сессию; машинный токен DPAPI остаётся);
   - TTL 4 ч (`connector_era.go:123`, `connector_runtime.go:116`);
   - поля: логин, пароль, ID организации (последним; запоминается локально, можно изменить);
   - кнопка «Daxil ol» primary синяя справа;
   - при истечении: модалка входа поверх текущего экрана, состояние форм/черновиков сохраняется (локально, шифрованно DPAPI, без ФИО в логах) и продолжается после входа.

   **Приём с приборов и отправка в буфер по машинному токену продолжаются без входа** (если ПК `ACTIVE`); без токена копится в outbox.
3. **Старт:** проверить автозапуск Windows (Run-ключ/Task, как реализовано) и автообновление (`connector_runtime.go:50`, `runUpdateCheck`): статус в «Diaqnostika», тумблеры в настройках, ошибки видны.
4. **URL сервера:** убрать хардкод `connector_era.go:49`. Порядок: `settings.ERA.APIURL` (явный override в сервис-режиме) → control plane (адрес control plane из настроек установщика/сервис-режима; запрос URL клиники по организации, см. `docs/CONTROL_PLANE_ARCHITECTURE.md`, `GET /v1/satellites/launch-url` или подходящий эндпоинт; если для устройства эндпоинта нет, добавить `TODO(verify)` и описать контракт в отчёте) → ошибка «Server ünvanı təyin edilməyib» с кнопкой в настройки. Кэшировать последний URL. В отчёте пометить: приложение медсестры (`apps/clinic-nurse-app`) потом перевести на тот же механизм (не трогать сейчас).
5. **UDP Finecare:** `capture/config.go:54` — `finecare-udp-8001` и `finecare-udp-20035` по умолчанию `Enabled:false`; настройка «Finecare UDP qəbulu» (opt-in, предупреждение); миграция настроек существующих установок: если UDP-слушатель не принимал данных, выключить; если принимал, оставить и показать уведомление. Тест `config_test.go` обновить.
6. **Окно пациента** (новый экран вместо разрозненных «Analizlər/Uyğunsuz»; старые вкладки можно оставить как фильтры):
   - список пациентов (свёрнуто: ID, ФИО, число значений, бейджи «uyğunsuz/konflikt/gözləyir»);
   - при раскрытии блоки **Qan (ОАК) / Biokimya / İnfeksiyalar / Sidik** со всех приборов (данные `GET /api/lis/patients/:ref/board` + локальные неотправленные);
   - у значения: источник (cihaz/əl ilə), кто ввёл, время, статус раскладки, округлённое (сырое в подсказке);
   - ручной ввод мочи/инфекций прямо в блоке (поля по панели из каталога ERA, не хардкод) → `raw-results` `MANUAL`;
   - конфликт: два значения рядом, решение (если есть право) или пометка;
   - Uyğunsuz/неверный ID здесь же (ID daxil et / Yenidən bağla / Bağla).
7. **Таблицы** с фиксированными колонками (`table-layout: fixed`, ширины в токенах), без прыжков сетки; главная кнопка экрана внизу справа.
8. **Левое меню:** выравнивание влево, `font-weight: 600`, иконки, активный пункт с акцентной полосой слева; «Servis rejimi» и «Çıxış» внизу тоже влево.
9. **Шапка:**
   - название приложения;
   - карточка пользователя: ФИО + роль по-человечески (маппинг ролей через i18n: `LAB_TECH` → «Laborant/Лаборант/Lab technician» и т. д.);
   - справа: переключатель языка, **один** бейдж статуса (Qəbul aktiv / Pauza / Gözləyir təsdiq / Oflayn), иконка обновления;
   - удалить дубли «Qəbul aktiv/Yalnız qəbul» и кнопку «Yalnız qəbul» под таблицей.
10. **Фильтры «Analizlər»:** одна строка, подписи над полями, действия в конце; пустое состояние с причиной (не вошли / ПК ждёт одобрения / нет данных за период / сервер недоступен).
11. **Сервис-режим:**
    - вкладки Növbə, Audit, Diaqnostika, Kod xəritəsi, Jurnal;
    - таблицы на всю ширину, пустые состояния;
    - диагностика человеческим языком (что значит, что делать), сырой лог свёрнут;
    - без смеси языков.
12. **Настройки:**
    - карточки с собственной «Saxla»; одна сетка;
    - Dinləyicilər + Göndərmə rejimi в одной таблице;
    - подсказка в пустой «ERA cihazı»;
    - ошибка регистрации с кнопкой «Yenidən cəhd et» (без вечного «göndərilir…»: таймаут + текст по `code`);
    - исправить тест правила ID («Kanon: —»: показывать каноническое значение или причину отказа);
    - «Saxla» справа, «Ləğv et» слева.
13. **Дизайн-система:** привести `ui/tokens.css` к токенам веб-ERA (цвета `#…` из `@era/satellite-kit/ui`, радиусы, шрифты; найди источник токенов в `packages/`), все кнопки через `ui/Button` (hover/active/focus-visible/disabled/busy), тосты через `ui/Toast`; охранный тест «нет голых `<button`/`type=checkbox`» (v0.3.2) сохранить.
14. **Uyğunsuz из v0.3.2** (если не сделано в 0.3.2, доделать; сохранить):
    - служебные кадры только в «Jurnal»;
    - ID daxil et / Yenidən bağla с нормализацией по `idRule` и аудитом old→new; отправка через буфер;
    - закрытие с причиной QC/kalibrasiya, Təkrar, Səhv nümunə, Digər (+ обязательный комментарий);
    - подсветка > `highlightHours` (24) и счётчик при входе/старте смены;
    - авто-архив через `autoArchiveDays` (7, из политики ERA) с меткой «avtomatik bağlandı»;
    - архив `retentionDays` (90) с поиском и «Bərpa et»;
    - синхронизация в `LisUnmatchedItem`, счётчики по ПК/прибору в ERA;
    - офлайн-работа;
    - экспорт диагностики без ФИО и токенов.
15. i18n az/ru/en парность (тест есть с v0.3.1, расширить).

## 10. Миграции (итог; имена с датой `20261204…`, create-only)
1. `…_lab_raw_result_buffer`: `lab_raw_result`, `lab_distribution_job`, `lab_device_result.raw_result_id`, `LabResult.raw_result_id`, `LabResult.value_raw`.
2. `…_lab_value_decimals`: `decimals` в `analyte_dictionary`, `DiagnosticAnalyte`, `lis_code_map`.
3. `…_platform_analyte_glossary`: `analyte_dictionary.loinc_code/ucum_unit/status`, `instrument_analyte_alias`, `lis_code_map.state/alias_id`, (при необходимости) `lis_device.vendor/model/protocol`.
4. `…_lab_specimen_label_code`: `lab_specimen.label_code`.
5. `…_tenant_lis_v04`: `Tenant.lis_finecare_udp_enabled BOOLEAN NOT NULL DEFAULT false` (и что ещё понадобится, только с DEFAULT).

Имена таблиц/колонок сверить с `@@map` соседних моделей (часть таблиц в PascalCase: `"LabOrderItem"`, `"Tenant"`, `"DiagnosticAnalyte"`). SQL каждой миграции привести в отчёте.

## 11. Тесты (лёгкие)
**ERA (jest `--maxWorkers=2`, новые/изменённые spec):**
- маппер ошибок;
- мигратор (ветки);
- `storeRawResults` (dedupe, пациент из 6-значного ID/Luhn/без ID);
- раскладчик (матрица §5.4: 0/1/>1 кандидатов, AMBIGUOUS, частичная раскладка, WAITING_PAYMENT → после оплаты, CONFLICT без перезаписи, STORED → докупка, автопубликация vs стоп на RESULT_READY, `complete` не вызывается, мульти-тенант);
- cron reconcile;
- ручной ввод через буфер (веб-модал синхронно);
- `roundLabValue` (векторы §5);
- резолвер глоссария;
- seed-идемпотентность;
- этикетка (XSS, Code128, labelCode);
- охранные тесты импортов (`labRawResult`, `labDeviceResult`) и i18n-ключей;
- контракты zod.

**Коннектор (`go test -p 2`):**
- отправка в `raw-results` (все строки, `unitConverted:false`), fallback по capabilities;
- сессия не восстанавливается при старте, TTL 4 ч, черновики переживают истечение;
- UDP по умолчанию выключен + миграция настроек;
- URL резолвер (override → control plane → ошибка, кэш);
- `roundLabValue` (те же векторы);
- unmatched (сценарии v0.3.2);
- фронт-охранники (кнопки, i18n);
- старые фикстуры `testdata/lab-2026-12-03` проходят.

## 12. Gates (последовательно, максимум 2 воркера)
ERA (`era-clinic`):
1. `npx prisma validate`
2. `npx prisma generate`
3. `npx tsc --noEmit`
4. `npx jest --ci --maxWorkers=2 <новые и изменённые spec>`, затем `npx jest --ci --maxWorkers=2 __tests__/lis __tests__/lab` (если есть такие папки)
5. `npx next lint --file <изменённые файлы>`

Контракты (`packages/era-contracts`): `npx tsc --noEmit`; `npx jest --ci --maxWorkers=2`.

Деплой-скрипты: `node --check docker/scripts/docker-migrate-deploy.mjs`; `sh -n docker/scripts/satellite-entrypoint.sh` (если есть sh; иначе пропустить и отметить).

Коннектор (`apps\era-lab-connector`):
1. `gofmt -l .` (пусто)
2. `go vet ./internal/...`
3. `$env:GOMAXPROCS=2; go test -p 2 ./internal/... -count=1`
4. фронт: `npm run build` в `frontend` (без dev-сервера)
5. `.\build.ps1` (не запускать exe), `cmd/verify-exe`

Не запускать `npm run dev`, миграции, БД, e2e, exe.

## 13. UAT
Создай `apps/era-lab-connector/UAT-APP-V0.4.md` (по-русски, коротко) по критериям спецификации §12 (пункты 1–13), с отдельными разделами «Прод/миграции», «ERA веб», «Коннектор».

## 14. Чего не делать
- Не коммитить, не трогать `.env`, не редактировать применённые миграции, не выполнять SQL на БД.
- Не писать в `LabResult` мимо раскладчика, не перезаписывать молча, не удалять буфер/хранилище (только архив/закрытие).
- Не вызывать `complete` автоматически; не показывать невыданное пациенту; не предлагать допродажу.
- Не хардкодить Nafta/панели/префикс refCode/URL сервера; не переносить непроверенные LOINC в `loincCode`.
- Не включать UDP Finecare по умолчанию.

## 15. Отчёт (вернуть по-русски)
1. Таблица §1.2 (что из v0.3.1/v0.3.2 было, что доделано).
2. По этапам 0–6: сделано / не сделано / `TODO(verify)`; список изменённых и новых файлов.
3. SQL всех новых миграций; путь к runbook.
4. Найденные расхождения со спецификацией и как решены (особенно: какой Dockerfile собирает clinic; API control plane; есть ли расписание кронов в репо; кто конвертировал единицы до 0.4.0).
5. Вывод gates (полностью), версия коннектора 0.4.0, путь к `UAT-APP-V0.4.md`.
6. Открытые вопросы владельцу (спецификация §13 + новые).
