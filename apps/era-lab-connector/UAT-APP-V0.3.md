# UAT — ERA Lab Connector 0.3.0

Краткий чеклист для лаборатории (после выката clinic backend B1–B4 + migrate `lis_device.config` + `lis_connector.last_heartbeat_json`).

**Engineering (готово к полевому прогону):** Waves A–F — heartbeat/config ApplyConfig, Analizlər=ERA lab-orders + offline cache, capture→match→auto/manual outbox, C5–C8 UI, §11.2 device SoR + import + codeMap CRUD, applied/pending/error по heartbeat, Lab/Queue/Audit screens.

**Field punch (ещё open):** живой анализатор + сеть к staging clinic — пункты ниже не закрыты без прогона на объекте. Status CLI-23 = **API** / UI class **SCREEN** (не SHIPPED / не SHOW / не Pilot).

1. Запуск `era-lab-connector.exe`: нет консоли, иконка в трее, About = **0.3.0**.
2. Вход: login / пароль / Təşkilat ID → ФИО, роль, org. Неверный пароль — понятная ошибка. orgNo+login помнятся; пароль — нет. «Сменить организацию» чистит orgNo.
3. Перезапуск: сессия JWT сохранена (до 8 ч / refresh 60 мин). X закрывает в трей; приём продолжается. «Çıxış» в трее — выход.
4. Админ: выбрать/создать лабораторию → Qoşulub; в вебе `/admin/lis-connectors` ACTIVE.
5. Cihazlar / вебе Devices: порт/transport/sendMode/codeMap; смена в вебе → ≤5 мин ApplyConfig на агенте; офлайн — cache. Import локальных listeners если на коннекторе нет devices. После heartbeat — бейдж **Applied / Pending / Error**.
6. Analizlər: те же заказы, что `lab-orders?lane=lab` за сегодня (сверить 3–5 P-кодов); фильтры Otaq / Xəstə / Status / tarix / Modallıq / kritik; колонки otaq/həkim/xidmətlər/məbləğ; offline — плашка + кэш; refresh 30 с / Yenilə.
7. ORDERED → «1 Nümunə götür» → COLLECTED + barcodes `/specimens` в модалке.
8. Проба с ID 6 цифр → шаг 2 автоподстановка (бейдж Cihazdan).
9. manual: правка → Təsdiq et → RESULT_READY, enteredBy = лаборант; предупреждение при правке PUBLISHED.
10. auto (один прибор AUTO_SEND): проба → RESULT_READY без кликов (нужен B1 на сервере); CAPTURE_ONLY — только локально.
11. 3 Dərc / 4 Tamamla по правам.
12. Офлайн: 2 пробы в Növbədə; онлайн — без дублей; tray «Növbədə: N».
13. Uyğunsuz: bad id / no_order / ambiguous / not_collected (+ HELD outbox).
14. Audit (сервис): фильтры date/user/order, CSV, цепочка целая; delete FAILED_PERMANENT только с PIN.
15. Logout: приём и auto (при pair) продолжают; manual ждёт входа.
16. Autostart: после перезагрузки ПК коннектор в трее (`--minimized`).
17. Parametrlər: exactMatchOnly; listeners read-only «Serverdən idarə olunur» (override только service+PIN).

## TODO(verify) — открытые допущения 0.3

| Тема | Поведение сейчас | Что проверить в лаборатории |
|------|------------------|-----------------------------|
| `AUTO_PUBLISH` | Трактуется как **auto-send без авто-публикации** (как `AUTO_SEND`); публикация всегда руками (этап 3) | Нужен ли whitelist + QC-правила для настоящего auto-publish; пока не включать |
| Collect + print | `POST …/collect` с `{print:false}` — этикетки в 0.3 не печатаются из коннектора | Когда готов printer path / TSPL — включить `print:true` и UAT этикеток |
| Heartbeat device id | Агент шлёт `LisDevice.id` (eraDeviceId), иначе имя листенера | После bind все devices в вебе должны показывать Applied, не Pending |
| codeMap vs labmap | Серверный `codeMap` приоритетнее локального `labmap` | Конфликты кодов — лог + сервисный экран; сверить 3–5 тестов с прибора |
