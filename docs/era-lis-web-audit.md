# Аудит веб-LIS ERA Clinic (read-only) — 2026-12-03, Asia/Baku

> **Важно (v0.4):** предложенная ниже в §g схема штрихкода «ref6 + буква пробирки» **заменена** решением D10 из `docs/era-lis-v0.4-spec.md`: этикетка = 6-значный ID пациента + ФИО + дата, без буквы и без счётчика. Остальные находки актуальны.

Репозиторий: `D:\My Projects\era-ecosystem\era-clinic`, ветка `dev`, HEAD `da395129a5` (2026-12-03 15:03 +04:00). Ничего не менялось, тесты/сервисы не запускались. Скриншоты (8 шт.) на box не доступны — выводы из кода и описания владельца; где нужна проверка на проде — помечено **[проверить на проде]**.

## 0. Главный вывод (общая причина «всё сломано»)

Миграция `prisma/migrations/20261203120000_lis_connector_register` (коммит `6af149ebd2`, 13:42 +04) добавляет в `lis_connector` колонки `install_id, hostname, requested_by_user_id, approved_by_user_id, approved_at, rejected_by_user_id, rejected_at, status_reason` + enum-значение `REJECTED`. Prisma-клиент и код уже ждут эти колонки (`prisma/schema.prisma:3226-3268`). Если на проде БД их не получила, **любой** запрос к `lisConnector`, который читает все колонки, падает с `P2022 column does not exist`:

| Что делал пользователь | Код | Почему падает |
|---|---|---|
| Авто-регистрация ПК (`POST /api/lis/connectors/register`) | `lis-connector-register.service.ts:70` `lisConnector.create(...)` | в `data` есть `installId/hostname/...` → P2022. `toHttpException` (`lis_connectors-session.controller.ts:23-29`) заворачивает **любую** не-доменную ошибку в **HTTP 400 с полным текстом Prisma** → в UI «Invalid prisma.lisConnector.create() invocation … organizationId …, name: DESKTOP-…». |
| «Kod yarat» в `/admin/lis-connectors` (`POST /api/admin/lis-connectors`) | `lis-pairing.service.ts:30` `createLisConnectorPending` → `lisConnector.create({organizationId,name,status,pairingCodeHash,pairingExpiresAt,createdByUserId})` | в `data` новых полей нет, **но Prisma `create` делает `RETURNING` всех колонок модели** (включая `install_id`…) → тот же P2022. Контроллер `admin_lis-connectors.controller.ts:108-122` не оборачивает → Nest отдаёт **500 «Internal server error»**. |
| Таблица коннекторов пуста | `GET /api/admin/lis-connectors` → `listLisConnectors` (`lis-connector-admin.service.ts:5-31`) | `select` содержит `statusReason, hostname, installId, requestedByUserId, approvedAt, rejectedAt` → P2022 → ответ без `connectors`, страница рисует пустую таблицу. Т.е. «пусто» = ошибка списка, а не отсутствие записей. |
| Коннектор: `GET /api/lis/connectors/me` → 404 «Install not registered» | `getLisConnectorMe` `lis-connector-register.service.ts:113-118` | строки нет, потому что `register` упал; 404 — следствие. |

Вывод: это **не** `organizationId` и **не** тенант-контекст: `organizationId` берётся из сессии (`session.organizationId`) и одинаково работает в GET/POST других экранов; ошибка на уровне схемы БД. Оба пути (новый авто-регистр и старый код привязки) используют `prisma.lisConnector.create` → одна причина.

**Косвенное подтверждение:** схема в репозитории и SQL миграции согласованы (имена колонок совпадают), `docker-compose.prod.yml` использует GHCR-образ clinic, образ с `psql`-мигратором собирается `docker/Dockerfile.satellite` (по `build-images.yml`; **[проверить]**, что clinic идёт именно через него).

