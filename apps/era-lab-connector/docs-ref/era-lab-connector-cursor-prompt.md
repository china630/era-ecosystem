# Промт для Cursor: ERA Lab Connector, старт MVP (v1.2, Go + Wails v3)

> Скопируй этот промт целиком в Cursor (Agent). Перед началом прочитай полное ТЗ `docs/era-lab-connector-spec.md` (v1.2). При расхождениях главное ТЗ. Особенно важны §6 (стек), §9 (штрихкоды и идентификация проб), §13 (API и модели), §21 (каталог приборов, драйверы, библиотека профилей). Справочник по рынку: `docs/era-lab-analyzers-az-catalog.md`. Этот промт задаёт порядок работ и границы.

---

## 0. Жёсткие правила
1. **Не коммить, не пушь, не деплой.** Коммит и деплой Чингиз делает сам через «ship + push». Закончил — остановись и дай отчёт (§9).
2. **Никаких `.env`.** Серверные настройки только в БД: в существующих настройках клиники или в `system_config`. Секретов в коде и репо нет. Существующие env-переменные инфраструктуры не трогай и новые не добавляй.
3. **Без живых приборов, сети лаборатории (`10.10.50.x`) и реального принтера.** Только симуляторы и unit/integration-тесты на `127.0.0.1`. Печать в тестах идёт через фейковый спулер: пишет байты в файл.
4. **Язык.** Код, комментарии, имена, коммит-тексты и **repo-доки на английском** (`.cursor/rules/era-common-laws.mdc`). Строки UI на az/ru/en через i18n.
5. **Не трогай** чужие сателлиты, PATH, Docker и Node-окружение. Не запускай `npm install` в корне монорепо. Тяжёлые прогоны (полный билд монорепо, e2e) не запускай: у ПК 16 ГБ RAM. Только тесты затронутых проектов.
6. **Тулчейн.** Проверь `go version` (нужен **Go ≥ 1.26**) и `wails3 version`. Если чего-то нет, **остановись** и напиши Чингизу команды (`winget install GoLang.Go`, затем `go install github.com/wailsapp/wails/v3/cmd/wails3@v3.0.x`, взять точную последнюю `v3.0.x`). **Сам ничего не устанавливай.**
7. Всё, что в ТЗ помечено **[уточнить]** (наличие сканера на Mindray, поля OBX, протокол Finecare, размер этикетки, режим принтера), делай **через конфиг профиля или шаблона**, без хардкода. Фактов о приборах не выдумывай.
8. Правила репо: `organizationId` во всех новых таблицах и уникальных индексах; Zod/DTO на входе; аудит мутаций (`SatelliteAuditLog`); логика в сервисах, контроллеры тонкие; в БД UTC, на экране Asia/Baku (`@era/satellite-kit/time`).
9. **Ядро не импортирует Wails.** `internal/core/...` собирается и тестируется `go test` без UI и без cgo (`CGO_ENABLED=0`).
10. **Объём MVP по приборам.** На реальном трафике проверяются только **Mindray BS-240Pro** (HL7) и **Finecare** (`raw-capture`). Остальные 12 шаблонов из ТЗ §21.6 кладутся в библиотеку **как данные** со `status: unverified`. Они проходят валидацию схемы и тесты на синтетических симуляторах, но к живым приборам не подключаются. Шаблон `unverified` всегда принудительно работает в `TECH_REVIEW`. Номера полей из шаблонов §21.6 не «исправляй» по догадке: где стоит `[уточнить]`, оставь комментарий.

---

## 1. Контекст (самодостаточно)

ERA 365 — headless SaaS. Клиника живёт в сателлите `era-clinic` (Nest + Next + Prisma; хосты `clinic.era-365.online` и `NNNNNN.clinic.era-365.online`). Нужна Windows-программа для ПК лаборатории (мини-LIS-агент). Она:
- принимает результаты анализаторов по сети;
- сопоставляет их с лабораторными заказами ERA по **штрихкоду пробирки**;
- даёт лаборанту проверить и отправляет в организацию ERA;
- **печатает этикетки** на USB-принтере Xprinter;
- работает без интернета и ничего не теряет.

Чингиз не хочет ставить рантайм, поэтому нужен **один portable exe**. Стек: **Go + Wails v3, UI на React/TS в WebView2**.

**Пилотная лаборатория, сеть `10.10.50.0/24`, ПК лаборанта `10.10.50.200`:**

| Устройство | IP | Подключение | Порт на ПК | Протокол |
|---|---|---|---|---|
| Mindray BS-240Pro | `.201` | прибор — TCP-клиент | `7118` | HL7 v2.3.1, MLLP. `ORU^R01` → `ACK^R01` (`MSA\|AA\|<MSH-10>`). **OBR-2 = штрихкод, OBR-3 = Sample ID, MSH-16: 0 = проба, 1 = калибровка, 2 = QC.** Host query: `QRY^Q02` (QRD-8 = штрихкод) → `QCK^Q02` + `DSR^Q03` → прибор отвечает `ACK^Q03`. Real-time host query требует встроенного сканера, а он опционален **[уточнить]** |
| Wondfo Finecare Plus | `.202` | прибор — TCP-клиент | `8001` | **Неизвестен.** В MVP сырой захват + автоопределение |
| Orphée Mythic 18 | `.203` | прибор — TCP-клиент | `8002` (план) | «C2», SID до 16 символов. **Не в MVP** |
| Xprinter XP-350B | USB на ПК | драйвер Windows | — | TSPL / ESC-POS, 203 dpi, ширина до 76 мм. Шлём **RAW TSPL** через спулер |

