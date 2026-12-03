# ERA F&B. Этап 1: полный веб, API-контракт под будущее приложение, оплата картой через внешний терминал, фискализация через общий кит

Версия 4 (02.12.2026, Asia/Baku). Заменяет версию 3. Версия 3 лежит рядом: `docs/era-fnb-web-stage1-cursor-prompt.v3.md`. После ответов и фото реальных чеков (t128u) F&B **по-прежнему не строит свой мост и свой драйвер кассы**. Всё про кассу идёт через существующий кит `@era/fiscal`. Маршрут фискализации и оплаты **не зашивай под конкретного клиента**: оба режима (DIRECT и VIA_HOTEL_HUB) равноправны и выбираются настройкой организации в оркестраторе.

**Главная поправка к v3.** Касса на ресепшне **пробивает фискальный чек на каждую оплату**: и наличные (`Nağd`), и карту (`Nağdsız`). Предположение v3, что карту в кассу не вводят и гость остаётся без чека кассы, **неверно — удали его из кода, текстов, UAT и комментариев**. В `VIA_HOTEL_HUB` ресепшн фискализирует расчёт через кит (tender cash или cashless), а `fiscalId` / номер чека / QR возвращаются на счёт F&B и видны в списке закрытых чеков.

Рабочая папка: `D:\My Projects\era-ecosystem\era-fnb-pos` (Next 15 + Nest 11 + Prisma 6, `messages/{az,ru,en}.json`).
Общие пакеты: `packages/era-fiscal` (кит), `packages/satellite-kit` (маршрутизация), `packages/era-contracts`.
ТЗ: `docs/era-fnb-pos-uiux-spec.md` v1.6. Ниже это **[ТЗ §N]**, gap-таблица там же в §7 (G1–G30).
Анализ Elektraweb: `docs/elektraweb-pos-uiux-analysis.md`.

**ADR, на которые опираемся (читай перед работой, `docs/adr/`):**
- `era-fiscal-kkm-kit.md`: единый кит, N касс и N банковских терминалов на организацию, каскад выбора устройств, настройки кита хранятся на организации (оркестратор), не в env. Смешанные tender-ы (CASH и/или CARD) в одном `sale`. `refund` / `void` привязаны к исходному `receiptId` / `documentRef`. Room charge в POS не фискализируется (фискал при выезде).
- `unified-settlement-hub.md`: политика оркестратора `settlementHub` и отложенный расчёт walk-in на ресепшн отеля.
- `org-operating-mode.md`: `operatingMode`, `parentOrgId`, `fiscalRouting` (OWN | PARENT), `revenueRouting`.
- `fb-mixed-settlement-routing.md`: билет in-house против walk-in (частично заменён hub-ADR, когда hub включён).
Если код этого промпта или ТЗ расходится с ADR, **следуй ADR** и отметь расхождение в отчёте.

Решение Чингиза (02.12.2026):
1. Сначала полностью доводим **веб-версию F&B**: все функции и API.
2. Потом на её основе делаем Windows-приложение F&B тем же стеком, что ERA Lab Connector (Go + Wails v3, React, portable exe, трей, офлайн-очередь, вход orgNo + login + пароль, конфиг устройств на сервере по тенанту, обновление по кнопке оператора).
3. F&B работает на терминале. **В обеих версиях (веб и app) должна быть оплата банковской картой.**

Как выбирается маршрут (оркестратор, не зашито под клиента; уточнения t122u / t123u / t128u):
- Оба режима равноправны и читаются из настроек организации: `operatingMode`, `fiscalRouting`, `parentOrgId`, `settlementHub` / `deferWalkInToHub` (§2.2). В коде и UI **не упоминай конкретного клиента, конкретный банк и не делай для него отдельных веток**. Подписи терминалов и провайдер кассы берутся из каталога кита.
- **DIRECT** (STANDALONE или DEPARTMENT + `fiscalRouting=OWN`): F&B сам принимает оплату. Терминалы и касса — в каталоге кита **этой** организации. Карта — внешний терминал (§F6); фискализация через кит с tender `CASH` и/или `CARD` (cashless). Поля RRN/auth **необязательны и по умолчанию скрыты** (§2.3, §F1).
- **VIA_HOTEL_HUB** (DEPARTMENT + `fiscalRouting=PARENT` + `settlementHub=HOTEL_FRONT_CASH`): деньги принимает только ресепшн отеля. F&B печатает адисьон и отправляет гостя платить через `defer-to-hub`, сам не принимает ни наличные, ни карту. Касса и банковские терминалы — каталог кита **родителя**. Ресепшн принимает оплату (нал, карта, смешанная), пробивает фискальный чек через кит (tender `Nağd` / `Nağdsız`) и возвращает на счёт F&B платежные строки, `fiscalId`, номер чека и QR. Сверка дня (gün sonu) делается **в F&B** (§F11), даже если деньги принял ресепшн.
- Если кит или касса ещё не подключены, работа не останавливается: чек или pending закрываются со статусом фискала `PENDING` или `NOT_CONFIGURED`, менеджер видит их и дофискализирует позже (§F5, §F6.H).
- Пример одной конфигурации (только для UAT, не особый режим продукта): F&B и клиника — департаменты родителя, маршрут via-hotel; касса на ресепшене; карта — отдельные банковские терминалы, числятся за родителем. На каждой оплате (нал и карта) ресепшн пробивает фискальный чек: tender нал или безнал, в чеке Fiscal ID, номер, QR. Гостю — слип банковского терминала (если карта; один подписанный в бухгалтерию, второй гостю) и фискальный чек кассы. F&B видит Fiscal ID в списке закрытых чеков (раньше бумажный чек кассы пришивали к адисьону). Связь кит → касса может быть ещё не налажена — тогда `NOT_CONFIGURED`, работу не блокируем.

Этот промпт только про этап 1. Приложение Wails здесь **не делаем**.

### Что изменилось в v4 относительно v3
- Касса фискализирует **и нал, и карту**. В hub колбэк обязан вернуть `fiscalId` / номер / QR на закрытый счёт F&B.
- RRN, код авторизации и любые поля со слипа **необязательны, по умолчанию скрыты**, ни одно из них не блокирует оплату. Номера карт (включая последние 4) **не собираем и не храним**.
- На одном счёте нужны смешанная оплата (нал+карта и другие комбинации) и две оплаты картой (два прохода терминала).
- Возврат на ресепшне, в том числе карточную оплату можно вернуть наличными; привязка к исходной оплате и к исходному фискальному чеку.
- Перевод уже оплаченного/закрытого счёта на номер и смена типа оплаты после закрытия: с правом роли, PIN, аудитом и правильными фискальными последствиями (возвратный чек исходной продажи + дальше по маршруту).
- Сверка gün sonu — экран и печатная форма в F&B при **обоих** маршрутах (не только DIRECT): разбивка как в X-отчёте и кассовый лист с полями свидетелей и подписей.
- Открытые вопросы бухгалтерии/ресепшна (§2.5) этап 1 **не блокируют**: под каждый ответ сразу закладывается переключатель, без переделки модели.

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
- **Не выдумывай протоколы и API.** Где нет документации (поле RRN у API кассы, ECR конкретного банка, связь терминал↔касса), ставь `TODO(verify: …)`, в отчёте собери список.
- **Не подделывай одобрение карты.** Сейчас `PartialFiscalDriver.bankAuthorize` (`packages/era-fiscal/src/drivers/partial.ts`) и `mock` возвращают синтетический `authRef`, а `saleForSatellite` в `facade.ts` вызывает его для карты. Для карты с внешним терминалом он **не вызывается вообще** (§F6). В live-режиме синтетика запрещена.
- **PAN, CVV, трек-данные, PIN и любые номера карт (включая последние 4) не собираем, не храним и не логируем.** Даже если позже включат поля банковской ссылки, туда входят только RRN / код авторизации / TID / метка терминала — не цифры карты.
- Существующее остаётся рабочим: hall mode, буфет, лимиты, ikram, room charge, defer-to-hub, меню дня, cedvel, PIN-табель, доставка, бронь, QR-меню, импорт, X/Z, журнал. Старые эндпоинты не ломаем, новые добавляем рядом.

---

## 1. Факты из кода и ADR (проверено 02.12.2026, на них опираемся)

### 1.1 Как реально устроен маршрут фискализации
Единого переключателя «direct | via-hotel» в коде нет. Он складывается из настроек организации в оркестраторе (читаются через `GET /v1/subscription/me`, `@era/satellite-kit` `operating-mode.ts`):