### Почему миграция могла не примениться (кандидаты, по убыванию вероятности) **[проверить на проде]**
1. **Образ обновлён, миграция упала молча.** `docker/scripts/satellite-entrypoint.sh:10-12`: при ошибке `docker-migrate-deploy.mjs` пишется только `WARN`, контейнер **продолжает стартовать** со свежим клиентом на старой схеме. Нужен `docker logs <clinic>` → искать `[migrate] failed` / `[migrate] applying 20261203120000…`.
2. **Историей миграций нет, таблицы есть.** `docker-migrate-deploy.mjs:176-180`: если `_prisma_migrations` пуста, а таблицы есть → скрипт **только «штампует» все миграции как применённые, не выполняя SQL**. БД, поднятая когда-то через `prisma db push`, получит «зелёный» штамп без колонок.
3. **Старый `era-clinic/Dockerfile`** (не satellite): `docker-entrypoint.sh:10` ссылается на `./scripts/docker-migrate-deploy.mjs`, которого в образе нет (`COPY scripts` отсутствует), fallback — `npx prisma db push 2>/dev/null || true` без Prisma CLI в runner-образе → ничего не применяется, ошибка скрыта.
4. Образ ещё не пересобран/задеплоен после 13:42, но тогда `register`-эндпоинта не было бы (404, а не Prisma-ошибка) — **менее вероятно**, раз пользователь видит именно Prisma-ошибку.
5. Побочно: advisory lock в мигаторе (`psql SELECT pg_advisory_lock`) снимается сразу — каждый `psql` это отдельная сессия; при одновременном старте нескольких реплик миграции могут гоняться.

### Минимальный фикс (без изменения кода приложения)
1. На проде проверить: `SELECT column_name FROM information_schema.columns WHERE table_name='lis_connector' AND column_name IN ('install_id','hostname','status_reason');` и `SELECT migration_name, finished_at FROM _prisma_migrations WHERE migration_name >= '20261203';`.
2. Если колонок нет — применить по порядку SQL из `20261203120000_lis_connector_register`, `20261203140000_lab_device_results_storage` и `20261203150000_lis_unmatched_sync` (все три в HEAD с 13:42 +04; иначе упадут и хранилище результатов, и экраны «Uyğunsuz»/«Tətbiq olunmamış»); если штамп уже стоит — штамп оставить. Затем перезапустить clinic.
3. Проверка: `/admin/lis-connectors` показывает таблицу, «Kod yarat» возвращает код, коннектор регистрируется → строка PENDING → кнопки «Təsdiq et / Rədd et».
4. Профилактика (в v0.4, код): (a) мигратор падает → контейнер не стартует или `/api/health` отдаёт not-ready; (b) `toHttpException` не отдаёт сырой текст Prisma клиенту (логировать, возвращать `code: "internal"`); (c) в Dockerfile clinic убрать «тихий» fallback `|| true`; (d) smoke-проверка «все колонки схемы существуют» в deploy-workflow; (e) штамповать без выполнения только при явном флаге.

## a) `/admin/note-templates` — «сырые» i18n-ключи
- Файл: `app/admin/note-templates/page.tsx` (`useTranslations("admin")`, `useTranslations("common")`), nav: `src/domain/nav/clinic-nav.ts:523-529` (`noteTemplates`, группа `setup:templates`).
- Что есть: список клинических шаблонов протоколов, JSON-редактор секций (PATCH `/api/admin/note-templates/:id`).
- Сломано: в `messages/{az,en,ru}.json` **нет** ключей `admin.noteTemplatesTitle`, `admin.noteTemplatesHint`, `admin.noteTemplatesEditSections`, `admin.version`, `common.saving` — во всех трёх локалях (проверено скриптом по всем `t("…")` страницы: 5 из 9). next-intl показывает путь ключа. Редактирование — сырой JSON, при ошибке парса `saveSections` молча выходит (нет toast). Не относится к LIS, но живёт рядом с LIS-пунктами в «Şablonlar».
- Рекомендация: добавить 5 ключей в az/en/ru (az: «Klinik protokol şablonları», подсказка, «Bölmələri redaktə et», «Versiya», «Saxlanılır…»); ошибка парса → toast; guard-тест «все ключи страниц существуют во всех локалях» (аналогичный пропуск: `app/lab-orders/page.tsx` использует `common.yes/no`, которых нет — 2 ключа).

