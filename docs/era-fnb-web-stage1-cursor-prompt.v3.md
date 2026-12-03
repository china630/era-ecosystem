# ERA F&B. Этап 1: полный веб, API-контракт под будущее приложение, оплата картой через внешний терминал, фискализация через общий кит

Версия 3 (02.12.2026). Заменяет версии 1 (Go-мост) и 2 (предоплата картой в F&B при hub). После ответов Чингиза (t122u, t123u) и чтения ADR F&B **не строит свой мост и свой драйвер кассы**. Всё про кассу идёт через существующий кит `@era/fiscal`. Маршрут фискализации и оплаты **не зашивай под конкретного клиента**: оба режима (DIRECT и VIA_HOTEL_HUB) равноправны и выбираются настройкой организации в оркестраторе.

Рабочая папка: `D:\My Projects\era-ecosystem\era-fnb-pos` (Next 15 + Nest 11 + Prisma 6, `messages/{az,ru,en}.json`).
Общие пакеты: `packages/era-fiscal` (кит), `packages/satellite-kit` (маршрутизация), `packages/era-contracts`.
ТЗ: `docs/era-fnb-pos-uiux-spec.md` v1.6. Ниже это **[ТЗ §N]**, gap-таблица там же в §7 (G1–G30).
Анализ Elektraweb: `docs/elektraweb-pos-uiux-analysis.md`.

**ADR, на которые опираемся (читай перед работой, `docs/adr/`):**
- `era-fiscal-kkm-kit.md`: единый кит, N касс и N банковских терминалов на организацию, каскад выбора устройств, настройки кита хранятся на организации (оркестратор), не в env.
- `unified-settlement-hub.md`: политика оркестратора `settlementHub` и отложенный расчёт walk-in на ресепшн отеля.
- `org-operating-mode.md`: `operatingMode`, `parentOrgId`, `fiscalRouting` (OWN | PARENT), `revenueRouting`.
- `fb-mixed-settlement-routing.md`: билет in-house против walk-in (частично заменён hub-ADR, когда hub включён).
Если код этого промпта или ТЗ расходится с ADR, **следуй ADR** и отметь расхождение в отчёте.

Решение Чингиза (02.12.2026):
1. Сначала полностью доводим **веб-версию F&B**: все функции и API.
2. Потом на её основе делаем Windows-приложение F&B тем же стеком, что ERA Lab Connector (Go + Wails v3, React, portable exe, трей, офлайн-очередь, вход orgNo + login + пароль, конфиг устройств на сервере по тенанту, обновление по кнопке оператора).
3. F&B работает на терминале. **В обеих версиях (веб и app) должна быть оплата банковской картой.**

Как выбирается маршрут (оркестратор, не зашито под клиента; уточнения t122u / t123u):
- Оба режима равноправны и читаются из настроек организации: `operatingMode`, `fiscalRouting`, `parentOrgId`, `settlementHub` / `deferWalkInToHub` (§2.2). В коде и UI **не упоминай конкретного клиента и не делай для него отдельных веток**.
- **DIRECT** (STANDALONE или DEPARTMENT + `fiscalRouting=OWN`): F&B сам принимает оплату. Терминалы и касса — в каталоге кита **этой** организации, в том числе режим «внешний терминал с RRN» (§F6).
- **VIA_HOTEL_HUB** (DEPARTMENT + `fiscalRouting=PARENT` + `settlementHub=HOTEL_FRONT_CASH`): деньги принимает только ресепшн отеля. F&B отправляет гостя платить через `defer-to-hub` и не принимает ни наличные, ни карту. Касса и банковские терминалы — каталог кита **родителя**.
- Если кит или касса ещё не подключены, работа не останавливается: чек или pending закрываются со статусом фискала `PENDING` или `NOT_CONFIGURED`, менеджер видит их и дофискализирует позже (§F5, §F6.H).
- Пример одной конфигурации (для UAT, пилот Nafta): F&B и клиника — департаменты родителя, маршрут via-hotel; касса Omnitech на ресепшене; карта — отдельные терминалы банка, числятся за родителем, в кассу карту не вводят; связь кит → касса пока не налажена; гостю сейчас выдают слип терминала и чек POS, из кассы ничего не дают. Это только набор настроек оркестратора, не особый режим продукта.

Этот промпт только про этап 1. Приложение Wails здесь **не делаем**.

---

## 0. Правила

- **Не делай `git commit` / `push` / веток.** Ship + push делает Чингиз.
- **Миграции только create-only.** Пиши SQL-миграцию в `prisma/migrations/<ts>_<name>/migration.sql`, руками или через `prisma migrate dev --create-only`. Не применяй её, не делай `db push`/`migrate deploy`/`reset`. Новые поля nullable или с default. Старые поля не удаляй.
- **Без `.env`.** Новых `process.env.*` не добавлять.
  - Настройки F&B (не фискальные) лежат в БД (§F1).
  - **Всё про кассу, терминалы и фискал живёт в ките и оркестраторе**, F&B этого не дублирует (§2).
  - Существующие флаги `ERA_FISCAL_LIVE`, `ERA_FISCAL_*_URL/TOKEN`, `KKM_DRIVER`, `ERA_FISCAL_PROVIDER` **не трогай и не переноси**. По `era-fiscal-kkm-kit.md` §5 они остаются установочным рубильником и fallback до миграции кита на орг-настройки. Это зона кита, не F&B.
- **16 GB RAM.** Не запускай `next dev`/`next build`/`nest`, Docker, БД и браузер. Тяжёлые команды по одной.
  - Jest только точечно: `npx jest <путь> --runInBand`.
  - `tsc` только `--noEmit -p tsconfig.json` (и `tsconfig.nest.json`). При необходимости `NODE_OPTIONS=--max-old-space-size=4096`.
- Не трогай PATH, Node, Docker, глобальные настройки.
- Код, комментарии и тесты на английском. Отчёт по-русски.
- UI-строки: **az (основной)**, ru, en. Каждый новый ключ сразу в трёх `messages/*.json`, термины по глоссарию [ТЗ §9]. Хардкода текста нет.
- Визуальный стиль ERA (`@era/satellite-kit/ui`, токены, [ТЗ §15]). Раскладку и сценарии Elektraweb можно копировать, цвета, иконки и бренд нельзя [ТЗ R4].
- **Не выдумывай протоколы и API.** Где нет документации (поле RRN у API кассы, ECR конкретного банка), ставь `TODO(verify: …)`, в отчёте собери список.
- **Не подделывай одобрение карты.** Сейчас `PartialFiscalDriver.bankAuthorize` (`packages/era-fiscal/src/drivers/partial.ts`) и `mock` возвращают синтетический `authRef`, а `saleForSatellite` в `facade.ts` вызывает его для карты. Для карты с внешним терминалом он **не вызывается вообще** (§F6). В live-режиме синтетика запрещена.
- PAN, CVV, трек-данные и PIN не храним и не логируем. Только маска `**** 1234` (последние 4 цифры), бренд, RRN, код авторизации, TID/MID.
- Существующее остаётся рабочим: hall mode, буфет, лимиты, ikram, room charge, defer-to-hub, меню дня, cedvel, PIN-табель, доставка, бронь, QR-меню, импорт, X/Z, журнал. Старые эндпоинты не ломаем, новые добавляем рядом.