**Что уже есть в `era-clinic`** (переиспользуй, не дублируй):
- `prisma/schema.prisma`:
  - `LabOrder`: статусы `ORDERED → COLLECTED → IN_PROGRESS → RESULT_READY → PUBLISHED → COMPLETED`, плюс `CANCELLED`;
  - `LabOrderItem`;
  - `LabResult` (`@@unique([labOrderItemId, code])`);
  - `DiagnosticService`, `DiagnosticAnalyte`, `AnalyteDictionary`, `LisFileProfile`.
- Доменный код:
  - `src/domain/lab/lab-order-write.service.ts` (`writeLabResultsForOrder`, `markLabOrderPublished`, …);
  - `src/lib/lab-order-status-gates.ts`;
  - `src/domain/lab/lab-order-pay-gate.ts` (`labAwaitingPaymentDenied`).
- Контроллеры `lab-orders__id_results`, `…_publish`, `…_collect`, `lab-orders_import`, `admin_lis-profiles`. Они работают по сессии сотрудника и **коннектору не подходят**.
- `src/integration/lis/README.md`: CLI-23 = STUB.
- **Образец авторизации устройства:** `era-orchestrator/apps/api/src/platform/workforce/workforce-attendance-ingest.controller.ts` + `workforce-attendance.service.ts#authenticateDevice` + модель `WorkforceAttendanceDevice`. Там Bearer с префиксом, в БД sha256 токена, HMAC `sha256=` по raw body, идемпотентность по `externalId`. **Сделай так же.**
- `/publish` шлёт пациенту WhatsApp/email, поэтому авто-публикация по умолчанию выключена.

---

## 2. Где создавать

```
apps/era-lab-connector/                  # Go module (NOT an npm workspace member)
  go.mod                                 # module era/lab-connector; go 1.26; wails v3.0.x pinned
  main.go                                # Wails v3 app: tray + on-demand window; wires core
  cmd/sim/                               # simulators: mindray-hl7, mindray-query, finecare-raw, flood, chaos,
                                         #   generic: hl7 (client|server role), astm (e1381|noframe, tcp|pipe, query)
  internal/core/
    transport/   framer/   parser/   ack/       # TCP server, MLLP/raw/autodetect, HL7 v2, ACK
    query/                                       # Mindray host query (QRY^Q02 -> QCK^Q02 + DSR^Q03)
    profile/     match/    rules/               # profiles (schema v2, library, extends/merge), barcode matching, rules
    driver/{hl7generic,astmgeneric,rawcapture,mythicc2}/  # driver families (spec §21.2); dialects = data
    capture/                                     # raw capture -> profile suggestion (spec §21.7)
    store/       outbox/   sync/                # SQLite (modernc), AES-GCM+DPAPI, outbox, server sync
    print/                                       # print-job poller, winspool RAW, fake spooler for tests
    update/      audit/    staff/   logx/       # self-update, hash-chained audit, staff verify, slog masking
  internal/app/                          # Wails services (bindings) + events; the ONLY place importing wails
  frontend/                              # React 18 + TS + Vite; i18n az/ru/en; ERA tokens from DESIGN.md
  profiles/builtin/<vendor>/*.yaml       # go:embed library: §8 (BS-240Pro, Finecare, Mythic) + §21.6 (12 unverified)
  profiles/schema/profile.v2.json        # JSON Schema for profiles (validated in tests and in ERA admin)
  testdata/                              # synthetic HL7 fixtures (marked SYNTHETIC)
  build.ps1                              # wails3 build -> single exe; hashes; manifest stub
  README.md                              # English: build, run, simulators, packaging
era-clinic/                              # server part (§5)
packages/era-contracts/src/clinic/lis-connector.ts        # Zod + TS types
packages/era-contracts/src/clinic/__fixtures__/lis/*.json # golden JSON, also read by Go contract tests
```
`.gitignore` внутри папки: `bin/`, `build/bin/`, `frontend/node_modules/`, `frontend/dist/`, `*.db`, `*.exe`. В корневые npm workspaces `frontend` **не** добавляй: у него свой `package.json`, ставится локально в папке.

---

## 3. Стек коннектора
- **Go ≥ 1.26**, `CGO_ENABLED=0` для ядра. **Wails v3** (`github.com/wailsapp/wails/v3`, точная `v3.0.x` в `go.mod`):
  - трей через `app.SystemTray`;
  - окно открывается по требованию и **уничтожается при закрытии**, а не прячется: это освобождает WebView2;
  - приложение не завершается при закрытии последнего окна.
- Библиотеки:
  - `modernc.org/sqlite` (WAL, `synchronous=FULL`);
  - `go.bug.st/serial` (в MVP только интерфейс);
  - `golang.org/x/sys/windows`: DPAPI `CryptProtectData`, реестр `HKCU\...\Run`, named mutex, winspool;
  - `log/slog` + `gopkg.in/natefinch/lumberjack.v2`, `gopkg.in/yaml.v3`;
  - `github.com/minio/selfupdate` + `crypto/ed25519`;
  - `github.com/stretchr/testify`.