## b) `/admin/lis-connectors` — где одобрение, почему не видно
- Файл: `app/admin/lis-connectors/page.tsx` (1028 строк; ns `lisConnectors`), API `admin_lis-connectors.controller.ts` (`approve`, `reject`, `revoke`, `pairing-code`, `devices`, `import-devices`, `update-prefs`).
- Что есть **в коде HEAD**: заголовок, форма «имя → Kod yarat»; таблица (имя, hostname, fingerprint, не сопоставлено, статус, кто запросил, версия, last seen, принтер); для `PENDING` кнопки **Approve / Reject** (`page.tsx:578-598`, модалки approve/reject с причиной), для `ACTIVE|PENDING` — Reissue, Revoke (`610-626`); раскрывающаяся строка «Devices» (редактор устройств + блок Kod xəritəsi, `883-945`); внизу «Нераспознанные коды» с кнопкой «Kod təyin et» (`958-1023`).
- Сломано: (1) см. §0 — список пуст из-за P2022, поэтому одобрять нечего; (2) пункт спрятан: `clinic-nav.ts:537-543` группа **«Şablonlar» (setup:templates)** рядом с шаблонами протоколов; видим только роли с `SCREEN_ADMIN_LIS_CONNECTORS` (admin, `clinic-permissions.ts:186,636`) — лаборант/зав. лаб. не видит; (3) все кнопки строки — один `PRIMARY_BUTTON_CLASS` (Approve, Reject, Devices, Reissue, Revoke выглядят одинаково; Reject/Revoke не «опасные»); (4) подпись столбцов/кнопок не отражает состояния «Ожидает одобрения / Активен / Отклонён / Отозван» (цветных бейджей нет по коду — только текст статуса **[проверить визуально]**); (5) нет баннера «N ПК ждут одобрения» ни в меню, ни на главной; (6) 500 «Internal server error» в toast вместо понятного сообщения.
- Рекомендация: верхнеуровневое меню «Laboratoriya / LIS» → «Konnektorlar və sorğular» (вкладки: Gözləyir [N] / Aktiv / Rədd edilib / Ləğv edilib); бейдж-счётчик ожидающих в меню; цветные кнопки (primary «Təsdiq et», danger «Rədd et»/«Ləğv et», secondary «Cihazlar»); «Kod yarat» — вторичное действие «Əl ilə bağlama (ehtiyat)»; видимость для роли `lab_head` (отдельная permission `lis.connector.approve`, без права менять прошивку). i18n: `lis.connectors.tab.pending|active|rejected|revoked`, `lis.connectors.approve|reject|revoke`, `lis.connectors.pendingBadge`, `lis.errors.internal`.

## c) `/admin/lis-connectors/templates`
- Файл: `app/admin/lis-connectors/templates/page.tsx` (ns `lisProfileTemplates`; API `/api/admin/lis-profile-templates`, `/sync`, `/create-device`, `/api/admin/lis-profile-suggestions`). Nav: `clinic-nav.ts:544-550`, label «LIS profil şablonları».
- Что есть: каталог профилей анализаторов (vendor/model/driver/status/category), «Kataloqu sinxronla», «Şablondan cihaz yarat» — требует вручную ввести **ID коннектора** (`connectorId`), список «предложений профилей», кнопка «unverified kimi qəbul et».
- Сломано/непонятно: «Конnektor id» вводится руками (в UI нет выбора из таблицы коннекторов); техно-жаргон (driver, unverified) для лаб-админа; страница вложена в URL конфигурации коннекторов, но в меню — отдельный пункт; нет связи с «Kod xəritəsi» (а это тот же кластер: профиль → коды).
- Рекомендация: объединить в «Cihazlar» (Laboratoriya/LIS): выбрать коннектор из списка → «Добавить прибор из каталога» (vendor/model); профили/предложения — подвкладка «Каталог приборов (для админа платформы)»; ключи `lis.devices.addFromCatalog`, `lis.devices.pickConnector`.

## d) `/admin/lis-label-templates`
- Файл: `app/admin/lis-label-templates/page.tsx` (ns `lisLabelTemplates`; API GET/POST `/api/admin/lis-label-templates`), `lis-connector-admin.service.ts:66-103`, дефолт — `ensureDefaultLabelTemplate` (TSPL 50×25, `lis-label.service.ts`), `lis-label-template.ts`.
- Что есть: форма «ad/dil/mətn шаблона» + таблица (имя, язык, размер, default). Только создание и список (в странице только GET/POST — нет редактирования, удаления, назначения default, предпросмотра).
- Сломано: (1) предпросмотра нет, плейсхолдеры (`{{barcode}} {{patientShort}} {{birthYear}} {{containerLabel}} {{collectedAt}} {{copies}}`) в UI не перечислены (**[проверить]**; в переводах нет ключа подсказки); (2) **браузерный «label.pdf» шаблон не использует**: `lab-specimens__id_label_pdf.controller.ts:43` вызывает захардкоженный `buildPdfLabelSvg(ctx, 50, 25)`; шаблон применяется только к TSPL-заданиям коннектора; (3) размер/gap — только в БД-дефолте, форма их не даёт (`widthMm/heightMm/gapMm` нет в форме по списку полей) **[проверить]**.
- Рекомендация: «Etiketlər» в LIS-меню: редактор с предпросмотром SVG, список плейсхолдеров, default-переключатель, размеры; один рендер для TSPL и браузера.