---

## 1. Факты из кода и ADR (проверено 02.12.2026, на них опираемся)

### 1.1 Как реально устроен маршрут фискализации
Единого переключателя «direct | via-hotel» в коде нет. Он складывается из настроек организации в оркестраторе (читаются через `GET /v1/subscription/me`, `@era/satellite-kit` `operating-mode.ts`):

| Что настроено в оркестраторе | Что делает F&B сегодня | Кто выдаёт фискальный чек |
|---|---|---|
| `STANDALONE` или `DEPARTMENT` + `fiscalRouting=OWN` (`settlementHub=SATELLITE_OWN`) | **direct**: `POST /api/tickets/:id/pay` → `saleForSatelliteRouted` → кит → касса, привязанная к смене F&B (`PosShift.fiscalDeviceId`, `bankTerminalId`) | касса организации F&B |
| `DEPARTMENT` + `fiscalRouting=PARENT` + `settlementHub=HOTEL_FRONT_CASH` (по умолчанию для такого отдела; `deferWalkInToHub=true`) | **via-hotel (hub)**: walk-in чек оплатить в F&B нельзя (`pay` → 400 «send to reception»). `POST /api/tickets/:id/defer-to-hub` создаёт `SettlementPendingCharge` в hotel-pms, оплачивает и фискализирует кассир ресепшна через тот же кит (`payPendingCharge` → `fiscalizeForSatellite`, устройства из смены отеля). Закрытие чека в F&B по колбэку `integration/settlement-confirmed` | касса родителя (кит отеля) |
| `DEPARTMENT` + `fiscalRouting=PARENT` + `settlementHub=SATELLITE_OWN` | `pay` разрешён, но `saleForSatelliteRouted` возвращает `skipped: parent_fiscal`, чек **закрывается без фискального документа** и никуда не передаётся | никто (**дыра**, см. §1.3) |
| In-house (room charge, room service) | `room-charge` в folio отеля, фискал при выезде, F&B не фискализирует | касса отеля при выезде |

Пример via-hotel в ADR `unified-settlement-hub.md`: отдел F&B с `fiscalRouting=PARENT` и `settlementHub=HOTEL_FRONT_CASH`. Та же схема подходит любому отелю с департаментом F&B.

### 1.2 Кит `packages/era-fiscal` и маршрутизация `packages/satellite-kit`
- `FiscalDriver`: `sale`, `refund`, `voidReceipt`, `openShift`, `xReport`, `zReport`, `bankAuthorize/Capture/Reverse`, `status`, `lastReceipt`. Драйверы `mock`, `omnitech` (HTTP, endpoint из строки устройства), `nbc`, `cybernet`, `partial`.
- Устройства: `FiscalDeviceRef` (`kind` `FISCAL_KKM` | `BANK_POS`, `providerId`, `endpoint`, `externalIds` TID/MID, `secrets`). Источник истины: оркестратор (`FiscalHardwareDevice`, Super-Admin), попадают в память сателлита через Sync (`fiscal-device-hydrate.ts`), каталог **по организации**.
- Каскад выбора устройства (ADR §4): явный id → привязка открытой смены → default регистра → default точки/организации → единственное устройство.
- `saleForSatellite` для карты сам вызывает `bankDriver.bankAuthorize` (синтетика в `partial`/`mock`). **Идемпотентность `sale` хранится в памяти процесса** (`idempotency.ts`), после перезапуска сервера она пропадает.
- В `Tender` нет полей для RRN и данных внешнего терминала. В `SaleResult` есть `bankAuthRef`.
- `saleForSatelliteRouted` / `refundForSatelliteRouted` / `voidForSatelliteRouted` пропускают операцию (`parent_fiscal`), если `shouldFiscalizeOnParent`.
- Env: `ERA_FISCAL_LIVE` (при `true` пустой каталог ККМ даёт `LIVE_DEVICE_REQUIRED`), `ERA_FISCAL_*_URL/TOKEN`, `KKM_DRIVER`, `ERA_FISCAL_PROVIDER`. ADR §5 допускает общий установочный рубильник «fiscal live allowed» вне карточки организации.

### 1.3 Что в F&B есть и чего нет
- **Модели** (`prisma/schema.prisma`): `Outlet`, `PosHall`, `PosTable`, `Ticket`, `TicketLine`, `PosShift`, `PosCashDrop`, меню, `FnbLimitHolder`, `TableReservation`, `DeliveryInboxOrder`, `FnbOrgProfile`, `StaffRoster`, `PinClockEvent`, `Role`, `User`, `SatelliteAuditLog`, буфет, cedvel.
- **Ticket** хранит один способ оплаты: `paymentMethod`, `tenderRoute`, `cardTerminalLabel` (там лежит `bankTerminalId`), `hubFiscalReceiptId`. Нет RRN, нет фискального ID/QR своего чека.
- **TicketLine**: нет seat, модификаторов, lineOp, станции.
- **Нет вообще**: модификаторы и порции, `TicketPayment`, `Printer`/`PrintJob`, `seatNo`, `lineOp`, сервис и чаевые, геометрия столов, merge, SSE/WebSocket.
- **Оплата**: `POST /api/tickets/:id/pay` (`nest/native/controllers/tickets__id_pay.ts`), тело `{method, amount?, cashTendered?, fiscalDeviceId?, bankTerminalId?, limitHolderId?}`; маршрут по `resolveTicketSettlement` (`src/lib/billing-router*.ts`).
- **Смена**: `PosShift.fiscalDeviceId`, `PosShift.bankTerminalId`; `GET /api/fiscal/devices?kind=…`; `shifts_open.ts` при `ERA_FISCAL_LIVE=true` требует ККМ в каталоге **организации F&B**.
- **KDS**: `kds.service.ts` без фильтра точки, `take: 100`, станций нет. `TODO(verify)`: тенантная изоляция через `runWithFnbTenant`. Если её нет, это баг, добавь фильтр.
- **Офлайн**: IndexedDB только для `pay` и `fire`, `POST /api/offline/replay`, `Ticket.externalRef` уникален по org.
- **Вход**: `POST /api/auth/login` → cookie (8 ч), `/api/auth/me`, PIN-терминал.
- **Склад и рецептуры** живут в Finance (recipe SKU, revenue code у блюда, `stock-consumption.ts`). В F&B только предупреждения (G30).
- **Готовые API без UI**: `fire-course`, `scheduledFireAt`, `split`, `move`, `discount`, `waiterLabel`.