- **HL7 — свой лёгкий парсер**: MSH/PID/OBR/OBX/MSA/QRD/QRF/DSP/DSC, экранирование, повторения.
- **Шифрование:** AES-256-GCM для чувствительных полей и `raw\*.bin`, ключ 32 байта под DPAPI в `keys\db.key.dpapi`. Отдельный спайк в C1: `ncruces/go-sqlite3` + Adiantum. Если сборка без cgo и тесты зелёные, опиши это как вариант в README, но по умолчанию не включай.
- **Данные:** `%LocalAppData%\EraLabConnector\{data,logs,raw,backup,keys}`. Если рядом с exe лежит `portable.flag`, всё хранится в `.\data`.
- **Фронтенд:** React 18 + TS + Vite. Вызовы ядра идут через сгенерированные Wails-биндинги, события через Wails events. Никаких запросов из UI к ERA напрямую: всё через ядро.

---

## 4. Коннектор: задачи по порядку (у каждой DoD)

**C1. Каркас, хранилище, замеры.**
- Wails v3 app: трей (цвет статуса, «Открыть», «Выход» с подтверждением), single-instance mutex, `slog` с ротацией.
- SQLite, миграции по версиям. Таблицы:
  - `inbound_message`, `result_set`, `result_line`, `outbox`;
  - `audit` (с `prev_hash`);
  - `worklist_cache` (**ключ `barcode`**);
  - `print_history` (без ФИО);
  - `device`, `setting`, `staff_cache`.
- AES-GCM + DPAPI. Спайк ncruces/Adiantum.
- DoD:
  - зашифрованные поля без ключа не читаются;
  - миграции идемпотентны;
  - `go build` с `CGO_ENABLED=0` проходит для `internal/core/...`;
  - **в README записаны размер exe и private bytes процесса через 5 минут простоя с закрытым окном** (замер руками по `build.ps1`; цель < 50 МБ, exe ≤ 25 МБ).

**C2. Протокольный слой.**
- Интерфейсы `Transport`, `Framer`, `Parser`, `AckBuilder`. Реализации:
  - `tcpserver`: bind IP:порт, белый список IP (чужие закрываем и пишем в журнал), много соединений, keep-alive, своя горутина на соединение с `recover`;
  - framers: `mllp` (лимит 1 МБ, таймаут 30 с), `raw` (по паузе N мс или закрытию), `autodetect` (`0x0B` → MLLP; `ENQ`/`STX`/`H|` → ASTM-заглушка; иначе raw);
  - `hl7v2` + `hl7ack` (`ACK^R01`, `MSA|AA|MSH-10`, версия из MSH-12, ASCII по MSH-18);
  - каркас `mythicc2`: интерфейсы + `ErrNotImplemented` + TODO со ссылкой на §7. ASTM делается полностью в C15.
- **Порядок: сначала записать (`inbound_message` + зашифрованный raw), потом ACK.**
- DoD:
  - тесты MLLP: склейка и разрез, мусор между кадрами, 1 МБ;
  - HL7: экранирование, повторения, 2.3.1;
  - ACK: верный MSA-2;
  - паника парсера не роняет listener.

**C3. Профили, нормализация, маппинг.**
- Загрузка профиля: JSON с сервера, YAML-шаблоны локально; валидация.
- Selectors вида `OBR-2`, `OBX-5`. В профиле Mindray `barcode: OBR-2`, `deviceSampleId: OBR-3`, `kind` из `MSH-16` (`0` → patient, `1` → calibration, `2` → qc).
- `grouping` по barcode/sampleId + `windowSec`; маппинг `deviceCode → analyteCode`, пересчёт единиц.
- 3 шаблона из §8 в `profiles/builtin/`. Mythic с `enabled: false`, его `barcode: SID`. Библиотека и схема v2 — в C13.
- DoD: фикстуры дают корректные `ResultSet`/`ResultLine`, QC (MSH-16=2) не попадает в пациента.

**C4. Сопоставление по штрихкоду (ТЗ §9).**
- Ключ — `barcode` (10 цифр). Проверка контрольной цифры Luhn. Если номер не валиден, а `deviceSampleId` похож на номер, пробуем его.
- Кэш worklist:
  - delta `GET /worklist?since=` каждые 30–60 с, полный ресинк раз в сутки, хранение 7 дней;
  - при промахе `GET /worklist/by-barcode/{barcode}` с таймаутом 2 с.
- Состояния `MATCHED` / `UNMATCHED`. Повтор поиска после каждой синхронизации. Ручная привязка с аудитом (номер со сканера или поиск по заказу). Флаг `NOT_ORDERED`.
- DoD: тесты на все ветки, включая неверный Luhn и пробирку REJECTED.

**C5. Правила и режимы.**
- Правила: `deviceFlagHold`, `criticalHold`, `notOrdered`, `unmatched`, `unitMismatch`. Исход `PASS | HOLD(reason) | REJECT(reason)`.
- Режимы `AUTO_SEND`, `TECH_REVIEW`, `CAPTURE_ONLY`. `AUTO_PUBLISH` есть в модели, в UI скрыт за флагом админа. `deltaCheck` — интерфейс, выключен.
- DoD: табличные тесты.