## e) Фрагментация меню и «неприменённые»/«несопоставленные»
Где что сейчас (`src/domain/nav/clinic-nav.ts`):
| Экран | Группа меню | Строка |
|---|---|---|
| `/lab-orders?lane=lab` (заказы лаб.) | Klinik → «Laboratoriya» (подпункты) | 215-226 |
| `/lab-orders/unreleased` «Tətbiq olunmamış nəticələr» | там же, подпункт заказов (perm `LAB_UNRELEASED_VIEW`) | 234-240 |
| `/lab-orders/unmatched` «LIS uyğunsuz icmalı» | там же (perm `LIS_UNMATCHED_OVERVIEW`) | 241-247 |
| `/lis/panel-templates` | Laboratoriya / LIS | 530-536 |
| `/admin/lis-connectors` | Setup → Şablonlar | 537-543 |
| `/admin/lis-connectors/templates` | Setup → Şablonlar | 544-550 |
| `/admin/lis-label-templates` | Setup → Şablonlar | 551-557 |
| `/admin/note-templates` (не LIS) | Setup → Şablonlar | 523-529 |

Проблема: LIS-администрирование (4 пункта) смешано с клиническими шаблонами; «неприменённые» и «несопоставленные» — это рабочее место лаборанта, но живут как «подпункты заказов», а страницы лежат под `/lab-orders/…`, хотя это экраны данных приборов/LIS. «LIS profillər» (`lis-profiles`, файловые профили 2026-06) и «LIS profil şablonları» — два похожих названия для разных сущностей.
Предлагаемая структура (одно меню **«Laboratoriya / LIS»**):
- Sorğular/Заказы (`/lab-orders?lane=lab`) · Diaqnostika
- **Konnektorlar və sorğular** (бывш. `/admin/lis-connectors`) — одобрение ПК
- **Cihazlar** (устройства + каталог профилей = бывш. templates + `lis-profiles`)
- **Kod xəritəsi / Qlossari** (см. f)
- **Uyğunsuz** (бывш. `lab-orders/unmatched`) и **Tətbiq olunmamış** (`lab-orders/unreleased`), с счётчиками
- **Etiketlər** (бывш. label-templates)
URL: `/lis/connectors`, `/lis/devices`, `/lis/code-map`, `/lis/unmatched`, `/lis/unreleased`, `/lis/labels` + редиректы со старых. Permissions раздать по ролям (заведующий лаб. — все, кроме platform-каталога). i18n namespace: `lis.nav.*` (`connectors, devices, codeMap, unmatched, unreleased, labels, orders`).

## f) Где веб-UI codeMap
Единственное место — `/admin/lis-connectors` (`page.tsx`): (1) раскрыть строку коннектора → «Devices» → редактор устройства → блок «Kod xəritəsi» (строки deviceCode / analyteCode / serviceCode / unit, `883-945`; сохраняется целиком вместе с устройством, `PATCH api/admin/lis-connectors/devices/:deviceId`); (2) в конце страницы «Нераспознанные коды» (ограничение `limit=25`) с полями analyte/service и кнопкой «Kod təyin et» → `POST /api/lis/code-maps` (`lis_connectors-session.controller.ts:103-128`, `upsertLisCodeMap` → `lisCodeMap.upsert` + bump `profileVersion` + `rematchUnrecognizedAfterCodeMaps`).
Проблемы: (1) доступ — админский экран, глубоко вложен (коннектор → устройство); (2) нет поиска по каталогу аналитов (ручной ввод `analyteCode` текстом; `searchAnalyteDictionary` существует в `diagnostic-catalog-admin.service.ts:217`, но не подключён); (3) нет подсказок глоссария и unitFactor (`HGB ×10`) на UI **[проверить]**; (4) нет массового импорта CSV (seed — `docs/era-lis-analyte-map.csv`); (5) нет «не-tenant» слоя (см. глоссарий §9); (6) при падении §0 весь экран пуст.
Рекомендация: отдельный экран «Kod xəritəsi / Qlossari» (таблица device×code×analyte, фильтры «не распознано/подтверждено/по прибору», автоподсказка из глоссария, кнопка «Подтвердить предложение», импорт CSV, journaling). Ключи `lis.codeMap.*`.