### 1.4 Расхождения ADR и кода (учти, не «чини» молча)
1. `fb-mixed-settlement-routing.md` говорит, что walk-in при `fiscalRouting=PARENT` теперь фискализируется локально. Код при `SATELLITE_OWN` + `PARENT` по-прежнему пропускает фискал (`parent_fiscal`) и закрывает чек. Реализуй §F5 «статус SKIPPED_PARENT» и покажи такие чеки менеджеру.
2. `era-fiscal-kkm-kit.md` (раздел «Today») устарел: драйвер Omnitech уже есть в `packages/era-fiscal/src/drivers/omnitech.ts`. Пути в ADR к `app/api/tickets/[id]/pay/route.ts` устарели, реальный файл в `nest/native/controllers/`.
3. В hub-режиме по ADR оплачивает **ресепшн** на устройствах родителя. F&B карту не принимает. В `hotel-pms` оплата pending (`POST /api/settlement/pending/:id/pay`) принимает только `{paymentMethod: CASH|CARD, amount?}`: **RRN, последние 4 цифры и выбор терминала отсутствуют**. `payPendingCharge` вызывает `fiscalizeForSatellite` и для CARD передаёт `bankTerminalId` смены, что в живом ките может дернуть синтетический `bankAuthorize`. Закрывается §F6.H: кассир ресепшна выбирает терминал родителя и вводит RRN.
4. `shifts_open.ts`: при `ERA_FISCAL_LIVE=true` F&B-отдел с `fiscalRouting=PARENT` не сможет открыть смену, потому что своей ККМ у него нет. Исправь так, чтобы при маршруте via-hotel ККМ не требовалась (§F11). `TODO(verify)`: так ли это на самом деле.
5. `admin_integration-settings.ts` берёт провайдера из env `ERA_FISCAL_PROVIDER`, если устройств нет. ADR кита §5 это не одобряет для SHARED. Не расширяй, только покажи в отчёте.
6. Кит или касса могут быть ещё не подключены. `sale` / `fiscalizeForSatellite` не должны ронять оплату: чек или pending закрываются, фискальный статус `NOT_CONFIGURED` (нет устройств / драйвер не настроен) или `PENDING` (устройство есть, но касса недоступна), повтор позже (§F5, §F6.H). При `ERA_FISCAL_LIVE=true` и пустом каталоге сегодня кидается `LIVE_DEVICE_REQUIRED` — это блокирует закрытие. Исправь поведение оплаты так, чтобы живой режим не останавливал закрытие чека или pending, а ставил статус и очередь. Открытие смены via-hotel по-прежнему не требует своей ККМ (§F11).

---

## 2. Решения по архитектуре (обязательные)

### 2.1 F&B вендор-слепой и не строит своих драйверов
- F&B **не** содержит клиентов Omnitech, NBA, CasPos, терминалов банков, и **не** строит локальный мост или агент к кассе (ADR `era-fiscal-kkm-kit.md` §1: «Satellites call a stable contract… must not embed Omnitech clients»).
- Любая фискальная операция идёт только через `@era/satellite-kit` (`saleForSatelliteRouted`, `refundForSatelliteRouted`, `voidForSatelliteRouted`, `listDevicesForSatellite`, `resolveDefaultDevicesForSatellite`). Новые вендоры, настройки касс, endpoint и секреты — зона кита и оркестратора.
- Что нужно от кита и чего нет, добавляем **в кит** (минимально, §F7), не в F&B.

### 2.2 Маршрут фискализации: читаем, не изобретаем
Новый чистый модуль `src/lib/fiscal-route.ts` (поверх существующего `billing-router`): по `resolveOperatingMode` и `resolveSettlementPolicy` возвращает для чека один из маршрутов:

| Маршрут | Условие | Что делает F&B |
|---|---|---|
| `DIRECT` | settlement `LOCAL_CASHIER` и `!shouldFiscalizeOnParent` | оплата в F&B (наличные и карта на внешнем терминале, §F6), чек фискализируется через кит организации F&B |
| `VIA_HOTEL_HUB` | settlement `HOTEL_HUB` (`deferWalkInToHub`) | Чек уходит на ресепшн (`defer-to-hub`, уже есть). F&B не принимает ни наличные, ни карту. Оплачивает и (когда кит подключён) фискализирует кассир ресепшна в hotel-pms через кит родителя (§F6.H) |
| `HOTEL_FOLIO` | in-house | room charge, фискал при выезде (как сейчас) |
| `SKIPPED_PARENT` | `fiscalRouting=PARENT` и `settlementHub=SATELLITE_OWN` | как сегодня оплата закрывается без фискала, но чек получает статус и виден менеджеру (§F5) |

Маршрут **не хранится в F&B** и не настраивается в F&B. Менять его можно только в оркестраторе. UI F&B показывает текущий маршрут, режим только для чтения (плашка в админке и в шапке POS: «Kassa: birbaşa» / «Kassa: otel resepşni (Omnitech)»).

### 2.3 Оплата картой: режим «внешний терминал»
Карту проводят на автономном банковском терминале, без связи терминала с кассой (режим «внешний терминал с RRN»). **Кто принимает деньги, зависит от маршрута организации:**
- **`DIRECT`:** кассир F&B принимает карту в POS (§F6). Терминалы и касса — каталог кита организации F&B.
- **`VIA_HOTEL_HUB`:** только кассир ресепшна в hotel-pms (§F6.H). F&B кнопку «Kart» и приём денег не показывает. Терминалы и касса — каталог кита родителя.

Одинаковый сценарий в обоих местах:
1. Кассир выбирает «Kart», выбирает терминал из каталога кита той организации, чья это касса (`listDevicesForSatellite({kind:'BANK_POS'})` с её `organizationId`).
2. Вводит сумму, **RRN** (обязательно), последние 4 цифры и код авторизации (по желанию).
3. Сохраняется оплата с `entryMode=EXTERNAL`.
4. В фискализацию (через кит, когда он подключен) уходит тип оплаты «карта» и RRN. **`bankAuthorize` не вызывается.**

Своей таблицы терминалов у F&B **нет**. Устройства — строки `BANK_POS` в каталоге кита (оркестратор). Если каталог пуст, кассир всё равно вводит RRN и необязательную метку/TID терминала вручную; менеджер потом заводит устройства в оркестраторе.

Прямая интеграция терминала (ECR) — **будущий драйвер**. В этом этапе только каркас `BankTerminalDriver` в ките без реализации (§F7) и поле `entryMode=INTEGRATED`. Конкретный ECR-протокол банка не придумываем.

### 2.4 Один контракт API для веба и будущего app
- Каждый экран работает как клиентское SPA поверх REST `/api/*`. Данных, доступных только серверному компоненту Next, нет.
- Все вызовы из UI идут через один типизированный клиент `src/lib/api/`. Прямого `fetch` в компонентах нет.
- Схемы запросов и ответов в zod: `packages/era-contracts/src/fnb/*`. Из них `doc/openapi/fnb-pos-api-v1.yaml`.
- Авторизация: сервер принимает cookie и **`Authorization: Bearer <тот же токен>`**, чтобы app на Go работал без браузера. `TODO(verify)`: умеет ли `satellite-kit`. Если нет, добавь чтение Bearer в `fnbNestSession`, cookie не трогай.
- Каждая мутирующая операция принимает `clientOpId` (UUID v7). Повтор с тем же `clientOpId` даёт тот же результат: 200 и `duplicate: true`. На этом строятся офлайн-очередь веба и будущий outbox app.

---

## 3. Блоки работ

Делай по порядку. После каждого блока прогоняй gate (§5). Если блок упирается в данные, которых нет, делай интерфейс + mock + `TODO(verify)` и иди дальше.