| Что настроено в оркестраторе | Что делает F&B сегодня | Кто выдаёт фискальный чек |
|---|---|---|
| `STANDALONE` или `DEPARTMENT` + `fiscalRouting=OWN` (`settlementHub=SATELLITE_OWN`) | **direct**: `POST /api/tickets/:id/pay` → `saleForSatelliteRouted` → кит → касса, привязанная к смене F&B (`PosShift.fiscalDeviceId`, `bankTerminalId`) | касса организации F&B |
| `DEPARTMENT` + `fiscalRouting=PARENT` + `settlementHub=HOTEL_FRONT_CASH` (по умолчанию для такого отдела; `deferWalkInToHub=true`) | **via-hotel (hub)**: walk-in чек оплатить в F&B нельзя (`pay` → 400 «send to reception»). `POST /api/tickets/:id/defer-to-hub` создаёт `SettlementPendingCharge` в hotel-pms, оплачивает и фискализирует кассир ресепшна через тот же кит (`payPendingCharge` → `fiscalizeForSatellite`, устройства из смены отеля). Закрытие чека в F&B по колбэку `integration/settlement-confirmed` | касса родителя (кит отеля), tender нал или безнал |
| `DEPARTMENT` + `fiscalRouting=PARENT` + `settlementHub=SATELLITE_OWN` | `pay` разрешён, но `saleForSatelliteRouted` возвращает `skipped: parent_fiscal`, чек **закрывается без фискального документа** и никуда не передаётся | никто (**дыра**, см. §1.4) |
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
3. В hub-режиме по ADR оплачивает **ресепшн** на устройствах родителя. F&B карту не принимает. В `hotel-pms` оплата pending (`POST /api/settlement/pending/:id/pay`) принимает только `{paymentMethod: CASH|CARD, amount?}`: **нет смешанных tender-ов, нет возврата `fiscalId` в колбэк, нет полей банковской ссылки**. `payPendingCharge` вызывает `fiscalizeForSatellite` и для CARD передаёт `bankTerminalId` смены, что в живом ките может дернуть синтетический `bankAuthorize`. Закрывается §F6.H: кассир ресепшна выбирает tender нал и/или безнал (и при необходимости терминал родителя), фискализирует через кит **без** `bankAuthorize`, колбэк отдаёт в F&B платежные строки и фискальный документ. Поля RRN не обязательны (§2.3).
4. `shifts_open.ts`: при `ERA_FISCAL_LIVE=true` F&B-отдел с `fiscalRouting=PARENT` не сможет открыть смену, потому что своей ККМ у него нет. Исправь так, чтобы при маршруте via-hotel ККМ не требовалась (§F11). `TODO(verify)`: так ли это на самом деле.
5. `admin_integration-settings.ts` берёт провайдера из env `ERA_FISCAL_PROVIDER`, если устройств нет. ADR кита §5 это не одобряет для SHARED. Не расширяй, только покажи в отчёте.
6. Кит или касса могут быть ещё не подключены. `sale` / `fiscalizeForSatellite` не должны ронять оплату: чек или pending закрываются, фискальный статус `NOT_CONFIGURED` (нет устройств / драйвер не настроен) или `PENDING` (устройство есть, но касса недоступна), повтор позже (§F5, §F6.H). При `ERA_FISCAL_LIVE=true` и пустом каталоге сегодня кидается `LIVE_DEVICE_REQUIRED` — это блокирует закрытие. Исправь поведение оплаты так, чтобы живой режим не останавливал закрытие чека или pending, а ставил статус и очередь. Открытие смены via-hotel по-прежнему не требует своей ККМ (§F11).

### 1.5 Операционный поток, подтверждённый по фото и ответам (t128u)
Это практика пилотного объекта, не отдельная ветка продукта. В системе тот же поток должен работать на любых org с маршрутом `VIA_HOTEL_HUB` (и симметрично в `DIRECT`, только кассир — в F&B).

1. Официант закрывает адисьон (печать: Masa, Garson, Çek, Kişi, Çek No, позиции, Toplam AZN, KDV 18% matrah/kdv, поля Oda No / Misafir Adı / İmza, время «Çek Kapandı») и отдаёт его гостю.
2. Гость несёт адисьон на ресепшн. Склейка «этот банковский/кассовый чек = этот счёт» сейчас — по бумажному адисьону в руках; в нашей системе ресепшн видит pending из hub и оплачивает его, фискальный чек привязывается автоматически.
3. Ресепшн принимает карту на автономном банковском терминале (подписанный слип — в бухгалтерию, второй — гостю) или наличные. Затем касса печатает фискальный чек: нал (`Nağd`) или безнал (`Nağdsız`). В чеке кассы есть номер, Fiscal ID, номер NMQ, QR e-kassa, кассир, касса, объект. В текущей программе Fiscal ID попадает в колонку закрытых чеков (там она подписана как «Adisyon No»).
4. F&B забирает фискальный чек кассы и пришивает его к адисьону. В нашей системе бумажную подшивку заменяет автопривязка `fiscalId` / номера / QR; опционально можно прикрепить скан/фото чека к счёту (переходный режим, пока кит не подключён).
5. Списание на номер: гость подписывает только адисьон (отдельного бланка нет); бумага уходит в ту же дневную пачку. В конце дня F&B отдаёт на ресепшн список «номер комнаты / имя / сумма».
6. Сверку gün sonu делает **F&B**: нал / карта / на номер / ikram / cari против X-отчёта и листа кассы. Расхождений на пилоте ещё не было; возвратов картой тоже не было, только отмены заказа. Возврат, если понадобится, делает ресепшн (в том числе карточную оплату могут вернуть наличными).
7. В текущей программе нельзя: смешанная оплата одного счёта (нал+карта), два прохода карты на один счёт, перевод уже оплаченного счёта на номер (кнопка есть и не работает), смена типа оплаты после закрытия. Это **нужно сделать у нас** (§F5).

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
| `DIRECT` | settlement `LOCAL_CASHIER` и `!shouldFiscalizeOnParent` | оплата в F&B (наличные и карта на внешнем терминале, §F6), чек фискализируется через кит организации F&B, tender CASH и/или CARD |
| `VIA_HOTEL_HUB` | settlement `HOTEL_HUB` (`deferWalkInToHub`) | Адисьон печатается в F&B, чек уходит на ресепшн (`defer-to-hub`, уже есть). F&B не принимает ни наличные, ни карту. Оплачивает и фискализирует кассир ресепшна в hotel-pms через кит родителя (§F6.H). Колбэк возвращает tender-ы и фискальный документ. Сверку дня считает F&B (§F11) |
| `HOTEL_FOLIO` | in-house | room charge, фискал при выезде (как сейчас) |
| `SKIPPED_PARENT` | `fiscalRouting=PARENT` и `settlementHub=SATELLITE_OWN` | как сегодня оплата закрывается без фискала, но чек получает статус и виден менеджеру (§F5) |

Маршрут **не хранится в F&B** и не настраивается в F&B. Менять его можно только в оркестраторе. UI F&B показывает текущий маршрут, режим только для чтения (плашка в админке и в шапке POS: «Kassa: birbaşa» / «Kassa: otel resepşni»; провайдер кассы — из каталога кита, если известен, без зашитого имени вендора).

### 2.3 Оплата картой: режим «внешний терминал», поля банковской ссылки необязательны
Карту проводят на автономном банковском терминале. Связан ли терминал с кассой — открытый вопрос (§2.5 п.3); по умолчанию кассир после успеха на банке выбирает tender «безнал» и кит фискализирует `CARD` / cashless **без** `bankAuthorize`. **Кто принимает деньги, зависит от маршрута организации:**
- **`DIRECT`:** кассир F&B принимает карту в POS (§F6). Терминалы и касса — каталог кита организации F&B.
- **`VIA_HOTEL_HUB`:** только кассир ресепшна в hotel-pms (§F6.H). F&B кнопку «Kart» и приём денег не показывает. Терминалы и касса — каталог кита родителя.

Одинаковый сценарий в обоих местах:
1. Кассир выбирает «Kart» (или смешанную оплату), при необходимости выбирает терминал из каталога кита той организации, чья это касса (`listDevicesForSatellite({kind:'BANK_POS'})` с её `organizationId`). Подпись кнопки/tender — `label` устройства кита, не зашитое имя банка.
2. Вводит сумму. Поля RRN / код авторизации **скрыты**, пока не включён переключатель `payments.bankRefFieldsEnabled`. Даже когда они видны, они **необязательны** и не блокируют сохранение и фискализацию. Номера карт нет.
3. Сохраняется оплата с `entryMode=EXTERNAL`.
4. В фискализацию (через кит, когда он подключен) уходит тип оплаты «карта» (cashless) и, если кассир ввёл, RRN. **`bankAuthorize` не вызывается.**