**C6. Outbox и синхронизация.**
- `idempotencyKey = sha256(connectorId|deviceId|bytesSha256|resultSetIndex)`. Backoff 5 с ×2, максимум 10 мин, джиттер ±20%.
- `4xx`, кроме 408/409/429 → `FAILED_PERMANENT`. FIFO внутри заказа, до 4 параллельно. При старте `SENDING` → `PENDING`.
- Sync: heartbeat 60 с (с полем `printer`), `config` по ETag, worklist, `commands`.
- HTTP: Bearer `lisc_…`, `X-Era-Timestamp`, `X-Era-Signature: sha256=HMAC(token, rawBody)`.
- DoD: integration-тест с `httptest.Server` (обрыв, 500, 429, дубль, 500 записей офлайн): всё доставлено без дублей.

**C7. Печать этикеток (ТЗ §9.3).**
- Поллер: `GET /print-jobs/next?wait=25` (long-poll), получает готовые байты TSPL (`payloadBase64`) и `copies`.
- Отправка в принтер из настроек через winspool RAW: `OpenPrinter` → `StartDocPrinter(datatype "RAW")` → `WritePrinter` → `EndDocPrinter`. Потом `POST /print-jobs/{id}/ack` со статусом `PRINTED` или `FAILED` и ошибкой.
- **Тело задания с ФИО на диск не пишется**: в `print_history` только номер, тип контейнера, время, статус.
- «Тестовая этикетка» — локальный шаблон без ПДн. «Повтор» по номеру из истории запрашивает сервер (`POST /api/lab-specimens/:id/print` идёт от ERA, коннектор просто получает задание).
- Интерфейс `Spooler` с реализациями `winspool` и `fileSpooler` (для тестов и симулятора).
- DoD: тест с `fileSpooler` — байты совпадают с payload, ack отправлен, при ошибке спулера `FAILED` с текстом.

**C8. Mindray host query (MVP-b, за флагом `hostQuery.enabled`).**
- На `QRY^Q02` берём номер из QRD-8, ищем в кэше, при промахе онлайн (≤ 2 с).
- Отвечаем `QCK^Q02` (MSA `AA`, QAK `OK`/`NF`) и, если есть данные, `DSR^Q03`: QRD/QRF эхом, DSP со **штрихкодом и Test ID из `LisCodeMap` (`orderable=true`)**, **без ФИО**, DSC. Ждём `ACK^Q03`. Таймаут ответа прибора — из профиля **[уточнить]**.
- Групповой запрос (пустой QRD-8) — этап 2, в MVP ответ «нет данных» и запись в журнал.
- DoD: симулятор `mindray-query` получает корректный ответ: из кэша ≤ 1 с, онлайн ≤ 3 с; неизвестный номер → `NF`.

**C9. Вход и привязка.**
- Мастер:
  1. язык;
  2. код организации (6 цифр) + код привязки → `POST /api/lis/v1/pair`, токен сохраняется под DPAPI;
  3. конфиг;
  4. **принтер** (список Windows-принтеров, тестовая этикетка);
  5. проверка портов;
  6. брандмауэр: одна UAC-команда `netsh advfirewall firewall add rule … remoteip=<IP прибора>`, команды показываются на экране;
  7. проверка WebView2 (если нет — ссылка на Evergreen bootstrapper).
- Вход сотрудника: логин ERA или PIN → `/staff/verify`. Офлайн — по кэшу PBKDF2 с пометкой `verifiedOffline`. Автоблокировка через 10 минут.
- `401 REVOKED` → «Отвязан»: приём идёт, отправка стоит. `machineFingerprint = sha256(MachineGuid)`.

**C10. UI (React/TS) + трей.** Экраны из ТЗ §16:
- Вход/привязка;
- Поток (с номером пробирки);
- На проверке (подтвердить по PIN или отклонить с причиной);
- **Несопоставленные:** поле «Сканируйте этикетку» с фокусом, USB-сканер вводит как клавиатура, Luhn-валидация, поиск, привязка, «это QC»;
- **Печать:** история за день, повтор, тест, выбор принтера, подсказки по ошибкам;
- Приборы: статус, **сырые пакеты hex + текст**, переключатель host query только для админа;
- Очередь;
- Журнал;
- Настройки: язык, автозапуск `HKCU Run`, обновления;
- Диагностика: тест порта, loopback, экспорт zip без ПДн;
- О программе.

Стиль ERA (токены из `DESIGN.md`), az/ru/en, время в Asia/Baku, звук и баннер для критических.

**C11. Логи и ПДн.** `slog`-обработчик маскирует ФИО, значения, номера проб и patientId: в лог идут только ID записей. Имена из PID отбрасываются после разбора. Автотест: прогнать симуляторы, грепнуть логи — ПДн нет.

**C12. Симуляторы, сборка, обновление.**
- `cmd/sim`:
  - `mindray-hl7`: ORU^R01, варианты «вся проба» и «один тест», QC через MSH-16=2, повтор при отсутствии ACK;
  - `mindray-query`;
  - `finecare-raw`;
  - `flood`;
  - `chaos`.
- Фикстуры помечены **SYNTHETIC**.
- `build.ps1`: `wails3 build` (или `task build`) → один `era-lab-connector.exe` + SHA-256 + `portable.zip` в `build/bin/`. Отдельно `manifest.json` (`version`, `url`, `sha256`, `ed25519Signature`), подпись тестовым ключом. Приватный ключ **не в репо**, путь передаётся параметром.
- Апдейтер: проверка раз в 6 ч, проверка подписи и хэша, `selfupdate`, тихое окно (нет сессий с приборами больше 2 минут, outbox пуст, нет заданий печати), откат на `.old`, если нет heartbeat за 2 минуты.
- DoD: тест апдейтера на подделанный exe → отказ.