### F0. Инвентаризация и контракт (до любого UI)
1. `doc/API-INVENTORY.md`: каждый контроллер `nest/native/controllers/*` с методом, путём, правом, телом, ответом и пометкой, кто из UI его вызывает. Отдельно мёртвые и дубли.
2. zod-схемы в `packages/era-contracts/src/fnb/` для всех эндпоинтов POS-потока: auth, outlets, halls/tables, menu, tickets/lines, payments, shifts, reports, kds, print, fiscal. `doc/openapi/fnb-pos-api-v1.yaml`.
3. Клиент `src/lib/api/`, на него переводятся `FloorPanel`, `OrdersPanel`, `PosShiftPanel`, `KdsPanel`, `MenuAdminPanel`, `TablesAdminPanel`, `SalesJournalPanel`. Поведение не меняем.
4. `clientOpId` и идемпотентность в мутирующих ticket-эндпоинтах. Таблица `FnbClientOp` (orgId, clientOpId unique, endpoint, responseJson, createdAt) с TTL-очисткой.
5. Bearer-авторизация (§2.4).
6. `doc/FISCAL-ROUTE.md`: короткая схема маршрутов из §2.2 с ссылками на ADR по имени файла и на места в коде.

### F1. Настройки F&B без `.env` (не фискальные)
1. Модель `FnbSetting` (organizationId, outletId?, key, valueJson, updatedAt, updatedBy). Уникальность (org, outlet, key). Аналог `system_config` в era-clinic, только по тенанту и точке.
2. `getFnbSetting(key, {org, outlet})`: точка → организация → default в коде.
3. Перенеси **только F&B-флаги**: `STOCK_CONSUMPTION_ENABLED` → `stock.consumptionEnabled`, `FB_POS_PMS_STUB` → `pms.stub`, `FB_NOTIFY_RECIPIENT` → `notify.recipient`. На переходный период env читается как fallback с warning. Удаление env — отдельная задача, дай список в отчёте.
4. **Фискальные и платёжные env не переносим** (`ERA_FISCAL_*`, `KKM_DRIVER`): это зона кита по ADR. Инфраструктурные секреты (`AUTH_JWT_SECRET`, сервисные токены, URL orchestrator) тоже не трогай.
5. Новые настройки F&B: `card.rrnPattern`, `card.requireLast4` (используются только в `DIRECT`), `service.chargePct` и т.п. Настройки `card.viaHotelPrepaid` **не добавляй**.
6. UI: `admin/settings` получает секции «Ödəniş və kassa» (маршрут §2.2 и устройства кита **только для чтения**, §F8), «Servis haqqı», «Çap», «Oflayn». Права: менеджер или админ точки.

### F2. Модель данных (одна create-only миграция `2026120xxxxxxx_fnb_stage1`)
По [ТЗ §11] плюс оплата:
- **Модификаторы:** `ModifierGroup`, `Modifier`, `MenuItemModifierGroup`, `TicketLineModifier`, `MenuItemPortion` (или порция как обязательная группа, выбери одно и обоснуй).
- `MenuItem.station` (default `MAIN`), `isFavorite`, `favoriteRank`.
- `TicketLine`: `seatNo`, `lineOp` (NONE/VOID/IKRAM/ZAY), `lineOpReasonId`, `lineOpBy`, `lineOpAt`, `priceOverrideBy`, `movedFromTicketId`, `clientOpId`.
- `Ticket`: `serviceAzn`, `servicePct`, `tipAzn`, `discountAzn`, `discountReasonId`, `crmCustomerId?`, `offlineNo`, `deviceId`, `mergedIntoTicketId`, `fiscalRoute` (снимок маршрута на момент закрытия), `fiscalStatus` (NONE / PENDING / DONE / FAILED / NOT_REQUIRED / NOT_CONFIGURED / SKIPPED_PARENT / DELEGATED_HOTEL), `fiscalReceiptId`, `fiscalQr`, `fiscalError?`.
- `PosTable`: `posX`, `posY`, `width`, `height`, `shape`, `rotation`.
- `Outlet`: `serviceChargePct`, `requireCovers`, `afterFireGoTo`, `showDishPhotos`, `autoLockSec`.
- `LineOpReason` (code, kind, label az/ru/en, requiresManager).
- **`TicketPayment`**: id, ticketId, method (CASH/CARD/TRANSFER/ROOM/LIMIT/IKRAM), amount, currency, fxRate, amountAzn, tipAzn, status (APPROVED/CANCELLED/REVERSED/REFUNDED), `entryMode` (`NONE` для не-карты, `EXTERNAL` для карты на отдельном терминале, `INTEGRATED` зарезервировано под будущий драйвер), `kitBankDeviceId?` (id строки `BANK_POS` в каталоге кита, если кассир выбрал устройство), `terminalLabel?`, `tid?`, `mid?`, `rrn?`, `authCode?`, `cardLast4?`, `cardBrand?`, `roomReservationId?`, `limitHolderId?`, `signatureUrl?`, `createdBy`, `clientOpId`, `createdAt`. `Ticket.paymentMethod`/`tenderRoute` продолжаем заполнять (основной метод) для совместимости. В маршруте `VIA_HOTEL_HUB` строк `TicketPayment` в F&B нет: деньги принимает отель.
- **Печать:** `Printer` (outletId, name, kind `BROWSER` | `AGENT` (зарезервировано), address, stations[], paperWidth 58/80), `PrintJob` (type, payload, printerId, status QUEUED/PRINTED/FAILED, attempts, clientOpId).
- `ShiftCardSettlement` (shiftId, kitBankDeviceId?, terminalLabel, ourTotalAzn, terminalTotalAzn, count, varianceAzn, slipPhotoUrl?, enteredBy, at). Нужна **только в `DIRECT`**. Итог банковского «gün sonu» вводится вручную по слипу. В via-hotel сверка карт — на ресепшне отеля, не в F&B.
- **Не создавай** моделей мостов, `PaymentIntent`, `FiscalJob`, `FnbCardTerminal` и собственных каталогов касс и терминалов: устройства живут в ките (оркестратор). В `DIRECT` это каталог организации F&B, в `VIA_HOTEL_HUB` — каталог родителя.

### F3. Зал и экран заказа (G1, G3, G4, G5, G6, G10, G13, G21; [ТЗ §5.2, §5.3, §5.5])
- «Zal» становится домашним экраном. Плитка стола показывает статус, сумму, ⏱ и официанта. Фильтры Bütün/Mənim/Açıq. Есть редактор схемы (drag, форма, поворот) в `admin/tables`.
- «Sifariş» в три колонки, счёт справа (28–30%), фиксированный подвал быстрой оплаты (G9).
- Ряд «Qonaq» (`seatNo`). Операции со столом: köçür (есть API), **birləşdir** (`POST /api/tickets/:id/merge`), **məhsulu köçür** (`POST /api/tickets/:id/lines/move`), смена официанта ⇄.
- Операции строки `POST /api/tickets/:id/lines/:lineId/op` {op: VOID|IKRAM|ZAY, reasonId, managerPin?}. PIN менеджера вводится поверх экрана, без выхода. Всё пишется в аудит (D14).
- UI для готовых API: курсы, «Marş», «Gözlət/İndi» (`fire-course`, `scheduledFireAt`).
- «★ Sürətli» и переключатель фото.
- Тач-требования [ТЗ §10] обязательны: кнопки ≥ 56 px, «Geri al» 5 с, long-press ≥ 450 мс.