Своей таблицы терминалов у F&B **нет**. Устройства — строки `BANK_POS` в каталоге кита (оркестратор). Если каталог пуст, кассир всё равно может закрыть оплату картой; необязательную метку/TID терминала вводит только при включённых полях ссылки. Менеджер потом заводит устройства в оркестраторе.

Прямая интеграция терминала (ECR) и автосвязка терминал↔касса — **будущий драйвер / переключатель** `fiscal.cashlessEntryMode` (§2.5). В этом этапе каркас `BankTerminalDriver` в ките без реализации (§F7) и поле `entryMode=INTEGRATED`. Конкретный ECR-протокол банка не придумываем.

### 2.4 Один контракт API для веба и будущего app
- Каждый экран работает как клиентское SPA поверх REST `/api/*`. Данных, доступных только серверному компоненту Next, нет.
- Все вызовы из UI идут через один типизированный клиент `src/lib/api/`. Прямого `fetch` в компонентах нет.
- Схемы запросов и ответов в zod: `packages/era-contracts/src/fnb/*`. Из них `doc/openapi/fnb-pos-api-v1.yaml`.
- Авторизация: сервер принимает cookie и **`Authorization: Bearer <тот же токен>`**, чтобы app на Go работал без браузера. `TODO(verify)`: умеет ли `satellite-kit`. Если нет, добавь чтение Bearer в `fnbNestSession`, cookie не трогай.
- Каждая мутирующая операция принимает `clientOpId` (UUID v7). Повтор с тем же `clientOpId` даёт тот же результат: 200 и `duplicate: true`. На этом строятся офлайн-очередь веба и будущий outbox app.

### 2.5 Открытые вопросы (бухгалтерия / ресепшн) — этап 1 не блокируют
Ответы ещё уточняются. **Не жди их и не строй ветку «под один ответ».** Заложи переключатели в `FnbSetting` / настройках точки отеля (те же ключи, читаются и в hotel-pms для hub). Смена значения — только конфиг, без переделки модели, API и фискального потока.

| # | Вопрос | Переключатель (default = текущая практика) | Как ведёт себя продукт |
|---|---|---|---|
| 1 | Сверяет ли бухгалтерия банковские слипы только по дневному итогу или ей нужен в системе номер операции со слипа? | `payments.bankSlipReconcileMode` = `DAILY_TOTAL` (default)  /  `PER_SLIP` | `DAILY_TOTAL`: gün sonu сравнивает сумму «карта» с итогом терминала. `PER_SLIP`: в сверке и на оплате появляется необязательное поле номера операции со слипа (это может быть RRN — те же опциональные поля, что включает п.2). Оплату **никогда** не блокируем из-за пустого поля |
| 2 | На ресепшне при карте в текущей программе только выбирают tender банка или ещё что-то переносят со слипа? | `payments.bankRefFieldsEnabled` = `false` (default)  /  `true` | `false`: кассир выбирает tender/терминал из каталога кита (подпись устройства, без зашитого имени банка) и сумму, полей со слипа нет. `true`: дополнительно видны необязательные RRN / код авторизации / TID. Номера карт нет в любом режиме |
| 3 | Банковский терминал связан с кассой или кассир после банка сам пробивает безнал? | `fiscal.cashlessEntryMode` = `MANUAL_TENDER` (default)  /  `TERMINAL_LINKED` | `MANUAL_TENDER`: после успеха на банке кассир ставит tender cashless, кит делает `sale` без `bankAuthorize`. `TERMINAL_LINKED`: тот же `sale` с tender CARD; когда появится связь/драйвер, кит сможет подтянуть результат терминала сам. Контракт TicketPayment + `sale` не меняется |
| 4 | Как сейчас обходят неработающий «перевод оплаты на номер»? (новый адисьон, звонок вендору, ручная правка отчёта) | нет режима-костыля | У нас только правильный поток §F5.7: возвратный фискальный чек исходной продажи + room charge, право + PIN + аудит. Костыль текущей программы не воспроизводим |
| 5 | Какой типичный сплит: нал+карта или номер+карта? | `payments.allowedSplitCombos` = `ALL` (default) или список пар (`CASH+CARD`, `ROOM+CARD`, `CARD+CARD`, `CASH+ROOM`, …) | Код принимает любую комбинацию, сумма APPROVED = итогу. Default `ALL`. Если позже ограничат список — прячутся лишние кнопки, API тех же комбинаций не ломается |

---

## 3. Блоки работ

Делай по порядку. После каждого блока прогоняй gate (§5). Если блок упирается в данные, которых нет, делай интерфейс + mock + `TODO(verify)` и иди дальше.

### F0. Инвентаризация и контракт (до любого UI)
1. `doc/API-INVENTORY.md`: каждый контроллер `nest/native/controllers/*` с методом, путём, правом, телом, ответом и пометкой, кто из UI его вызывает. Отдельно мёртвые и дубли.
2. zod-схемы в `packages/era-contracts/src/fnb/` для всех эндпоинтов POS-потока: auth, outlets, halls/tables, menu, tickets/lines, payments, shifts, reports, kds, print, fiscal, closed-check actions, day-close. `doc/openapi/fnb-pos-api-v1.yaml`.
3. Клиент `src/lib/api/`, на него переводятся `FloorPanel`, `OrdersPanel`, `PosShiftPanel`, `KdsPanel`, `MenuAdminPanel`, `TablesAdminPanel`, `SalesJournalPanel`. Поведение не меняем.
4. `clientOpId` и идемпотентность в мутирующих ticket-эндпоинтах. Таблица `FnbClientOp` (orgId, clientOpId unique, endpoint, responseJson, createdAt) с TTL-очисткой.
5. Bearer-авторизация (§2.4).
6. `doc/FISCAL-ROUTE.md`: короткая схема маршрутов из §2.2 с ссылками на ADR по имени файла и на места в коде. Явно напиши, что в hub касса фискализирует и нал, и карту, а `fiscalId` возвращается в F&B.

### F1. Настройки F&B без `.env` (не фискальные)
1. Модель `FnbSetting` (organizationId, outletId?, key, valueJson, updatedAt, updatedBy). Уникальность (org, outlet, key). Аналог `system_config` в era-clinic, только по тенанту и точке.
2. `getFnbSetting(key, {org, outlet})`: точка → организация → default в коде.
3. Перенеси **только F&B-флаги**: `STOCK_CONSUMPTION_ENABLED` → `stock.consumptionEnabled`, `FB_POS_PMS_STUB` → `pms.stub`, `FB_NOTIFY_RECIPIENT` → `notify.recipient`. На переходный период env читается как fallback с warning. Удаление env — отдельная задача, дай список в отчёте.
4. **Фискальные и платёжные env не переносим** (`ERA_FISCAL_*`, `KKM_DRIVER`): это зона кита по ADR. Инфраструктурные секреты (`AUTH_JWT_SECRET`, сервисные токены, URL orchestrator) тоже не трогай.
5. Новые настройки (defaults как в §2.5): `payments.bankRefFieldsEnabled` (false), `payments.bankSlipReconcileMode` (`DAILY_TOTAL`), `fiscal.cashlessEntryMode` (`MANUAL_TENDER`), `payments.allowedSplitCombos` (`ALL`), `card.rrnPattern` (используется, только если поля ссылки включены и кассир что-то ввёл). Настройки `card.requireLast4` и `card.viaHotelPrepaid` **не добавляй**.
6. Те же ключи, что влияют на оплату на ресепшне, hotel-pms читает с организации-кассы (родитель) или получает в payload pending — не дублируй двумя разными схемами.
7. UI: `admin/settings` получает секции «Ödəniş və kassa» (маршрут §2.2 и устройства кита **только для чтения**, §F8; переключатели §2.5), «Servis haqqı», «Çap», «Oflayn». Права: менеджер или админ точки.