## g) Заказ лаб.: модал, авто-открытие label.pdf, штрихкод 0000000273
### Шаги модала (`src/components/LabOrderWorkflowModal.tsx`)
`STEP_KEYS = collect, results, publish, complete` (стр. 91, `labOrdersDetail.steps.*`, az): 1 «Nümunə götür» (мед.сестра/лаборант) → 2 «Nəticələri daxil et» (лаборант) → 3 «Dərc et» (врач) → 4 «Tamamla və hesabla» (кассир). Кнопка «Götürüldü kimi qeyd et (K-08)» (`markCollected`, 630-639) → `POST /api/lab-orders/:id/collect`.

### Почему открывается «непонятная форма печати» (экраны 7/8)
- `lab-orders__id_collect.controller.ts:45`: `print = body.print !== false` → по умолчанию печать включена.
- `lab-specimen.service.ts:225-241`: `printRoute` по умолчанию `"BROWSER"`; становится `"CONNECTOR"`, только если есть коннектор `ACTIVE` + `lastSeenAt` в окне + непустой `printerName` (`lis-print-job.service.ts` `pickOnlineConnector`). Коннектора нет (регистрация сломана) → всегда BROWSER.
- Модал (`LabOrderWorkflowModal.tsx:453-462`): при `BROWSER` вызывает `window.open('/api/lab-specimens/<id>/label.pdf','_blank')` — **сам, без клика**, и только для **первого** образца (остальные пробирки не открываются).
- Что открывается: эндпоинт `lab-specimens__id_label_pdf.controller.ts` отдаёт **SVG** (`Content-Type: image/svg+xml`, `inline`), хотя URL заканчивается `.pdf`. Содержимое `buildPdfLabelSvg` (`lis-label-template.ts:33-44`): 4 строки текста (тип пробирки, цифры штрихкода моноширинным 14px, «Имя Фамилия год», дата). **Настоящего штрихкода (Code128) нет — только цифры текстом** (это и есть «ID посередине»), шаблон админки не используется. 
- Безопасность (**важно**): `patientShort`/`containerLabel` вставляются в SVG **без экранирования XML**; SVG отдаётся inline как отдельный документ → имя пациента с `<`/`<script>` = stored XSS/сломанный SVG. Рекомендация: экранировать (`&<>"'`) или рендерить на сервере в PDF, отдавать как `attachment`/через `<iframe sandbox>`.
- Ещё: `printRoute === "CONNECTOR"` — через 15 с показывает баннер «browserPrintFallback» (`465-467`), даже если печать прошла.

### Штрихкод `0000000273` — откуда
`issueBarcode` (`lab-specimen.service.ts:16-31`): счётчик `lab_barcode_sequence.next` на организацию → `padStart(9,"0")` → `luhnCheckDigit(nine)` (`luhn.ts`) → **10 цифр = 9-значный счётчик + 1 контрольная цифра Luhn**. `0000000273` = счётчик **27** (`000000027`) + контрольная **3** (Luhn(27)=3 — проверено вручную). То есть это **27-й образец организации**, а не «273», и совершенно не связан с ID пациента. Каждая пробирка (группа по `containerType`, `createSpecimensForOrder`) и каждый `recollect` берёт следующий номер. Это «наша система кодов», не совпадающая с правилом коннектора «ID пациента 6 цифр без P»: коннектор/прибор присылает PID (напр. `002676` = `P-002676`, формат refCode `P-000001`, `prisma/schema.prisma:136,490`; `allocate-patient-ref-code.ts`), а `lis-ingest.service.ts:66` `normalizeBarcodeCandidate` принимает только 10 цифр с Luhn или 9-значный счётчик → PID из 6 цифр идёт по пути `ingestByLabOrderMatch/patientRefCode` либо в `UNMATCHED/INVALID_BARCODE`.