### F4. Модификаторы и порции (G2; [ТЗ §5.4])
- Админка групп и модификаторов (min/max/required, цена-дельта), привязка к блюдам, импорт из Excel рядом с текущим.
- Карточка блюда в заказе. Модификаторы видны в счёте, в KDS, в кухонном тикете и в фискальной строке (имя + дельта; `TODO(verify)`: как e-kassa принимает модификаторы, отдельной строкой или в названии).
- В строке TicketLine сохраняется снапшот цен и имён.


### F5. Оплата и закрытие ([ТЗ §5.6]; G7, G8, G11, G12, G18)
- Новый поток вместо одного `pay`:
  - `POST /api/tickets/:id/payments` (наличные, перевод, лимит, ikram, room, валюта, **карта внешний терминал** §F6);
  - `DELETE /api/tickets/:id/payments/:pid` (только до закрытия);
  - `POST /api/tickets/:id/close` {print: bool}.
  - Старый `POST /api/tickets/:id/pay` остаётся обёрткой «одна оплата + close», hall mode не ломаем.
- Режимы раздела: Tam / Bərabər N / Qonaqlara görə / Məhsula görə / Məbləğ. «Ödənişi saxla» и «Böl və ödə» (есть `split`).
- Сервис: авто % из точки, можно снять с причиной. Чаевые: 5/10/15% или сумма, отдельная строка. Скидка суммой или % с причиной и PIN.
- Валюта по курсу из Finance (`TODO(verify)`: эндпоинт курса). Сдача всегда в AZN.
- **`close` ветвится по маршруту §2.2** (`fiscal-route.ts`), одним местом, без дублирования логики в контроллерах. **Неподключённый кит или касса не блокируют работу:** чек закрывается, стол освобождается, фискальный статус виден менеджеру, дофискализация — позже.
  - `DIRECT`: проверить, что сумма APPROVED-оплат ≥ итога; вызвать `saleForSatelliteRouted` (строки с модификаторами, НДС по строкам, tenders: наличные и карта с данными RRN). Устройства по каскаду кита (смена → default → единственное).
    - Успех → `fiscalStatus=DONE`, `fiscalReceiptId`, `fiscalQr`.
    - Нет устройств / драйвер не настроен / исход `recorded_no_device` или `LIVE_DEVICE_REQUIRED` → чек CLOSED, `fiscalStatus=NOT_CONFIGURED`. Не бросай ошибку, которая откатывает оплату.
    - Устройство есть, но ошибка или таймаут (≤ 15 с) → чек CLOSED, `fiscalStatus=PENDING` (или `FAILED`, если драйвер явно отказал). В шапке «Fiskal gözləyir (N)».
  - `VIA_HOTEL_HUB`: оплата в F&B запрещена; кнопка «Resepşnə göndər» (`defer-to-hub`). Закрытие по колбэку `settlement-confirmed`. Расширь колбэк (или поле рядом с `hubFiscalReceiptId`), чтобы в F&B попал фискальный статус отеля: `DELEGATED_HOTEL` + `DONE`/`PENDING`/`NOT_CONFIGURED`/`FAILED` и при наличии `hubFiscalReceiptId` / QR. Если отель оплатил, а касса ещё не подключена, чек в F&B всё равно CLOSED.
  - `HOTEL_FOLIO`: как сейчас (room charge), без фискала в F&B (`NOT_REQUIRED`).
  - `SKIPPED_PARENT`: поведение как сейчас, но `fiscalStatus=SKIPPED_PARENT` и чек попадает в список менеджера «Fiskalsız çeklər». Молча не закрываем.
- **Повтор фискализации** (`POST /api/tickets/:id/fiscal/retry`, PIN менеджера): для `DIRECT` — через кит организации F&B; для `VIA_HOTEL_HUB` повтор делает отель (F&B только показывает статус и, если есть API, просит отель повторить). Сначала `lastReceipt`/статус, и только потом `sale`. Идемпотентность кита лежит в памяти процесса и теряется после рестарта, поэтому слепой повтор может дать второй законный чек. `TODO(verify)`: можно ли у выбранного драйвера найти чек по `documentRef`.
- Room charge в POS не фискализируется ([doc/04] §4.3, ADR `era-fiscal-kkm-kit.md` §6). Ikram и лимит тоже без фискала, `TODO(verify у бухгалтера)`.
- «Bağlı çeklər»: повторная печать, смена способа оплаты (только у некарточных, с PIN менеджера, фискальный возврат + новая продажа через кит), возврат (§F6.5).
- Finance-события (`dispatchFbSaleCompleted`, stock consumption) остаются по тем же правилам, с разбивкой по tender-ам. Для `VIA_HOTEL_*` и hub они по-прежнему «молчат» (`departmentFinanceEventsSilenced`), это не менять.

### F6. Оплата картой: внешний терминал в F&B (DIRECT) и на ресепшне (hub)

Общая модель одна: автономный банковский терминал, кассир вводит RRN, кит фискализирует тип оплаты «карта» без `bankAuthorize`. Где это делается, зависит от маршрута §2.2. Своей таблицы терминалов у F&B **нет** (`FnbCardTerminal` не создавай).

1. **Устройства из кита.** Список терминалов: `listDevicesForSatellite({kind:'BANK_POS'})` с `organizationId` организации-кассы (в `DIRECT` — org F&B, в `VIA_HOTEL_HUB` — родитель). Каскад выбора: явный выбор кассира → default смены / регистра / точки / организации → единственное активное устройство. Если подходит несколько и нет default, кассир обязан выбрать (молча `list[0]` не берём, ADR `era-fiscal-kkm-kit.md` §3). Если каталог пуст, кассир всё равно вводит RRN и необязательную метку/TID вручную; устройства потом заводят в оркестраторе. `PosShift.bankTerminalId` в `DIRECT` может хранить id устройства кита.

2. **`DIRECT`: ввод оплаты картой в F&B.** Форма «Kart» только если маршрут `DIRECT`. Поля: терминал (чип из каталога), сумма (по умолчанию остаток, можно часть), **RRN** (обязательно), последние 4 цифры (по настройке `card.requireLast4`), код авторизации (по желанию), чаевые по карте (`TODO(verify)`: проходят ли через терминал одной суммой).
   - Валидация RRN: по `card.rrnPattern` (по умолчанию 12 символов `[0-9A-Z]`, ISO 8583 поле 37). `TODO(verify)`: сверить со слипом банка на пилоте.
   - RRN уникален по (org, терминал или TID, день). Дубль → предупреждение и PIN менеджера.
   - Подсказка: «Əvvəlcə terminalda ödənişi tamamlayın, sonra RRN daxil edin».
   - Создаётся `TicketPayment` (`entryMode=EXTERNAL`, `status=APPROVED`, `kitBankDeviceId?`). На этом шаге кит **не** вызывается.

3. **`VIA_HOTEL_HUB`: в F&B оплаты нет.** Кнопки «Ödə» / «Kart» не принимают деньги; единственное действие — «Resepşnə göndər».