**C13. Библиотека профилей и схема v2 (ТЗ §21.4–21.5). MVP.**
- `profiles/schema/profile.v2.json`:
  - `driver`, `dialect`, `status` (`draft|unverified|verified`), `sources`, `minConnectorVersion`, `extends`;
  - транспорты `tcp-server|tcp-client|serial|file-watch`;
  - блоки `astm{}`, `hl7{}`, `hostQuery{}`, `kind[]`, `valueSpecials`, `graphics`, `fixedWidth`, `csv`.
- Шаблоны §8 мигрируют на v2.
- Загрузчик (по приоритету): профиль устройства из `config` (сервер) → шаблон из каталога ERA → встроенный (`go:embed`).
- Проверка подписи шаблона ed25519 тем же ключом, что у обновлений.
- `extends` с глубоким слиянием.
- Политика статусов: `unverified` → `TECH_REVIEW` принудительно; `draft` → только захват.
- Положить **12 шаблонов из ТЗ §21.6** как есть, все `unverified`, с `sources`. Ссылки и `[уточнить]` сохранить комментариями.
- UI: экран «Приборы → Профиль» показывает статус, источник, версию. Кнопка «Проверить профиль на захвате» прогоняет сохранённые сырые пакеты через профиль и показывает, что извлечено.
- DoD:
  - все 15 шаблонов проходят JSON Schema и загружаются;
  - `extends` для `mindray.bs-480.hl7` даёт ожидаемый профиль;
  - `unverified` нельзя переключить в `AUTO_SEND` (тест);
  - подделанная подпись → шаблон отклонён.

**C14. `hl7-generic` (ТЗ §21.2). MVP.**
- Вынести логику Mindray из C2/C3 в общий драйвер.
- Диалект `mindray-hl7` — только данные профиля: `kind` из MSH-16, кодировка, Base64-графика → `graphics: ignore`.
- Запрос заданий двух стилей:
  - `QRY^Q02 → QCK^Q02 + DSR^Q03` (BS-серия);
  - `ORM^O01 → ORR^O02` с дедлайном из профиля (BC-6000: 10 с).
- HL7 2.5 (MSH-12) разбирается тем же парсером.
- DoD:
  - golden-тесты BS-240Pro не изменились;
  - синтетика BC-6000 (ORU с OBX типа ED и Base64) разбирается, графика отброшена;
  - ORM → ORR укладывается в дедлайн.

**C15. `astm-generic` (ТЗ §7.2, §21.2, §21.5). Волна 1: делать после того, как C1–C14 зелёные; если не успеваешь, оставь чистый каркас и отметь в отчёте.**
- **Низкий уровень E1381:**
  - ENQ / ACK / NAK / EOT;
  - кадр `STX FN text ETB|ETX C1 C2 CR LF`, FN 0–7 по кругу;
  - контрольная сумма: сумма байтов от FN до ETB/ETX включительно, mod 256, две hex-цифры в верхнем регистре;
  - длинная запись режется на кадры по `frameMax`;
  - таймауты 15 / 15 / 30 с, до 6 повторов кадра;
  - конфликт ENQ: прибор выигрывает, мы ждём.
- **Без кадров:** `tcp-noframe` (записи по `CR`, конец по `L|`). Режим `auto` (Sysmex TCP «E1381-95» против «E1381-02»).
- **E1394:**
  - разделители из `H` (`|\^&`), экранирование, повторения;
  - записи H/P/O/R/C/Q/M/L, дерево P → O → R → C;
  - селекторы вида `O-3`, `O-4.3`, `R-3.4`, альтернативы `|`;
  - правила `kind` (`O-12 == Q`, регэкспы);
  - `valueSpecials` (`----`, `++++`).
- **Запрос `Q`:**
  - ответ H/P/O/L с тестами из worklist (`O-5` = `^^^code` из `LisCodeMap.orderable`), **без ФИО**;
  - нет данных → `L|1|I`;
  - `maxOutstandingQueries` из профиля.
- Ответные ACK — канальные (E1381). Порядок «сначала записать, потом ACK» сохраняется.
- DoD:
  - unit-тесты низкого уровня (сумма, разрез и склейка, NAK → повтор, таймаут, конфликт);
  - golden-тесты по синтетике для шаблонов `sysmex.xn-l`, `roche.cobas-e411`, `abbott.architect`, `beckman.dxi`, `snibe.maglumi`;
  - запрос → заказ или `L|1|I`.

**C16. Транспорты `tcp-client` и `serial`. Волна 1, каркас в MVP.**
- `tcp-client`: переподключение с backoff, одно соединение на прибор (Mindray BC-6000 — сервер; Atellica — соединение открывает LIS).
- `serial`: `go.bug.st/serial`, настройки из профиля, список COM-портов в UI. В тестах — через интерфейс `Port` и `io.Pipe`; **реальные COM-порты и com0com не трогать**.
- DoD: тест `tcp-client` против `sim hl7 --role server` (обрыв → переподключение без потерь); тест `serial` на pipe с E1381.