### F2. Модель данных (одна create-only миграция `2026120xxxxxxx_fnb_stage1`)
По [ТЗ §11] плюс оплата:
- **Модификаторы:** `ModifierGroup`, `Modifier`, `MenuItemModifierGroup`, `TicketLineModifier`, `MenuItemPortion` (или порция как обязательная группа, выбери одно и обоснуй).
- `MenuItem.station` (default `MAIN`), `isFavorite`, `favoriteRank`.
- `TicketLine`: `seatNo`, `lineOp` (NONE/VOID/IKRAM/ZAY), `lineOpReasonId`, `lineOpBy`, `lineOpAt`, `priceOverrideBy`, `movedFromTicketId`, `clientOpId`.
- `Ticket`: `serviceAzn`, `servicePct`, `tipAzn`, `discountAzn`, `discountReasonId`, `crmCustomerId?`, `offlineNo`, `deviceId`, `mergedIntoTicketId`, `fiscalRoute` (снимок маршрута на момент закрытия), `fiscalStatus` (NONE / PENDING / DONE / FAILED / NOT_REQUIRED / NOT_CONFIGURED / SKIPPED_PARENT / DELEGATED_HOTEL), `fiscalReceiptId`, `fiscalReceiptNo?`, `fiscalQr`, `fiscalError?`, `checkType` (SOLD / GIFT / UNPAID), `fiscalReceiptScanUrl?`. `hubFiscalReceiptId` продолжаем заполнять в hub (совместимость), канонический id — `fiscalReceiptId`.
- `PosTable`: `posX`, `posY`, `width`, `height`, `shape`, `rotation`.
- `Outlet`: `serviceChargePct`, `requireCovers`, `afterFireGoTo`, `showDishPhotos`, `autoLockSec`.
- `LineOpReason` (code, kind, label az/ru/en, requiresManager).
- **`TicketPayment`**: id, ticketId, method (CASH/CARD/TRANSFER/ROOM/LIMIT/IKRAM/CARI), amount, currency, fxRate, amountAzn, tipAzn, status (APPROVED/CANCELLED/REVERSED/REFUNDED), `entryMode` (`NONE` для не-карты, `EXTERNAL` для карты на отдельном терминале, `INTEGRATED` зарезервировано под будущий драйвер), `kitBankDeviceId?` (id строки `BANK_POS` в каталоге кита, если кассир выбрал устройство), `terminalLabel?`, `tid?`, `mid?`, `rrn?`, `authCode?`, `roomReservationId?`, `limitHolderId?`, `signatureUrl?`, `fiscalReceiptId?`, `linkedPaymentId?` (возврат/смена tender-а ссылается на исходную оплату), `receiptScanUrl?`, `createdBy`, `clientOpId`, `createdAt`. Полей `cardLast4` / `cardBrand` / PAN **не добавляй**. `Ticket.paymentMethod`/`tenderRoute` продолжаем заполнять (основной метод) для совместимости.
- **В маршруте `VIA_HOTEL_HUB` строки `TicketPayment` в F&B появляются из колбэка отеля** (зеркало tender-ов и фискального документа). Деньги по-прежнему принимает только ресепшн; без этого зеркала F&B не соберёт gün sonu и не покажет Fiscal ID в закрытых чеках.
- **Печать:** `Printer` (outletId, name, kind `BROWSER` | `AGENT` (зарезервировано), address, stations[], paperWidth 58/80), `PrintJob` (type, payload, printerId, status QUEUED/PRINTED/FAILED, attempts, clientOpId).
- `ShiftCardSettlement` (shiftId, kitBankDeviceId?, terminalLabel, ourTotalAzn, terminalTotalAzn, count, varianceAzn, slipPhotoUrl?, enteredBy, at). Нужна в **обоих** маршрутах: сверку дня делает F&B (§F11). Итог банковского «gün sonu» вводится вручную по слипу/отчёту терминала, если нет автосвязи.
- `ShiftDayClose` (или эквивалент): дата, смена, кассир (Ad Soyad), итоги Nağd / İkram / Cari / Kart / Oda / Geri qaytarma, поля свидетелей и подписей (Kassa açılış şahidi, Sayım zamanı şahidi, Baş xəzinadar, Mühasib), статус DRAFT/SIGNED. Печатная форма §F11.
- **Не создавай** моделей мостов, `PaymentIntent`, `FiscalJob`, `FnbCardTerminal` и собственных каталогов касс и терминалов: устройства живут в ките (оркестратор). В `DIRECT` это каталог организации F&B, в `VIA_HOTEL_HUB` — каталог родителя.

### F3. Зал и экран заказа (G1, G3, G4, G5, G6, G10, G13, G21; [ТЗ §5.2, §5.3, §5.5])
- «Zal» становится домашним экраном. Плитка стола показывает статус, сумму, ⏱ и официанта. Фильтры Bütün/Mənim/Açıq. Есть редактор схемы (drag, форма, поворот) в `admin/tables`.
- «Sifariş» в три колонки, счёт справа (28–30%), фиксированный подвал быстрой оплаты (G9). В `VIA_HOTEL_HUB` в подвале не «Ödə / Kart», а печать адисьона и «Resepşnə göndər».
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
  - `POST /api/tickets/:id/payments` (наличные, перевод, лимит, ikram, room, cari, валюта, **карта внешний терминал** §F6);
  - `DELETE /api/tickets/:id/payments/:pid` (только до закрытия);
  - `POST /api/tickets/:id/close` {print: bool}.
  - Старый `POST /api/tickets/:id/pay` остаётся обёрткой «одна оплата + close», hall mode не ломаем.
- **Смешанная оплата одного счёта обязательна.** Несколько `TicketPayment` до закрытия, сумма APPROVED = итогу. Должны работать как минимум: нал+карта, две оплаты картой (два прохода терминала), номер+карта, нал+номер. Ограничение комбинаций — только переключатель §2.5 п.5, не отсутствие API. В `DIRECT` это экран F&B; в `VIA_HOTEL_HUB` — экран ресепшна на одном pending (§F6.H), зеркало строк приходит колбэком.
- Режимы раздела: Tam / Bərabər N / Qonaqlara görə / Məhsula görə / Məbləğ. «Ödənişi saxla» и «Böl və ödə» (есть `split`).
- Сервис: авто % из точки, можно снять с причиной. Чаевые: 5/10/15% или сумма, отдельная строка. Скидка суммой или % с причиной и PIN.
- Валюта по курсу из Finance (`TODO(verify)`: эндпоинт курса). Сдача всегда в AZN.
- **`close` ветвится по маршруту §2.2** (`fiscal-route.ts`), одним местом, без дублирования логики в контроллерах. **Неподключённый кит или касса не блокируют работу:** чек закрывается, стол освобождается, фискальный статус виден менеджеру, дофискализация — позже.
  - `DIRECT`: проверить, что сумма APPROVED-оплат ≥ итога; вызвать `saleForSatelliteRouted` (строки с модификаторами, НДС по строкам, tenders: наличные и/или карта; RRN в tender.external только если введён). Устройства по каскаду кита (смена → default → единственное).
    - Успех → `fiscalStatus=DONE`, `fiscalReceiptId`, `fiscalReceiptNo`, `fiscalQr` на Ticket и на соответствующих TicketPayment.
    - Нет устройств / драйвер не настроен / исход `recorded_no_device` или `LIVE_DEVICE_REQUIRED` → чек CLOSED, `fiscalStatus=NOT_CONFIGURED`. Не бросай ошибку, которая откатывает оплату.
    - Устройство есть, но ошибка или таймаут (≤ 15 с) → чек CLOSED, `fiscalStatus=PENDING` (или `FAILED`, если драйвер явно отказал). В шапке «Fiskal gözləyir (N)».
  - `VIA_HOTEL_HUB`: оплата в F&B запрещена; кнопка «Resepşnə göndər» (`defer-to-hub`). Закрытие по колбэку `settlement-confirmed`. Расширь колбэк: в F&B попадают платёжные строки (метод, сумма, терминал, необязательный RRN), `fiscalStatus` отеля `DELEGATED_HOTEL` + `DONE`/`PENDING`/`NOT_CONFIGURED`/`FAILED` и при наличии `fiscalReceiptId` / `fiscalReceiptNo` / QR. Если отель оплатил, а касса ещё не подключена, чек в F&B всё равно CLOSED, стол свободен.
  - `HOTEL_FOLIO`: как сейчас (room charge), без фискала в F&B (`NOT_REQUIRED`). Гость подписывает только адисьон (G15 / §F12).
  - `SKIPPED_PARENT`: поведение как сейчас, но `fiscalStatus=SKIPPED_PARENT` и чек попадает в список менеджера «Fiskalsız çeklər». Молча не закрываем.