4. **F6.H. Ресепшн отеля (`era-hotel-pms`) — обязательный минимум.** Проверено 02.12.2026: `POST /api/settlement/pending/:id/pay` (и basket pay) принимают только `{paymentMethod: CASH|CARD, amount?}`. RRN, последние 4 цифры и выбор терминала **отсутствуют**. `payPendingCharge` для CARD передаёт в `fiscalizeForSatellite` `bankTerminalId` смены отеля и может вызвать синтетический `bankAuthorize`. Сделай минимально:
   - Тело pay: `bankTerminalId?`, `rrn` (обязателен при CARD), `authCode?`, `cardLast4?`, `terminalLabel?` (если устройства в каталоге нет).
   - UI Front Cash при оплате pending (и, если тот же экран, basket) картой: выбор `BANK_POS` из каталога кита организации отеля, ввод RRN / последних 4. Подсказка та же, что в F&B.
   - `payPendingCharge` вызывает `saleForSatellite` / `fiscalizeForSatellite` с `Tender.external` (после §F7), **без** `bankAuthorize`. Тип оплаты «карта», RRN уходит в кит.
   - Если кит или касса не подключены, pending всё равно становится PAID, фискальный статус `NOT_CONFIGURED` или `PENDING` сохраняется на pending и уходит в колбэк `settlement-confirmed` в F&B. Не бросай `LIVE_DEVICE_REQUIRED` так, чтобы откатилась оплата.
   - Повтор фискализации pending (PIN) по тем же правилам, что §F5 (`lastReceipt` сначала).
   - Остальную логику hub, секреты (`POS_BRIDGE_SECRET`) и folio/room-charge не раздувай. Другие card-pay в hotel-pms (долг гостя, депозит) в этот этап не входят, только отметь `TODO(verify)` если делят UI.

5. **Отмена и возврат карты.** Деньги возвращает кассир на самом терминале. В POS (`DIRECT`) или на ресепшне (hub):
   - «Ləğv et / Qaytar» создаёт запись `status=REVERSED|REFUNDED` с обязательным новым RRN возврата и PIN (право `CARD_REFUND`);
   - фискальный возврат или аннулирование — через кит (`refundForSatelliteRouted` / `voidForSatelliteRouted`) организации-кассы. В hub это делает отель; F&B только показывает статус.

6. **Права:** новое `CARD_REFUND` и `PAYMENT_OVERRIDE` (дубль RRN, ручные исправления). В F&B — `permissions.ts` и `ensure-system-fnb-roles.ts`. В hotel-pms — существующее `FOLIO_PAYMENT` плюс те же смыслы, если своих кодов нет: не оставляй возврат карты без PIN.

7. **Нельзя подделывать одобрение:** ни F&B, ни hotel-pms не вызывают `bankAuthorize` для `entryMode=EXTERNAL`. Тест обязателен.

### F7. Минимальные доработки кита `packages/era-fiscal` (только контракт и каркас)
Все правки внутри кита, обратно совместимы. Вендорский код остаётся в драйверах кита, F&B его не видит.
1. **Внешняя оплата картой в `Tender`.** В `types.ts` добавь опциональный `Tender.external?: { rrn: string; authCode?: string; last4?: string; terminalLabel?: string; tid?: string; mid?: string; bank?: string }`. В `facade.ts` `saleForSatellite`: если у карточного tender есть `external`, **не** резолвить банковский терминал и **не** вызывать `bankAuthorize`; в `SaleResult.bankAuthRef` положить `external.rrn`.
2. **Передача RRN на кассу.** `drivers/omnitech.ts` и остальные HTTP-драйверы передают `external.rrn` в запросе продажи только в тех полях, которые известны из кода или документации вендора. Иначе `TODO(verify: поле RRN у Omnitech API v2)`. `mock` сохраняет RRN в чеке (для тестов). Это требование налоговой: RRN карточной транзакции попадает в чек и в ДВС (источники в §8).
3. **Каркас будущего драйвера терминала.** Новый файл `src/bank-terminal.ts`: только типы `BankTerminalDriver` (`sale`, `reversal`, `refund`, `lastTransaction`, `settlement`, `status`, `capabilities`) и реестр `resolveBankTerminalDriver(providerId)`, который кидает `FiscalError(NOT_IMPLEMENTED)`. Без единого рабочего драйвера. Комментарий: «future ECR driver (bank-specific protocol, per bank documentation)».
4. **Охрана live-режима.** Синтетический `bankAuthorize` из `partial.ts` и `mock.ts` при `ERA_FISCAL_LIVE=true` кидает `FiscalError(NOT_IMPLEMENTED)`. Существующие тесты кита проходят.
5. Тесты кита: карта с `external` не вызывает `bankAuthorize`; `bankAuthRef = rrn`; RRN попадает в mock-чек; live + синтетика запрещены; без `external` поведение прежнее.
6. `satellite-kit` не меняй, кроме типов-реэкспортов, если нужны.

### F8. Админка и статусы фискала в F&B (только отображение, без своих драйверов)
- `admin/settings` → «Ödəniş və kassa»: маршрут из §2.2 (read-only, откуда прочитан, ссылка на ADR `unified-settlement-hub.md` и `org-operating-mode.md`) и список касс и терминалов кита организации-кассы (`GET /api/fiscal/devices`, для hub — устройства родителя), read-only, пометка «idarə olunur orkestratorda». CRUD устройств и привязки `FnbCardTerminal` в F&B **нет**.
- Индикатор в шапке POS: маршрут («Kassa: birbaşa» / «Kassa: otel resepşni»), «Fiskal gözləyir (N)» / «Fiskal qoşulmayıb (N)» / при via-hotel «Resepşndə gözləyir (N)». Статус кассы показывается, только если драйвер отдаёт `status()` через кит; иначе индикатор скрыт.
- Экран менеджера «Fiskal vəziyyət»: чеки со статусами PENDING, NOT_CONFIGURED, FAILED, SKIPPED_PARENT, DELEGATED_HOTEL, действия: повтор (§F5, PIN, в `DIRECT`), «пробито вручную на кассе» с номером фискального чека (PIN, в аудит). В hub повтор на стороне отеля.
- Экраны только читают кит и оркестратор, ничего про кассы у себя не сохраняют.

### F9. Кухня и печать (G19, G20; [ТЗ §5.8])
- Станции (`MenuItem.station`), KDS-карточки с таймерами и SLA-цветами, курсы, «Hazır» → уведомление официанту (экран «Garson»). Исправь тенантную фильтрацию KDS (§1.3).
- Маршрутизация печати по станциям: кухонный тикет, marş-тикет, пречек, чек, X/Z. Очередь `PrintJob` с повтором, статус «Çap olundu / Çap olunmadı», ручной повтор.
- Этап 1: печать через браузер (`window.print`, шаблон 58/80 мм, кириллица и az-латиница ə ğ ı ö ş ü ç). Сервер в облаке не достанет сетевой принтер в LAN, поэтому прямая печать на ESC/POS и USB-принтер переезжает в **этап 2** (приложение). Модель `Printer.kind=AGENT` зарезервирована.