**C17. Симуляторы по профилям.**
- `sim hl7 --profile <key> --role client|server [--query]` и `sim astm --profile <key> --transport tcp|pipe --mode e1381|noframe [--query]` генерируют синтетические сообщения **из шаблона профиля**: коды тестов из `mapping` или фикстур, номер пробы с Luhn.
- Фикстуры `testdata/<templateKey>/*.txt` помечены `SYNTHETIC`. Для каждого из 12 шаблонов минимум одна фикстура «проба + 3 теста» и одна QC.
- Табличный тест «все шаблоны библиотеки × свой симулятор» разбирает фикстуру и даёт ожидаемый `ResultSet`. Для `unverified` это проверяет только согласованность шаблона и драйвера, не прибор.

**C18. Сырой захват → предложение профиля (ТЗ §21.7). Волна 1; в MVP только захват + форма «Что было на приборе».**
- Форма: номер пробы, тест, значение (3–5 строк), привязка к сохранённым пакетам.
- Автоопределение протокола по сигнатурам из §21.7.
- Поиск введённых значений в разобранных пакетах → черновик `selectors` + `mapping` → отправка в ERA как `draft` (`POST /api/lis/v1/profile-suggestions`).
- DoD: на синтетике ASTM и HL7 предложение находит правильные `barcode`, `testCode`, `value`.

---

## 5. Сервер `era-clinic`: задачи (S1–S8)

**S1. Prisma-миграция** (ТЗ §13.2, все таблицы с `organizationId`):
- `LisConnector`: tokenHash unique, status `PENDING|ACTIVE|REVOKED`, pairingCodeHash, pairingExpiresAt, lastSeenAt, appVersion, machineFingerprint, `printerName`, `printerLanguage`, createdByUserId.
- `LisDevice`: profileJson, profileVersion, sendMode, `hostQueryEnabled`, active.
- `LisCodeMap`: `@@unique([deviceId, deviceCode])`, `orderable Boolean`.
- `LabSpecimen`: barcode, containerType, status `LABELED|COLLECTED|RECEIVED|REJECTED`, printCount, labOrderId, reservedByConnectorId?, `@@unique([organizationId, barcode])`.
- `LabBarcodeSequence`: organizationId PK, `next BigInt`.
- `LisLabelTemplate`: language `TSPL|ZPL|ESCPOS|PDF`, widthMm, heightMm, gapMm, body, isDefault.
- `LisPrintJob`: connectorId, specimenId, `payloadCipher`, copies, status `QUEUED|SENT|PRINTED|FAILED|EXPIRED`, expiresAt, error.
- `LisInboundResultSet`: idempotencyKey unique, kind, barcode, deviceSampleId, specimenId, payloadJson, state `APPLIED|HELD|UNMATCHED|DUPLICATE|REJECTED`, heldReason, labOrderId.
- `DiagnosticService.containerType String?`, `LabOrderItem.specimenId String?`.
- `LabResult` + `source` (`MANUAL|LIS`), `lisDeviceId?`, `lisResultSetId?`.
- **Поле `LabOrder.specimenBarcode` из v1.0 НЕ создавать.**

Миграцию **только создай** (`prisma migrate dev --create-only` или SQL руками). Против общей БД не применяй.

**S2. Штрихкоды и пробирки (`src/domain/lab/lab-specimen.service.ts`).**
- `issueBarcode(orgId, tx)`: `SELECT … FOR UPDATE` по `LabBarcodeSequence` (upsert), 9-значный счётчик с ведущими нулями + Luhn. Пример: `000012345` → `0000123455`.
- `createSpecimensForOrder`: по одной пробирке на каждый `containerType` услуг заказа. Если тип не задан, `DEFAULT`. Пункты заказа связываются через `LabOrderItem.specimenId`.
- `recollect`: старая → `REJECTED`, новая с новым номером, аудит.
- `reprint`: номер тот же, `printCount++`, аудит.
- DoD:
  - 1000 параллельных выдач в одной организации — без дублей (integration-тест на тестовой БД, если она уже есть в проекте; иначе unit с моком транзакции + пометка);
  - Luhn-тест.

**S3. Печать.**
- `lis-label.service.ts`: рендер `LisLabelTemplate` с плейсхолдерами `{{barcode}} {{patientShort}} {{birthYear}} {{containerLabel}} {{collectedAt}} {{copies}}` в TSPL. Шаблон по умолчанию 50×25 мм из ТЗ §9.3, Code128, модуль 2 точки.
- `label.pdf`: PDF ровно по размеру этикетки, Code128 в SVG (лёгкая библиотека, без headless-браузера).
- `lis-print-job.service.ts`:
  - задания создаются для онлайн-коннектора организации (`lastSeenAt` ≤ 90 с), payload шифруется, TTL 10 минут;
  - long-poll отдаёт задание и ставит `SENT`;
  - `ack` ставит `PRINTED` или `FAILED`;
  - просроченные → `EXPIRED`.
- Расширь `lab-orders__id_collect`: создать пробирки + задания печати. В ответ `specimens[]` и `printRoute: CONNECTOR | BROWSER`.
- Веб:
  - кнопки «Печать этикеток» и «Повторить печать»;
  - если задание не напечатано за 15 с, ERA предлагает «Печать в браузере» (`label.pdf` + `window.print()`);
  - **браузер не стучится на localhost коннектора.**