- **Повтор фискализации** (`POST /api/tickets/:id/fiscal/retry`, PIN менеджера): для `DIRECT` — через кит организации F&B; для `VIA_HOTEL_HUB` повтор делает отель (F&B только показывает статус и, если есть API, просит отель повторить). Сначала `lastReceipt`/статус, и только потом `sale`. Идемпотентность кита лежит в памяти процесса и теряется после рестарта, поэтому слепой повтор может дать второй законный чек. `TODO(verify)`: можно ли у выбранного драйвера найти чек по `documentRef`.
- Room charge в POS не фискализируется ([doc/04] §4.3, ADR `era-fiscal-kkm-kit.md` §6). Ikram, лимит и cari/ödenmez тоже без фискала, `TODO(verify у бухгалтера)`.
- **«Bağlı çeklər».** В списке виден Fiscal ID / номер чека кассы (как в текущей колонке закрытых чеков). Повторная печать адисьона и, если кит умеет, фискального чека (`lastReceipt` / reprint; иначе `TODO(verify)`). Для ориентира меню закрытого чека в текущей программе: İptal, Zayi, İkram, Adisyon Yazdır, Yazarkasa Fişi Yazdır, Belge Türü Değiştir, Farklı Odaya Kapat, Ürüne İndirim Uygula, Ürün İade Et, Adisyon No Değiştir, Ödeme Türü Değiştir, Ödemeyi Odaya Aktar. У нас обязательны и доводятся до рабочего состояния:
  - смена типа оплаты (§F5.6);
  - перевод уже оплаченного счёта на номер (§F5.7);
  - возврат (§F5.8 / §F6.5);
  - печать адисьона и фискального чека;
  - İptal / Zayi / İkram / скидка / возврат позиции — теми же операциями, что в открытом чеке, с фискальными последствиями, если чек уже пробит (возврат/коррекция через кит).
  Остальные пункты меню не выдумывай заново, если нет своего сценария: покажи в отчёте, что покрыто существующими API, что отложено.
- **F5.6 Смена типа оплаты на закрытом счёте** (`POST /api/tickets/:id/payments/change-tender`). Право `CLOSED_CHECK_TENDER_CHANGE`, PIN, запись в `SatelliteAuditLog` (кто, когда, с какого tender на какой, суммы, id оплат и фискальных чеков). Фискально: возврат/аннулирование исходного чека через кит, затем новый `sale` с новым набором tender-ов (или, для смены на room, переход в §F5.7). Нельзя «просто переписать поле». В hub это делает ресепшн; F&B показывает результат по колбэку.
- **F5.7 Перевод уже оплаченного/закрытого счёта на номер** (`POST /api/tickets/:id/transfer-to-room`). В текущей программе кнопка «Ödemeyi Odaya Aktar» есть и не работает; костыль (новый адисьон + звонок вендору + ручная правка отчёта) **не воспроизводим**. У нас: право `TRANSFER_PAID_TO_ROOM`, PIN, аудит. Фискальные последствия по киту: `refund`/`void` исходного чека (связь с `receiptId` / `documentRef`) + room charge в folio (без фискала в F&B, фискал при выезде). Деньги гостю возвращаются тем же или другим tender-ом (карточную оплату можно вернуть наличными — §F5.8). Гость подписывает адисьон. В hub операцию проводит ресепшн, F&B получает обновлённые tender-ы и фискальный статус. Список дня «номер / имя / сумма» уходит в отчёт §F11.
- **F5.8 Возврат.** Деньги возвращает кассир организации-кассы (в hub — ресепшн). Возврат карточной оплаты **может быть наличными**. Запись `REFUNDED`/`REVERSED` обязана ссылаться на `linkedPaymentId` и исходный `fiscalReceiptId`. Фискальный возврат — через кит. На пилоте возвратов ещё не было, только отмена заказа: это не повод откладывать поток, это повод покрыть его UAT на mock. Право `CARD_REFUND` (для карты) и то же или `PAYMENT_OVERRIDE` для наличного возврата; везде PIN и аудит.
- Опционально прикрепить скан/фото фискального чека (и, если включён `PER_SLIP`, слипа) к счёту / оплате — вместо бумажной подшивки, особенно при `NOT_CONFIGURED`.
- Finance-события (`dispatchFbSaleCompleted`, stock consumption) остаются по тем же правилам, с разбивкой по tender-ам. Для `VIA_HOTEL_*` и hub они по-прежнему «молчат» (`departmentFinanceEventsSilenced`), это не менять.

### F6. Оплата картой: внешний терминал в F&B (DIRECT) и на ресепшне (hub)

Общая модель одна: автономный банковский терминал, кит фискализирует тип оплаты «карта» (cashless) без `bankAuthorize`. Поля банковской ссылки необязательны и по умолчанию скрыты (§2.3, §2.5). Где это делается, зависит от маршрута §2.2. Своей таблицы терминалов у F&B **нет** (`FnbCardTerminal` не создавай).

1. **Устройства из кита.** Список терминалов: `listDevicesForSatellite({kind:'BANK_POS'})` с `organizationId` организации-кассы (в `DIRECT` — org F&B, в `VIA_HOTEL_HUB` — родитель). Каскад выбора: явный выбор кассира → default смены / регистра / точки / организации → единственное активное устройство. Если подходит несколько и нет default, кассир обязан выбрать (молча `list[0]` не берём, ADR `era-fiscal-kkm-kit.md` §3). Если каталог пуст, оплату картой всё равно можно сохранить; устройства потом заводят в оркестраторе. `PosShift.bankTerminalId` в `DIRECT` может хранить id устройства кита.

2. **`DIRECT`: ввод оплаты картой в F&B.** Форма «Kart» только если маршрут `DIRECT`. Поля: терминал (чип из каталога кита, подпись = `label` устройства), сумма (по умолчанию остаток, можно часть, можно вторую карту на тот же счёт), чаевые по карте (`TODO(verify)`: проходят ли через терминал одной суммой). Поля RRN / код авторизации показываются **только** при `payments.bankRefFieldsEnabled=true` и даже тогда не обязательны.
   - Если кассир всё же ввёл RRN: валидация по `card.rrnPattern` (по умолчанию 12 символов `[0-9A-Z]`, ISO 8583 поле 37). `TODO(verify)`: сверить со слипом банка, когда поля включат. Пустой RRN — валиден всегда.
   - Если RRN введён, он уникален по (org, терминал или TID, день). Дубль → предупреждение и PIN менеджера. Пустой с пустым не считается дублем.
   - Подсказка: «Əvvəlcə terminalda ödənişi tamamlayın, sonra təsdiqləyin». Про RRN в подсказке не говори, пока поля скрыты.
   - Создаётся `TicketPayment` (`entryMode=EXTERNAL`, `status=APPROVED`, `kitBankDeviceId?`). На этом шаге кит **не** вызывается.

3. **`VIA_HOTEL_HUB`: в F&B оплаты нет.** Кнопки «Ödə» / «Kart» не принимают деньги; действия — печать адисьона и «Resepşnə göndər».

4. **F6.H. Ресепшн отеля (`era-hotel-pms`) — обязательный минимум.** Проверено 02.12.2026: `POST /api/settlement/pending/:id/pay` (и basket pay) принимают только `{paymentMethod: CASH|CARD, amount?}`. Смешанных tender-ов, возврата фискального документа в F&B и полей ссылки **нет**. `payPendingCharge` вызывает `fiscalizeForSatellite` и для CARD передаёт `bankTerminalId` смены отеля, что может вызвать синтетический `bankAuthorize`. Сделай минимально:
   - Тело pay принимает **список tender-ов** (нал, карта, две карты, позже room — отдельным действием §F5.7): `tenders: [{method, amount, bankTerminalId?, rrn?, authCode?, terminalLabel?}]`. Одно поле `paymentMethod` как обёртка «один tender» остаётся для совместимости. `rrn` / `authCode` необязательны; при выключенных полях ссылки UI их не показывает. Номера карт нет.
   - UI Front Cash при оплате pending (и, если тот же экран, basket): выбор tender-ов, при карте — выбор `BANK_POS` из каталога кита организации отеля (подпись устройства). После банка кассир подтверждает безнал (default `MANUAL_TENDER`). Подсказка та же, что в F&B.
   - `payPendingCharge` вызывает `saleForSatellite` / `fiscalizeForSatellite` с tender-ами CASH и/или CARD; если у карточного tender есть `external.rrn`, передать его после §F7. **`bankAuthorize` не вызывать.** Успех кассы → сохранить `fiscalReceiptId` / номер / QR на pending.
   - Колбэк `settlement-confirmed` в F&B содержит платежные строки, `fiscalStatus`, `fiscalReceiptId`, `fiscalReceiptNo`, `fiscalQr`. Чек F&B CLOSED, Fiscal ID виден в «Bağlı çeklər».
   - Если кит или касса не подключены, pending всё равно становится PAID, фискальный статус `NOT_CONFIGURED` или `PENDING` сохраняется на pending и уходит в колбэк. Не бросай `LIVE_DEVICE_REQUIRED` так, чтобы откатилась оплата.
   - Повтор фискализации pending (PIN) по тем же правилам, что §F5 (`lastReceipt` сначала).
   - Возврат и смена tender-а / перевод на номер по закрытому pending — те же права, PIN, аудит и фискальная цепочка, что §F5.6–F5.8; выполняет ресепшн.
   - Остальную логику hub, секреты (`POS_BRIDGE_SECRET`) и folio/room-charge не раздувай. Другие card-pay в hotel-pms (долг гостя, депозит) в этот этап не входят, только отметь `TODO(verify)` если делят UI.