### F10. Офлайн веба и live-обновления (G23, G24; [ТЗ §8])
- PWA: Service Worker кэширует оболочку и ассеты.
- IndexedDB-кэш справочников: меню, модификаторы, цены, стоп-лист, столы, причины, способы оплаты, терминалы F&B, параметры точки. Версия и дельты.
- Журнал операций: open, addLine, lineOp, move, merge, payments (в `DIRECT`: наличные и **карта EXTERNAL с RRN**), close, print, defer-to-hub. Replay через `clientOpId`.
- Офлайн-номер чека `T<device>-NNNN`.
- Правила [ТЗ §8 п.6–9]: Z офлайн в вебе запрещён, X с пометкой. Карта офлайн возможна всегда (RRN вводится вручную). Фискализация и hub требуют сервера: чек закрывается с `fiscalStatus=PENDING` (direct) или ждёт отправки на ресепшн (via-hotel) и уходит после появления сети.
- Индикатор ●Online / ●Offline (N) / ●Sinxron…, касание открывает список операций.
- SSE `GET /api/stream/outlet/:id`: столы, стоп-лист, KDS, версии справочников, статусы фискала. Вместо перезагрузки страницы.

### F11. Смена, X/Z и сверка карт
- Открытие смены в `DIRECT`: ККМ и при необходимости банковский терминал по каскаду кита организации F&B (как сейчас). Для `VIA_HOTEL_HUB` и `SKIPPED_PARENT` своя ККМ **не требуется**: поправь `shifts_open.ts`, чтобы `assertLiveFiscalReady` не блокировал отдел с `fiscalRouting=PARENT` (§1.4 п.4; `TODO(verify)` на реальном коде).
- X: операционный отчёт F&B; для `DIRECT` плюс `xReport` кита, если драйвер его поддерживает.
- Z:
  1. Блок при открытых чеках (есть) и при чеках, ждущих ресепшн. Чеки `PENDING` / `NOT_CONFIGURED` **не блокируют** Z без override: они уже закрыты и видны в «Fiskal vəziyyət». Override менеджера с причиной — только если продуктово нужно добить фискал в тот же день (`TODO(verify)` с бухгалтером, по умолчанию не блокируем).
  2. **Сверка карт вручную** только в `DIRECT`: по каждому терминалу кассир вводит итог банковского «gün sonu» со слипа → `ShiftCardSettlement`, расхождение крупно. В via-hotel сверка — на смене ресепшна, не в F&B.
  3. Для `DIRECT` вызов `zReport` кита, если драйвер требует и касса подключена; если `NOT_CONFIGURED`, Z всё равно проходит.
  4. Отчёт с разбивкой по tender-ам, терминалам, чаевым, сервису, ikram, zay и void (в hub денежная разбивка по картам будет на стороне отеля).
- Ночной аудит отеля блокируется открытой сменой F&B, как сейчас ([doc/04] §4.2).

### F12. Остальное из ТЗ для «полного веба» (P1)
- G14 CRM-гость (поиск по телефону в `era-crm`; если API нет, интерфейс + `TODO(verify)`).
- G15 подпись гостя (canvas) в room charge и лимите.
- G30 предупреждения «нет recipe SKU / revenue code» у блюда (данные уже в MenuItem).
- G29 вход в POS = отметка `labor_clock`.
- Мобильный POS официанта [ТЗ §5.10]: те же экраны, адаптив.
- Доставка и навынос [ТЗ §5.11] на новом потоке оплаты.
- G16, G17, G22 (P2) **не делаем**, только оставляем места в модели.

### F13. i18n и глоссарий
- Все новые строки в az/ru/en, термины по [ТЗ §9]. Проверочный скрипт: ключи совпадают во всех трёх файлах, нет пустых.
- Тексты статусов карты и кассы на az, короткие и понятные кассиру: «Kartı terminala yaxınlaşdırın», «Ödəniş təsdiqləndi», «Rədd edildi: <səbəb>», «Nəticə məlum deyil», «Fiskal çek gözləyir», «Kassa ilə əlaqə yoxdur».

---


---

## 4. Чего не делать
- Не делать Wails-приложение F&B (этап 2). Не трогать `apps/era-lab-connector`.
- **Не строить свой мост, агент или драйвер к кассе Omnitech, NBA, CasPos и к терминалам банков.** Не импортировать их клиентов в F&B. Всё через кит.
- Не заводить в F&B собственный каталог касс и фискальных устройств, не хранить URL, токены и секреты касс.
- Не переносить `ERA_FISCAL_*`, `KKM_DRIVER` в `FnbSetting`.
- Не менять маршрут фискализации из F&B: он читается из оркестратора.
- Не регистрировать наш POS как «proqram kassası» и не формировать фискальный ID сами.
- Не хранить PAN, CVV, PIN. Не вызывать `bankAuthorize` для карты на внешнем терминале.
- Не придумывать поля API касс и ECR-протоколы банков.
- **Не делать предоплату картой в F&B при hub** (бывший F6.4 / `viaHotelPrepaid`): при `VIA_HOTEL_HUB` гость платит на ресепшне. Черновик ADR `fb-external-card-via-hotel` **не писать**. Это «позже», только если появится отдельное решение.
- Не зашивать в код и тексты UI конкретного клиента или банк. Не удалять старые поля и эндпоинты. Не применять миграции. Не коммитить.

---

## 5. Gates
После каждого блока и в конце:
- `npx prisma validate` (era-fnb-pos). Миграция есть, не применена.
- `npx tsc --noEmit -p tsconfig.json` и `-p tsconfig.nest.json` (era-fnb-pos), `tsc --noEmit` в `packages/era-contracts` и `packages/era-fiscal`; для правок hotel-pms (§F6.H) — `tsc --noEmit` там тоже.
- Jest точечно, `--runInBand`:
  - идемпотентность `clientOpId`;
  - расчёт итогов (сервис, чаевые, скидка, модификаторы, split);
  - `fiscal-route`: все четыре маршрута §2.2 на моках оркестратора (STANDALONE, DEPARTMENT+OWN, DEPARTMENT+PARENT+hub, DEPARTMENT+PARENT+SATELLITE_OWN, in-house → HOTEL_FOLIO);
  - `close` по каждому маршруту (DIRECT + кит ok → DONE; DIRECT + нет кассы → NOT_CONFIGURED и чек CLOSED; DIRECT + ошибка кассы → PENDING и чек CLOSED; VIA_HOTEL_HUB → `pay` отказывает, `defer-to-hub` работает; SKIPPED_PARENT → статус и запись в списке менеджера);
  - карта EXTERNAL в DIRECT: валидация RRN, дубль → PIN, выбор терминала из каталога кита, `bankAuthorize` не вызывается;
  - hotel-pms §F6.H: CARD без RRN → 400; CARD с RRN → pending PAID, в кит уходит tender.external, `bankAuthorize` нет; пустой каталог / неподключённая касса → PAID + NOT_CONFIGURED, колбэк в F&B;
  - возврат карты с `CARD_REFUND` и PIN;
  - FiscalStatus PENDING / NOT_CONFIGURED → retry сначала проверяет `lastReceipt`;
  - room charge без фискала;
  - Z: открытые чеки блокируют; PENDING/NOT_CONFIGURED по умолчанию не блокируют; сверка карт только в DIRECT;
  - `shifts_open` для via-hotel без ККМ при live;
  - merge, lines/move, lineOp с причиной;
  - i18n-скрипт (ключи az/ru/en совпадают, нет пустых);
  - кит: тесты §F7.5.
- Существующие тесты `__tests__` (F&B) и `packages/era-fiscal/src/__tests__` проходят.

---