**S4. Домен `src/domain/lis/`.**
- `lis-connector-auth.service.ts` по образцу `authenticateDevice`: префикс `lisc_`, sha256, HMAC обязателен при `hmacRequired`, окно ±5 мин, `timingSafeEqual`.
- `lis-pairing.service.ts`: код 8 цифр, хранится хэш, TTL 15 минут, 5 ошибок → блок.
- `lis-ingest.service.ts`, по ТЗ §13.3:
  - идемпотентность;
  - поиск `LabSpecimen` по barcode;
  - REJECTED → `HELD SPECIMEN_REJECTED`;
  - `labAwaitingPaymentDenied` / `labResultsDenied`;
  - `writeLabResultsForOrder` с `source=LIS`;
  - `RECEIVED` у пробирки;
  - `AUTO_PUBLISH` — только через доменный сервис публикации. Если код публикации живёт в контроллере, вынеси его в сервис, без копипасты.
- `lis-worklist.service.ts`: delta по `updatedAt` и by-barcode. **Без ФИО**: `specimenId, barcode, containerType, collectedAt, labOrderId, orderStatus, tests[{analyteCode, serviceCode, deviceCodes}], patient{ref, sex, birthYear}, refRanges`.
- Аудит каждой мутации.

**S5. Контроллеры `/api/lis/v1/*`** (тонкие, Zod из `era-contracts`):
- `pair`, `config` (ETag), `heartbeat`;
- `worklist`, `worklist/by-barcode/:barcode`, `worklist/search`;
- `print-jobs/next`, `print-jobs/:id/ack`;
- `result-sets`, `staff/verify`;
- `diagnostics` (multipart, до 20 МБ);
- `updates/manifest`.

Throttle как у attendance-ingest. Веб-эндпоинты `GET /api/lab-orders/:id/specimens`, `POST /api/lab-specimens/:id/print`, `GET /api/lab-specimens/:id/label.pdf`, `POST /api/lab-specimens/:id/recollect` — с новым правом **`api:lab_specimens.print`** (и существующим `api:lab_orders.collect`).

**S6. Админка.**
- `app/admin/lis-connectors`:
  - список (статус, lastSeen, версия, очередь, принтер);
  - создание с кодом привязки и QR;
  - отзыв;
  - приборы из шаблона, редактор профиля, режим отправки, флаг host query;
  - `LisCodeMap` с выбором аналита из каталога (managed list) и флагом `orderable`;
  - очередь «Удержано / Несопоставлено».
- `app/admin/lis-label-templates`: CRUD, превью PDF, «тестовая печать».
- Поле `containerType` в карточке `DiagnosticService` — managed list.
- Права: `lis.connector.admin`, `lis.results.review`, `lis.results.match`, `api:lab_specimens.print` в `clinic-permissions.ts`.

**S8. Каталог шаблонов профилей (ТЗ §21.4).**
- Prisma:
  - `LisProfileTemplate` (глобальный каталог ERA без `organizationId`, `@@unique([key, version])`, статус, driver, category, bodyJson, sourcesJson, signature);
  - в `LisDevice` поля `templateKey`, `templateVersion`, `profileStatus`;
  - `LisProfileSuggestion` (с `organizationId`): черновики из коннектора.
- Seed из `apps/era-lab-connector/profiles/builtin/**` (тот же файл — единый источник). Подпись — скриптом с ключом, который передаётся параметром, ключ не в репо.
- Админка:
  - `app/admin/lis-connectors/templates`: список по категориям, статус и источник;
  - «Создать прибор из шаблона»;
  - YAML-редактор с валидацией той же JSON Schema;
  - diff с шаблоном и «Обновить до версии N»;
  - очередь «Предложения профилей» (принять → `unverified`).
- Перевод в `verified` — только супер-админ ERA (отдельное право `lis.templates.verify`).
- `config` для коннектора отдаёт профили устройств уже слитыми (`extends` раскрыт).
- DoD: тесты сервиса (слияние, валидация, запрет `AUTO_SEND` для `unverified` на сервере тоже).

**S7. Доки.**
- Обнови `era-clinic/src/integration/lis/README.md` (режим `connector`, штрихкоды).
- `docs/COVERAGE_MATRIX.md`: CLI-23 честно `API`, не `SHIPPED`, пока нет UAT на живых приборах.
- Новый ADR `docs/adr/clinic/lis-connector.md` (English): Go + Wails v3, server-issued barcodes, print via connector, driver families + profile library (unverified/verified).

---

## 6. Контракт
- `packages/era-contracts/src/clinic/lis-connector.ts`: Zod-схемы
  - `PairRequest/Response`, `Config`, `Heartbeat`;
  - `WorklistItem`, `WorklistDelta`;
  - `PrintJob`, `PrintJobAck`;
  - `ResultSetRequest/Response`, `StaffVerify*`, `UpdateManifest`, `ProfileTemplateSummary`, `ProfileSuggestion`.
  
  Экспорт из `index.ts`.
- Фикстуры `__fixtures__/lis/*.json`.
- Go-тест `contract_test.go` читает фикстуры (путь относительно корня репо), декодирует в структуры коннектора, кодирует обратно и сравнивает JSON.

---