5. **Отмена и возврат карты** — см. §F5.8. В POS (`DIRECT`) или на ресепшне (hub). Новый RRN возврата **не обязателен** (поле видно только если включены bank-ref fields).

6. **Права:** `CARD_REFUND`, `PAYMENT_OVERRIDE` (дубль RRN, ручные исправления), `CLOSED_CHECK_TENDER_CHANGE`, `TRANSFER_PAID_TO_ROOM`. В F&B — `permissions.ts` и `ensure-system-fnb-roles.ts`. В hotel-pms — существующее `FOLIO_PAYMENT` плюс те же смыслы, если своих кодов нет: не оставляй возврат, смену tender-а и перевод на номер без PIN и аудита.

7. **Нельзя подделывать одобрение:** ни F&B, ни hotel-pms не вызывают `bankAuthorize` для `entryMode=EXTERNAL`. Тест обязателен. Нельзя требовать RRN или номер карты для закрытия оплаты.

### F7. Минимальные доработки кита `packages/era-fiscal` (только контракт и каркас)
Все правки внутри кита, обратно совместимы. Вендорский код остаётся в драйверах кита, F&B его не видит.
1. **Внешняя оплата картой в `Tender`.** В `types.ts` добавь опциональный `Tender.external?: { rrn?: string; authCode?: string; terminalLabel?: string; tid?: string; mid?: string; bank?: string }` (без last4 и любых номеров карты). В `facade.ts` `saleForSatellite`: если у карточного tender есть `external` **или** `entryMode`/признак внешней оплаты, **не** резолвить банковский терминал и **не** вызывать `bankAuthorize`; в `SaleResult.bankAuthRef` положить `external.rrn`, если он есть. Карточный tender без `external` в режиме внешнего терминала тоже **не** вызывает `bankAuthorize` (оплата уже подтверждена на автономном терминале).
2. **Передача RRN на кассу.** `drivers/omnitech.ts` и остальные HTTP-драйверы передают `external.rrn` в запросе продажи только если он есть и только в тех полях, которые известны из кода или документации вендора. Иначе `TODO(verify: поле RRN у Omnitech API v2)`. `mock` сохраняет RRN в чеке, если передан (для тестов). Это требование налоговой на будущее: когда RRN начнут вводить, он попадёт в чек и в ДВС (источники в §8). Пустой RRN не ошибка.
3. **Каркас будущего драйвера терминала.** Новый файл `src/bank-terminal.ts`: только типы `BankTerminalDriver` (`sale`, `reversal`, `refund`, `lastTransaction`, `settlement`, `status`, `capabilities`) и реестр `resolveBankTerminalDriver(providerId)`, который кидает `FiscalError(NOT_IMPLEMENTED)`. Без единого рабочего драйвера. Комментарий: «future ECR driver (bank-specific protocol, per bank documentation)». Это же место для будущего `TERMINAL_LINKED`.
4. **Охрана live-режима.** Синтетический `bankAuthorize` из `partial.ts` и `mock.ts` при `ERA_FISCAL_LIVE=true` кидает `FiscalError(NOT_IMPLEMENTED)`. Существующие тесты кита проходят.
5. Тесты кита: карта с `external` и карта EXTERNAL без `external` не вызывают `bankAuthorize`; если rrn есть, `bankAuthRef = rrn` и он попадает в mock-чек; live + синтетика запрещены; без признака внешней оплаты поведение прежнее; `sale` со смешанными tender CASH+CARD проходит на mock и возвращает fiscalId.
6. `satellite-kit` не меняй, кроме типов-реэкспортов, если нужны.

### F8. Админка и статусы фискала в F&B (только отображение, без своих драйверов)
- `admin/settings` → «Ödəniş və kassa»: маршрут из §2.2 (read-only, откуда прочитан, ссылка на ADR `unified-settlement-hub.md` и `org-operating-mode.md`) и список касс и терминалов кита организации-кассы (`GET /api/fiscal/devices`, для hub — устройства родителя), read-only, пометка «idarə olunur orkestratorda». CRUD устройств и привязки `FnbCardTerminal` в F&B **нет**. Здесь же переключатели §2.5.
- Индикатор в шапке POS: маршрут («Kassa: birbaşa» / «Kassa: otel resepşni»), «Fiskal gözləyir (N)» / «Fiskal qoşulmayıb (N)» / при via-hotel «Resepşndə gözləyir (N)». Статус кассы показывается, только если драйвер отдаёт `status()` через кит; иначе индикатор скрыт.
- Экран менеджера «Fiskal vəziyyət»: чеки со статусами PENDING, NOT_CONFIGURED, FAILED, SKIPPED_PARENT, DELEGATED_HOTEL, действия: повтор (§F5, PIN, в `DIRECT`), «пробито вручную на кассе» с номером / Fiscal ID (PIN, в аудит) и опциональным сканом чека. В hub повтор на стороне отеля.
- Экраны только читают кит и оркестратор, ничего про кассы у себя не сохраняют.

### F9. Кухня и печать (G19, G20; [ТЗ §5.8])
- Станции (`MenuItem.station`), KDS-карточки с таймерами и SLA-цветами, курсы, «Hazır» → уведомление официанту (экран «Garson»). Исправь тенантную фильтрацию KDS (§1.3).
- Маршрутизация печати по станциям: кухонный тикет, marş-тикет, пречек/адисьон, чек, X/Z, лист кассы. Очередь `PrintJob` с повтором, статус «Çap olundu / Çap olunmadı», ручной повтор.
- Шаблон адисьона (58/80 мм) содержит как минимум: точка, Masa, Garson, Çek / Çek No, Kişi, позиции, Toplam AZN, KDV (matrah и məbləğ, ставка из блюда; на пилоте 18%), поля Oda No / Misafir Adı / İmza, время открытия и «Çek Kapandı». Без зашитых юр. реквизитов пилота — они из профиля организации / кита.
- Этап 1: печать через браузер (`window.print`, шаблон 58/80 мм, кириллица и az-латиница ə ğ ı ö ş ü ç). Сервер в облаке не достанет сетевой принтер в LAN, поэтому прямая печать на ESC/POS и USB-принтер переезжает в **этап 2** (приложение). Модель `Printer.kind=AGENT` зарезервирована.

### F10. Офлайн веба и live-обновления (G23, G24; [ТЗ §8])
- PWA: Service Worker кэширует оболочку и ассеты.
- IndexedDB-кэш справочников: меню, модификаторы, цены, стоп-лист, столы, причины, способы оплаты, терминалы F&B, параметры точки. Версия и дельты.
- Журнал операций: open, addLine, lineOp, move, merge, payments (в `DIRECT`: наличные и **карта EXTERNAL**, с RRN только если его ввели), close, print, defer-to-hub, closed-check tender change / transfer-to-room / refund (онлайн, если нужен кит). Replay через `clientOpId`.
- Офлайн-номер чека `T<device>-NNNN`.
- Правила [ТЗ §8 п.6–9]: Z офлайн в вебе запрещён, X с пометкой. Карта офлайн возможна всегда (подтверждение после банка, без обязательного RRN). Фискализация и hub требуют сервера: чек закрывается с `fiscalStatus=PENDING` (direct) или ждёт отправки на ресепшн (via-hotel) и уходит после появления сети.
- Индикатор ●Online / ●Offline (N) / ●Sinxron…, касание открывает список операций.
- SSE `GET /api/stream/outlet/:id`: столы, стоп-лист, KDS, версии справочников, статусы фискала, обновления pending/закрытых чеков из hub. Вместо перезагрузки страницы.

### F11. Смена, X/Z и сверка дня (gün sonu)
Сверку дня делает **F&B при обоих маршрутах** (на пилоте это подтверждено). В via-hotel деньги принимает ресепшн, но итоги нал / карта / номер / ikram / cari считает и сверяет F&B — по зеркалу оплат и фискальных чеков.