## 6. UAT (создай `era-fnb-pos/doc/UAT-FNB-STAGE1.md`, коротко, по-русски)

Оба режима равноправны. Прогони каждый на своей тестовой организации (настройки только в оркестраторе). Пример via-hotel «как у пилота Nafta»: DEPARTMENT + `fiscalRouting=PARENT` + `settlementHub=HOTEL_FRONT_CASH`, касса и терминалы в каталоге родителя; пример DIRECT: STANDALONE или DEPARTMENT + `fiscalRouting=OWN`, касса и терминалы в каталоге самой организации F&B.

1. Зал: схема, фильтры, плитки с суммой и временем. Открыть стол, указать гостей.
2. Заказ: блюдо с модификаторами и порцией, номер гостя, курс 2, «Marş». На KDS станции и таймеры.
3. Ləğv, İkram, Zay с причиной и PIN. Отчёт «Qeyri-adi əməliyyatlar».
4. Объединить два стола, перенести 2 позиции.
5. **Админка F&B:** в «Ödəniş və kassa» виден маршрут текущей организации (read-only) и список касс и терминалов кита организации-кассы. Завести устройство из F&B нельзя.
6. **DIRECT (тестовая организация STANDALONE или OWN, касса mock):** 2 гостя поровну, один наличными, второй картой: выбор терминала из каталога кита, RRN, сумма → фискальный чек (mock) с типом «карта» и RRN, fiscalId и QR в журнале.
7. **VIA_HOTEL_HUB (тестовый отдел PARENT + hub):** «Ödə» / «Kart» в F&B деньги не принимают, «Resepşnə göndər» создаёт pending в отеле. На ресепшне кассир платит картой: выбирает терминал родителя, вводит RRN и последние 4 → pending PAID, в F&B чек CLOSED, статус DELEGATED_HOTEL, видны RRN и фискальный результат (или его отсутствие).
8. Дубль RRN → предупреждение и PIN. Неверный формат RRN → ошибка. (И в DIRECT, и на ресепшне.)
9. **Касса не подключена:** в DIRECT чек закрывается с `NOT_CONFIGURED`, стол свободен, запись в «Fiskal vəziyyət». На ресепшне pending закрывается как PAID с тем же статусом, колбэк доходит до F&B. Потом (mock-касса появилась) повтор менеджером с PIN, второго фискального чека нет.
10. Отказ кита (mock падает при настроенном устройстве) → чек или pending закрыт с `PENDING` / `FAILED` → повтор с PIN, второго чека нет.
11. Тестовый отдел `PARENT` + `SATELLITE_OWN`: чек закрылся, попал в «Fiskalsız çeklər».
12. Сервис 10% авто, чаевые 10%, скидка суммой с причиной. В DIRECT видно в X F&B.
13. Room charge: без фискала, в PMS ушёл. Ikram, лимит.
14. Возврат карты: запись с RRN возврата и PIN, фискальный возврат через кит (mock) — в DIRECT в F&B, в hub на ресепшне.
15. Z в DIRECT: блок при открытом чеке; `PENDING`/`NOT_CONFIGURED` по умолчанию не блокируют; сверка карт вручную, расхождение видно. Смена на отделе via-hotel открывается без своей ККМ.
16. Офлайн веба 30 минут: заказы; в DIRECT — наличные и карта с RRN; в hub — defer уходит после появления сети. Онлайн → синхрон без дублей.
17. Языки az/ru/en на всех новых экранах. В текстах нет названия конкретного клиента.

---

## 7. Результат (что вернуть)
- По-русски по блокам F0–F13: что сделано (файлы), `TODO(verify)` (общий список), что отложено.
- «Расхождения» с §1 и §1.4.
- Список env, переведённых на `FnbSetting`, и env, которые оставлены по ADR.
- Что изменено в ките (§F7) и в hotel-pms (§F6.H).
- Вывод gates.
- `doc/API-INVENTORY.md`, `doc/FISCAL-ROUTE.md`, `doc/openapi/fnb-pos-api-v1.yaml`, `doc/UAT-FNB-STAGE1.md`.
- Что этап 2 (Wails app) сможет взять как есть: контракт API, клиент `src/lib/api/`, офлайн-модель, тот же маршрутизатор оркестратора.

### Заметка для этапа 2 (приложение Wails, не делать сейчас)
- App ходит в тот же API по Bearer. Фискализация остаётся через кит и ту же маршрутизацию оркестратора, приложение кассу напрямую не трогает, пока кит не получит локальный транспорт.
- В приложении можно добавить **локальный агент для печати и ESC/POS**, а позже драйвер ECR терминала банка (интерфейс `BankTerminalDriver` из §F7 готов). Для этого нужна документация банка и тестовый терминал.
- Если кит достаёт до кассы только по LAN (`endpoint` вида IP:порт), проверить на пилоте, как это устроено (прокси, VPN или локальный агент): без этого офлайн-фискал на app невозможен. `TODO(verify)`.
- Версия 1 этого промпта с проектом Go-моста (relay, ECR-каркас, ESC/POS) лежит рядом: `docs/era-fnb-web-stage1-cursor-prompt.v1-bridge.md`. Это только материал для этапа 2, в этапе 1 не использовать.

---

## 8. Источники
**ADR (внутри репозитория, `docs/adr/`):** `era-fiscal-kkm-kit.md`, `unified-settlement-hub.md`, `org-operating-mode.md`, `fb-mixed-settlement-routing.md`.
**Код:** `packages/era-fiscal/src/{facade,types,drivers/omnitech,drivers/partial}.ts`, `packages/satellite-kit/src/integration/{satellite-fiscal,operating-mode,fiscal-device-hydrate}.ts`, `era-orchestrator/apps/api/src/subscription/settlement-policy.util.ts`, `era-orchestrator/apps/api/src/admin/org-operating-mode.service.ts`, `era-fnb-pos/src/lib/billing-router*.ts`, `era-fnb-pos/nest/native/controllers/{tickets__id_pay,tickets__id_defer-to-hub,shifts_open}.ts`, `era-hotel-pms/src/lib/services/settlement-hub.service.ts`.
**Внешние (налоги и практика):**
- ДВС, буклет «Onlayn kassanın tətbiqi», 2026. Общепит рассчитывается через e-kassa, фискальный ID ставит касса, санкции 1000/3000/6000 AZN: https://taxes.gov.az/uploads/2026/buklet/1_14.pdf
- ДВС, буклет по ƏDV 2026. Безнал общепита для льготы должен идти через POS-терминал, интегрированный с ККМ: https://www.taxes.gov.az/uploads/2026/buklet/1_18.pdf
- Dishment (10.2026). RRN транзакции в чеке NKA передаётся в ДВС: https://dishment.com/en/blog/nka-cash-register-vs-restaurant-pos
- Clopos: NBA с «Bank yoxdur» требует RRN при оплате картой: https://az.help.clopos.com/az/article/nba-smart-kassa-inteqrasiyasi-fiskal-1jl1r9j/
- Clopos: Omnitech (API v2, IP:8989): https://az.help.clopos.com/az/article/omnitech-smart-kassasinin-cloposa-inteqrasiyasi-1dnfk2o/
- Мой Кассир × Omnitech: банковский терминал автономно или интегрированный: https://help.moykassir.ru/integration-omnitech-az/