### Предлагаемая схема штрихкода (требует решения владельца)
Цель: на пробирке — то, что вводит/сканирует лаборант на приборе = PID пациента, а пробирки одного пациента различимы.
- **Значение для прибора/Code128:** `{ref6}{tube}`, где `ref6` = 6 цифр refCode без `P-` (002676), `tube` = 1 буква по типу пробирки из каталога услуг (контейнер → буква: `A` ЭДТА/гематология, `B` сыворотка/биохимия, `C` иммунохимия, `D` коагуляция…; настраиваемая таблица `container → suffix`, без хардкода клиники). Пример: `002676A`.
- **Человекочитаемая строка на этикетке:** `002676-A` + ФИО + дата рождения + пробирка + дата/время (без «ID посередине»).
- **Ключ уникальности:** вместо глобального `@@unique([organizationId, barcode])` — уникальность по (`organizationId`, `barcode`, дата визита/заказа) либо добавить `visitDate`/`labOrderId` в составной ключ; в БД сохраняется и внутренний `specimenSeq` (текущий счётчик) как технический ID (не печатать). Иначе второй визит пациента в другой день даёт коллизию `002676A`.
- **Матчинг при приёме результата:** приборы шлют PID → пациент → единственный открытый заказ/образец с этим суффиксом (по типу прибора: гематолог → `A`, Mindray → `B`, Finecare → `C`); если открытых несколько — Uyğunsuz с причиной AMBIGUOUS, не угадывать.
- **Совместимость:** старый 10-значный Luhn оставить приём для уже выданных этикеток; `normalizeBarcodeCandidate` расширить на `^\d{6}[A-Z]?$`.
- **Риски:** (1) один пациент — несколько заказов в день → неоднозначность; решается суффиксом пробирки + «открытый заказ дня»; (2) поле PID на приборе принимает не любые буквы (Mythic в захвате — 6 цифр) — если суффикс в PID не влезает, тогда `ref6` в PID, а суффикс только в человекочитаемой строке и в sample-id; (3) нужна миграция (create-only).

### Печать кнопкой / коннектором без авто-открытия PDF
- Убрать `window.open` из `runAction("collect")`; результат «взято» — обычный toast, а печать — кнопка «Çap et» рядом с каждой пробиркой (+ «Hamısını çap et»).
- Маршруты печати: (1) коннектор (если онлайн и принтер выбран) — очередь `enqueueSpecimenPrintJob`; (2) если коннектора нет — кнопка «Brauzerdə çap et» открывает настоящий PDF (Code128 + текст) в iframe/окне **по клику** и с `print()`; (3) в настройках клиники — режим «автопечать при взятии» (по умолчанию выкл. или «через коннектор, если онлайн»).
- Бэкенд: `collect` с `print:false` по умолчанию, `printRoute` возвращать как рекомендацию, не как команду.
- i18n: `labOrders.printLabel`, `labOrders.printAll`, `labOrders.printBrowser`, `labOrders.printQueued`, `labOrders.printNoConnector`.

## Топ проблем веба (приоритет)
1. **P0:** на проде не применена миграция `20261203120000` (+ `…150000`) → падают «Kod yarat» (500), авто-регистрация (400/404), список коннекторов (пуст). Мигратор молча проглатывает ошибки (`WARN`), штампует без выполнения при пустой истории, старый Dockerfile вообще не мигрирует.
2. **P0:** «сырой» Prisma-текст клиенту (400) / безликий 500 — нет понятных ошибок и логов.
3. **P1:** LIS-админка спрятана в «Setup → Şablonlar» среди клинических шаблонов; лаборант/зав. лаб. не видят; нет счётчика ожидающих ПК.
4. **P1:** этикетка: авто-открытие вкладки SVG под именем `.pdf`, без штрихкода, без экранирования XML (XSS), только первая пробирка, шаблон админки игнорируется.
5. **P1:** штрихкод — счётчик+Luhn, а не PID; коллизия логик с коннектором.
6. **P2:** нет единого экрана Kod xəritəsi/Qlossari (вложен в редактор устройства, текстовый ввод analyteCode без подсказок).
7. **P2:** note-templates: 5 отсутствующих i18n-ключей во всех локалях (+`common.yes/no` в lab-orders); одинаковые кнопки без иерархии.

## Заметки для v0.4 (от владельца/родительского агента)
- **Finecare UDP-слушатели (8001/20035) — по умолчанию выключены**, включение только через явную настройку (opt-in); лаборатория использует только TCP.
- Глоссарий/алиасы приборов — см. `docs/era-lis-analyte-glossary.md` §9; коллизия кода `PCT` требует alias по (vendor, model).