- Открытие смены в `DIRECT`: ККМ и при необходимости банковский терминал по каскаду кита организации F&B (как сейчас). Для `VIA_HOTEL_HUB` и `SKIPPED_PARENT` своя ККМ **не требуется**: поправь `shifts_open.ts`, чтобы `assertLiveFiscalReady` не блокировал отдел с `fiscalRouting=PARENT` (§1.4 п.4; `TODO(verify)` на реальном коде).
- X: операционный отчёт F&B с теми же разрезами, что ниже у печатной формы. Для `DIRECT` плюс `xReport` кита, если драйвер его поддерживает.
- Z / закрытие дня:
  1. Блок при открытых чеках (есть) и при чеках, ждущих ресепшн. Чеки `PENDING` / `NOT_CONFIGURED` **не блокируют** Z без override: они уже закрыты и видны в «Fiskal vəziyyət». Override менеджера с причиной — только если продуктово нужно добить фискал в тот же день (`TODO(verify)` с бухгалтером, по умолчанию не блокируем).
  2. **Сверка карт вручную** в F&B при обоих маршрутах: по каждому терминалу кассир F&B вводит итог банковского «gün sonu» со слипа/отчёта → `ShiftCardSettlement`, расхождение крупно. Режим `PER_SLIP` добавляет в эту сверку необязательные номера операций, не меняя модель оплат.
  3. Для `DIRECT` вызов `zReport` кита, если драйвер требует и касса подключена; если `NOT_CONFIGURED`, Z всё равно проходит. В via-hotel фискальный Z кассы — на смене ресепшна; F&B свой операционный Z/день закрывает по своим итогам.
  4. Экран закрытия дня и **печатная форма**, покрывающая разрезы X-отчёта: adisyon türü (SOLD / GIFT / Ödenmez), gelir grubu, garson, kasiyer, ödeme türü (детализация), belge türü, indirim/servis, ürün grubu, ürün analizi. Типы оплаты — из модели, подписи — из каталога кита / настроек (CASH, карта с `label` устройства, DIREKTOR/cari, İkram, Oda Hesabı). Имена банков и юр. лиц не зашивай.
  5. **Кассовый лист дня** (печатная форма + поля на экране): Tarix, Ad Soyad, Nağd, İkram, Cari / Ödənməz, Kart, Oda, итоги, Geri qaytarma; подписи/свидетели: Kassa açılış şahidi, Sayım zamanı şahidi, Baş xəzinadar, Mühasib. Сохраняется в `ShiftDayClose`.
  6. Отдельный список «на номер» за день: Room No / Name / Amount — его F&B отдаёт на ресепшн.
- Ночной аудит отеля блокируется открытой сменой F&B, как сейчас ([doc/04] §4.2).

### F12. Остальное из ТЗ для «полного веба» (P1)
- G14 CRM-гость (поиск по телефону в `era-crm`; если API нет, интерфейс + `TODO(verify)`).
- G15 подпись гостя (canvas) на адисьоне при room charge и лимите (отдельного бланка нет; бумага/подпись идёт в ту же дневную пачку).
- G30 предупреждения «нет recipe SKU / revenue code» у блюда (данные уже в MenuItem).
- G29 вход в POS = отметка `labor_clock`.
- Мобильный POS официанта [ТЗ §5.10]: те же экраны, адаптив.
- Доставка и навынос [ТЗ §5.11] на новом потоке оплаты.
- G16, G17, G22 (P2) **не делаем**, только оставляем места в модели.

### F13. i18n и глоссарий
- Все новые строки в az/ru/en, термины по [ТЗ §9]. Проверочный скрипт: ключи совпадают во всех трёх файлах, нет пустых.
- Тексты статусов карты и кассы на az, короткие и понятные кассиру: «Kartı terminala yaxınlaşdırın», «Ödəniş təsdiqləndi», «Rədd edildi: <səbəb>», «Nəticə məlum deyil», «Fiskal çek gözləyir», «Kassa ilə əlaqə yoxdur». Без зашитых имён клиента, банка и вендора кассы.

---

## 4. Чего не делать
- Не делать Wails-приложение F&B (этап 2). Не трогать `apps/era-lab-connector`.
- **Не строить свой мост, агент или драйвер к кассе Omnitech, NBA, CasPos и к терминалам банков.** Не импортировать их клиентов в F&B. Всё через кит.
- Не заводить в F&B собственный каталог касс и фискальных устройств, не хранить URL, токены и секреты касс.
- Не переносить `ERA_FISCAL_*`, `KKM_DRIVER` в `FnbSetting`.
- Не менять маршрут фискализации из F&B: он читается из оркестратора.
- Не регистрировать наш POS как «proqram kassası» и не формировать фискальный ID сами.
- Не хранить PAN, CVV, PIN и любые номера карт, включая последние 4. Не вызывать `bankAuthorize` для карты на внешнем терминале. **Не делать RRN (и прочие поля слипа) обязательными.**
- Не придумывать поля API касс и ECR-протоколы банков.
- **Не делать предоплату картой в F&B при hub** (бывший F6.4 / `viaHotelPrepaid`): при `VIA_HOTEL_HUB` гость платит на ресепшне. Черновик ADR `fb-external-card-via-hotel` **не писать**. Это «позже», только если появится отдельное решение.
- Не исходить из того, что карта обходит кассу или гость остаётся без фискального чека.
- Не воспроизводить костыль «новый адисьон + звонок вендору + ручная правка отчёта» вместо §F5.7.
- Не зашивать в код и тексты UI конкретного клиента, банк или вендора кассы. Не удалять старые поля и эндпоинты. Не применять миграции. Не коммитить.

---

## 5. Gates
После каждого блока и в конце:
- `npx prisma validate` (era-fnb-pos). Миграция есть, не применена.
- `npx tsc --noEmit -p tsconfig.json` и `-p tsconfig.nest.json` (era-fnb-pos), `tsc --noEmit` в `packages/era-contracts` и `packages/era-fiscal`; для правок hotel-pms (§F6.H) — `tsc --noEmit` там тоже.
- Jest точечно, `--runInBand`:
  - идемпотентность `clientOpId`;
  - расчёт итогов (сервис, чаевые, скидка, модификаторы, split);
  - `fiscal-route`: все четыре маршрута §2.2 на моках оркестратора (STANDALONE, DEPARTMENT+OWN, DEPARTMENT+PARENT+hub, DEPARTMENT+PARENT+SATELLITE_OWN, in-house → HOTEL_FOLIO);
  - `close` по каждому маршруту (DIRECT + кит ok → DONE и fiscalId на чеке; DIRECT + нет кассы → NOT_CONFIGURED и чек CLOSED; DIRECT + ошибка кассы → PENDING и чек CLOSED; VIA_HOTEL_HUB → `pay` отказывает, `defer-to-hub` работает, колбэк пишет tender-ы и fiscalId; SKIPPED_PARENT → статус и запись в списке менеджера);
  - смешанная оплата: нал+карта, две карты, номер+карта — сумма сходится, в DIRECT в кит уходит sale со смешанными tender-ами; в hub то же на pending;
  - карта EXTERNAL в DIRECT: оплата **без** RRN проходит; при включённом `bankRefFieldsEnabled` поля видны, но пустые допустимы; если RRN введён — валидация и дубль → PIN; выбор терминала из каталога кита; `bankAuthorize` не вызывается; номера карт в теле и БД нет;
  - hotel-pms §F6.H: CARD без RRN → 200 и pending PAID (не 400); CARD + опциональный RRN → в кит уходит tender CARD / external только если rrn есть, `bankAuthorize` нет; смешанные tender-ы на одном pending; пустой каталог / неподключённая касса → PAID + NOT_CONFIGURED, колбэк в F&B с фискальным статусом; при успехе кассы колбэк содержит fiscalId;
  - возврат карты наличными, привязка `linkedPaymentId`, PIN;
  - смена tender-а и перевод оплаченного счёта на номер: без права / без PIN → отказ; с правом — аудит, фискальный возврат + новый sale или room charge, второго «тихого» чека нет;
  - FiscalStatus PENDING / NOT_CONFIGURED → retry сначала проверяет `lastReceipt`;
  - room charge без фискала;
  - Z / gün sonu: открытые чеки блокируют; PENDING/NOT_CONFIGURED по умолчанию не блокируют; сверка карт и кассовый лист доступны и в DIRECT, и в via-hotel;
  - `shifts_open` для via-hotel без ККМ при live;
  - переключатели §2.5 не ломают API (смена default → только UI/валидация необязательных полей);
  - merge, lines/move, lineOp с причиной;
  - i18n-скрипт (ключи az/ru/en совпадают, нет пустых);
  - кит: тесты §F7.5.
- Существующие тесты `__tests__` (F&B) и `packages/era-fiscal/src/__tests__` проходят.

---

## 6. UAT (создай `era-fnb-pos/doc/UAT-FNB-STAGE1.md`, коротко, по-русски)

Оба режима равноправны. Прогони каждый на своей тестовой организации (настройки только в оркестраторе). Пример via-hotel: DEPARTMENT + `fiscalRouting=PARENT` + `settlementHub=HOTEL_FRONT_CASH`, касса и терминалы в каталоге родителя; пример DIRECT: STANDALONE или DEPARTMENT + `fiscalRouting=OWN`, касса и терминалы в каталоге самой организации F&B. В текстах UI нет имени конкретного клиента или банка.