## 7. Тесты, которые должны быть зелёными (только затронутое)
- `cd apps/era-lab-connector && go test ./internal/...` (C1–C12). `go vet ./...`.
- `frontend`: `tsc --noEmit` + unit-тесты экранов, если заведены (vitest), только в этой папке.
- `era-clinic`, новые сервисы:
  - auth: неверный токен, нет HMAC, просроченный timestamp, REVOKED;
  - pairing;
  - barcode: уникальность и Luhn;
  - specimens: collect, reprint, recollect;
  - print-jobs: long-poll, ack, expire;
  - ingest: APPLIED, DUPLICATE, UNMATCHED, HELD UNPAID / CANCELLED / SPECIMEN_REJECTED, NOT_ORDERED, critical;
  - worklist: без ФИО.
- Контрактные тесты `era-contracts`.
- Ручной сценарий в README:
  1. поднять clinic локально, как обычно у Чингиза (`era-hot-reload`);
  2. создать коннектор и привязать;
  3. в заказе нажать «Взять пробу» — этикетка уходит в `fileSpooler` (или на реальный Xprinter, **только Чингиз руками**);
  4. запустить `sim mindray-hl7 --barcode <номер>` — результат виден в заказе как `RESULT_READY`.

---

## 8. Критерии приёмки MVP (из ТЗ §18, кратко)
1. Привязка < 5 минут. Повтор кода → отказ. Отзыв → «Отвязан» за ≤ 60 с, приём продолжается.
2. 1000 параллельных `collect` → уникальные номера с верным Luhn.
3. «Взять пробу» → `PRINTED` за ≤ 5 с. Без коннектора через 15 с — «Печать в браузере», PDF 1:1.
4. Повтор печати не меняет номер. «Перевзять» → новый номер, старый REJECTED.
5. 100 ORU^R01 → 100 ACK AA → 100 наборов без дублей. ACK ≤ 200 мс. MSH-16=2 → QC.
6. Host query (симулятор): DSR из кэша ≤ 1 с, без ФИО. Неизвестный номер → «нет данных».
7. Повтор → `DUPLICATE`. Kill процесса → без потерь. 2 часа офлайн + 500 результатов → всё доставлено.
8. Неизвестный номер → «Несопоставленные» → привязка сканом, Luhn ловит опечатку, есть аудит.
9. Критическое → удержание + звук → PIN → `CRITICAL`. Неоплачен или отменён → `HELD`.
10. Finecare `CAPTURE_ONLY`: байты видны, в ERA ничего не уходит. Чужой IP → отказ + журнал.
11. В логах нет ПДн. Задание печати с ФИО на диск не попадает.
12. exe ≤ 25 МБ. RAM с закрытым окном замерена и записана (цель < 50 МБ).
13. Обновление 0.1.0 → 0.1.1 по подписанному манифесту. Подделка отклоняется, откат работает.
14. UI на az, ru и en.
15. Библиотека: 15 шаблонов (3 из §8 + 12 из §21.6) валидны и загружаются. `unverified` не включается в `AUTO_SEND`, ни в коннекторе, ни на сервере.
16. Табличный тест «шаблон × симулятор» зелёный для всех шаблонов. Если C15 не сделан, зелёный для HL7, а ASTM-шаблоны помечены в отчёте как ожидающие драйвера.

---

## 9. Отчёт в конце (без коммита)
- Список созданных и изменённых файлов.
- Что сделано по C1–C18 и S1–S8 (C15, C16, C18 — волна 1; честно отметь, что готово, а что каркас).
- Что осталось заглушкой: Mythic, `fixed-width` и `file-csv` (волна 3), групповой запрос, пул номеров, служба; ASTM и serial, если не успел C15–C16.
- Тесты: команды и итог.
- Замеры: размер exe и RAM с закрытым окном.
- Команды сборки.
- Открытые вопросы.

Отдельно — что нужно от Чингиза:
- установить Go и `wails3`, если их не было;
- применить миграцию;
- живые сырые пакеты Finecare;
- есть ли сканер на Mindray, и фото экрана Host;
- размер этикеток и режим Xprinter;
- сервисный пароль Mythic;
- коды аналитов для маппинга и Test ID Mindray;
- ключ подписи обновлений и сертификат Authenticode;
- какие приборы у следующих клиентов и LIS-мануалы от дистрибьюторов (порядок волны 1).

---

## 10. Журнал изменений промта
- **v1.2 (01.12.2026):**
  - правило 10 (объём MVP по приборам);
  - задачи C13 (библиотека профилей, схема v2, 12 шаблонов `unverified`), C14 (`hl7-generic`), C15 (`astm-generic`), C16 (`tcp-client`, `serial`), C17 (симуляторы по профилям), C18 (сырой захват → профиль);
  - сервер S8 (`LisProfileTemplate`, предложения, админка шаблонов);
  - критерии 15–16;
  - ссылка на `docs/era-lab-analyzers-az-catalog.md`.
- **v1.1 (30.11.2026):**
  - стек .NET 10 + WPF заменён на Go + Wails v3 + React/TS;
  - добавлены печать этикеток (C7), Mindray host query (C8), серверные пробирки, номера, задания печати и шаблоны (S1–S3, S6);
  - SQLCipher заменён на AES-GCM + DPAPI, Velopack — на свой подписанный манифест;
  - `LabOrder.specimenBarcode` отменён, вместо него `LabSpecimen`.
- **v1.0 (30.11.2026):** первая версия (.NET).