1. Зал: схема, фильтры, плитки с суммой и временем. Открыть стол, указать гостей.
2. Заказ: блюдо с модификаторами и порцией, номер гостя, курс 2, «Marş». На KDS станции и таймеры.
3. Ləğv, İkram, Zay с причиной и PIN. Отчёт «Qeyri-adi əməliyyatlar».
4. Объединить два стола, перенести 2 позиции.
5. **Админка F&B:** в «Ödəniş və kassa» виден маршрут текущей организации (read-only) и список касс и терминалов кита организации-кассы. Завести устройство из F&B нельзя. Видны переключатели §2.5 в значениях по умолчанию.
6. Печать адисьона: Masa, Garson, Çek No, Kişi, позиции, итог, KDV, поля Oda No / Misafir Adı / İmza, время закрытия.
7. **DIRECT (тестовая организация STANDALONE или OWN, касса mock):** 2 гостя поровну, один наличными, второй картой: выбор терминала из каталога кита, **без** RRN → фискальный чек (mock) с tender нал и безнал, fiscalId и QR в журнале и в «Bağlı çeklər».
8. **VIA_HOTEL_HUB (тестовый отдел PARENT + hub):** «Ödə» / «Kart» в F&B деньги не принимают, печать адисьона и «Resepşnə göndər» создаёт pending в отеле. На ресепшне кассир платит картой: выбирает терминал родителя, **без** RRN → pending PAID, касса (mock) пробивает безнал, в F&B чек CLOSED, статус DELEGATED_HOTEL, в списке закрытых чеков виден Fiscal ID.
9. По умолчанию полей RRN на ресепшне и в F&B нет. Включи `payments.bankRefFieldsEnabled`: поля появляются, оплата с пустым RRN по-прежнему проходит; неверный формат введённого RRN → ошибка; дубль введённого RRN → предупреждение и PIN.
10. **Касса не подключена:** в DIRECT чек закрывается с `NOT_CONFIGURED`, стол свободен, запись в «Fiskal vəziyyət», можно прикрепить скан чека. На ресепшне pending закрывается как PAID с тем же статусом, колбэк доходит до F&B. Потом (mock-касса появилась) повтор менеджером с PIN, второго фискального чека нет.
11. Отказ кита (mock падает при настроенном устройстве) → чек или pending закрыт с `PENDING` / `FAILED` → повтор с PIN, второго чека нет.
12. Тестовый отдел `PARENT` + `SATELLITE_OWN`: чек закрылся, попал в «Fiskalsız çeklər».
13. **Смешанная оплата.** Нал+карта на один счёт (DIRECT и ресепшн). Два прохода карты на один счёт. Номер+карта. Итог сходится, фискальный чек (mock) содержит соответствующие tender-ы; в F&B видны обе (все) строки оплаты.
14. Сервис 10% авто, чаевые 10%, скидка суммой с причиной. Видно в X F&B.
15. Room charge «сразу»: без фискала, в PMS ушёл, подпись на адисьоне. Ikram, лимит, cari/ödenmez.
16. **Возврат:** карточную оплату вернули наличными на ресепшне (и симметрично в DIRECT); запись связана с исходной оплатой; фискальный возврат через кит (mock); PIN и аудит.
17. **Смена типа оплаты** на закрытом счёте: без права — отказ; с правом и PIN — фискальный возврат + новый чек, строка в аудите.
18. **Перевод уже оплаченного счёта на номер** (после нала или после карты): без права — отказ; с правом и PIN — фискальный возврат исходного чека, room charge в folio, подпись на адисьоне, аудит, строка в дневном списке «номер / имя / сумма». Костыль «новый адисьон + ручная правка» не используется.
19. **Gün sonu в F&B** и в DIRECT, и в via-hotel: экран сверки нал / карта / номер / ikram / cari; ввод итога терминала, расхождение видно; печать X-разрезов и кассового листа с полями свидетелей и подписей. Z: блок при открытом чеке и при чеках, ждущих ресепшн; `PENDING`/`NOT_CONFIGURED` по умолчанию не блокируют. Смена на отделе via-hotel открывается без своей ККМ.
20. Офлайн веба 30 минут: заказы; в DIRECT — наличные и карта без обязательного RRN; в hub — defer уходит после появления сети. Онлайн → синхрон без дублей.
21. Языки az/ru/en на всех новых экранах. Переключатели §2.5 можно сменить без пересборки: скрыть/показать поля ссылки, ограничить комбинации сплита, переключить режим сверки на `PER_SLIP` (поле номера слипа появляется и остаётся необязательным).

---

## 7. Результат (что вернуть)
- По-русски по блокам F0–F13: что сделано (файлы), `TODO(verify)` (общий список), что отложено.
- «Расхождения» с §1 и §1.4.
- Список env, переведённых на `FnbSetting`, и env, которые оставлены по ADR.
- Что изменено в ките (§F7) и в hotel-pms (§F6.H).
- Какие переключатели §2.5 созданы и их defaults.
- Вывод gates.
- `doc/API-INVENTORY.md`, `doc/FISCAL-ROUTE.md`, `doc/openapi/fnb-pos-api-v1.yaml`, `doc/UAT-FNB-STAGE1.md`.
- Что этап 2 (Wails app) сможет взять как есть: контракт API, клиент `src/lib/api/`, офлайн-модель, тот же маршрутизатор оркестратора.

### Заметка для этапа 2 (приложение Wails, не делать сейчас)
- App ходит в тот же API по Bearer. Фискализация остаётся через кит и ту же маршрутизацию оркестратора, приложение кассу напрямую не трогает, пока кит не получит локальный транспорт.
- В приложении можно добавить **локальный агент для печати и ESC/POS**, а позже драйвер ECR терминала банка (интерфейс `BankTerminalDriver` из §F7 готов). Для этого нужна документация банка и тестовый терминал.
- Если кит достаёт до кассы только по LAN (`endpoint` вида IP:порт), проверить на пилоте, как это устроено (прокси, VPN или локальный агент): без этого офлайн-фискал на app невозможен. `TODO(verify)`.
- Версия 1 этого промпта с проектом Go-моста (relay, ECR-каркас, ESC/POS) лежит рядом: `docs/era-fnb-web-stage1-cursor-prompt.v1-bridge.md` (если файла нет в `docs`, он есть в материалах этапа как `cursor-prompt-fnb-web-stage1.v1-bridge.md`). Это только материал для этапа 2, в этапе 1 не использовать.

---

## 8. Источники
**ADR (внутри репозитория, `docs/adr/`):** `era-fiscal-kkm-kit.md`, `unified-settlement-hub.md`, `org-operating-mode.md`, `fb-mixed-settlement-routing.md`.
**Код:** `packages/era-fiscal/src/{facade,types,drivers/omnitech,drivers/partial}.ts`, `packages/satellite-kit/src/integration/{satellite-fiscal,operating-mode,fiscal-device-hydrate}.ts`, `era-orchestrator/apps/api/src/subscription/settlement-policy.util.ts`, `era-orchestrator/apps/api/src/admin/org-operating-mode.service.ts`, `era-fnb-pos/src/lib/billing-router*.ts`, `era-fnb-pos/nest/native/controllers/{tickets__id_pay,tickets__id_defer-to-hub,shifts_open}.ts`, `era-hotel-pms/src/lib/services/settlement-hub.service.ts`.
**Операционные факты t128u:** фото фискальных чеков кассы (нал и безнал, Fiscal ID, QR, tender Nağd/Nağdsız), адисьон, X-отчёт и кассовый лист; ответы по склейке адисьон↔оплата, сплиту, возврату, gün sonu и переводу на номер. Это источники требований, не повод зашивать объект в код.
**Внешние (налоги и практика):**
- ДВС, буклет «Onlayn kassanın tətbiqi», 2026. Общепит рассчитывается через e-kassa, фискальный ID ставит касса, санкции 1000/3000/6000 AZN: https://taxes.gov.az/uploads/2026/buklet/1_14.pdf
- ДВС, буклет по ƏDV 2026. Безнал общепита для льготы должен идти через POS-терминал, интегрированный с ККМ: https://www.taxes.gov.az/uploads/2026/buklet/1_18.pdf
- Dishment (10.2026). RRN транзакции в чеке NKA передаётся в ДВС: https://dishment.com/en/blog/nka-cash-register-vs-restaurant-pos
- Clopos: NBA с «Bank yoxdur» требует RRN при оплате картой: https://az.help.clopos.com/az/article/nba-smart-kassa-inteqrasiyasi-fiskal-1jl1r9j/
- Clopos: Omnitech (API v2, IP:8989): https://az.help.clopos.com/az/article/omnitech-smart-kassasinin-cloposa-inteqrasiyasi-1dnfk2o/
- Мой Кассир × Omnitech: банковский терминал автономно или интегрированный: https://help.moykassir.ru/integration-omnitech-az/
