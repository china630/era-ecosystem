# UAT ERA Lab Connector 0.4.5

Коннектор **0.4.5** (шлифовка UI по обходу 0.4.4). База: [`docs/era-lab-connector-v0.4.5-ui-polish-cursor-prompt.md`](./era-lab-connector-v0.4.5-ui-polish-cursor-prompt.md).

Скриншоты класть рядом с чеклистом (не в git).

## Blockers

- [ ] **B1 / U1** Статусбар у нижнего края при 5 и при 500 строках; на 100/125/150 % тоже; нет скролла окна
- [ ] **B2** Dil → RU / EN / AZ мгновенно; после F5 и перезапуска; галочка на текущем
- [ ] **B3** LYMPH# / MXD# / NEUT#: число + одна единица; старые range-строки → «—» + «Cihazdan dəyər alınmadı»
- [ ] **B4** Esc закрывает каждый диалог; Tab внутри диалога; Enter = default

## Обязательные

- [ ] **U2** Parametrlər ≤3 пункта → Proqram / Bağlantı / İxrac; PIN с полями; нет пустых окон
- [ ] **U3** TZ select, числа number, bool checkbox, PIN masked; guard-тест зелёный
- [ ] **U4** Классические вкладки; Ctrl+1/2/3 и Ctrl+Tab / Ctrl+Shift+Tab

## Major

- [ ] **M1** Hover → клик не закрывает меню (&lt;500 ms / курсор на меню)
- [ ] **M2** Alt / Alt+буква / стрелки / Enter / Esc в меню
- [ ] **M3** Точки устройств видны; «Cihazlar n/m»; tooltip; клик → порт
- [ ] **M4** ERA без сырого JSON; красная точка при 500; клик → Bağlantı
- [ ] **M5** Колонка Cihaz не «—» (имя / Naməlum cihaz)
- [ ] **M6** Единая таблица детализации; sticky; группы/сортировка по возможности
- [ ] **M7** Decimals с каталога; единицы/enum по словарю
- [ ] **M8** Test sayı = уникальные аналиты (как деталь)
- [ ] **M9** DialogFrame: settings / info / tool; ×; Bağla на info
- [ ] **M10** PIN в Proqram › Texnik с masked-полями
- [ ] **M11** Haqqında: version, URL, connector id, org
- [ ] **M12** Audit: локальное время, имена событий, без RU placeholder даты
- [ ] **M13** Hadisə jurnalı не пуст без причины (подпись области)
- [ ] **M14** Port: человеческие протокол/статус; Pauza не без confirm
- [ ] **M15** ERA URL vs «tapılmadı» согласованы
- [ ] **M16** Gələnlər без второго тулбара/даты; устройства из listeners
- [ ] **M17** Uyğunsuz Açıq empty state; сегмент Açıq/Arxiv
- [ ] **M18** Выделение пациента переживает refresh; ↑/↓; подсветка
- [ ] **M19** Поиск без совпадений — верный текст; деталь сбрасывается
- [ ] **M20** С экрана входа полный выход: ×, Alt+F4, Fayl → Proqramdan çıx; после OK процесса нет; Ləğv et → логин
- [ ] **M21** «Növbəni bitir» ≠ «Proqramdan çıx»; SEP; confirm logout не гасит процесс

## Minor / polish

- [ ] **m1–m14** (focus menu, галочка, accel, resync disabled, Tarix/Bu gün, date-picker, splitter, ширины колонок, шапка, form gaps, archive jargon, Ümumi, statusbar 12px, ChevronRight)
- [ ] **p1–p3** плоские панели; единая ширина меню; прямоугольный highlight

## Не проверено в 0.4.4 (§6 промпта)

- [ ] Трей-меню (язык, pause, quit)
- [ ] Gələnlər со строками / drawer
- [ ] Меню действий строки Uyğunsuz
- [ ] Çap Ctrl+P / Tam ekran F11
- [ ] Tech-only пункты под Texnik + PIN
- [ ] Визуальный обход RU/EN после B2

## Clinic companion

- [ ] Board API: device display name fallback; unique testCount; decimals на аналитах (clinic image)
- [ ] Heartbeat 500 на проде — сервер; UI честно показывает ошибку

## Gates (локально)

- [ ] `gofmt -l .` · `go vet ./...` · `go test ./internal/... -p 2`
- [ ] `npm run build` (frontend) + узкие vitest `--maxWorkers=2`
- [ ] `.\build.ps1` → verify-exe **0.4.5** · local `bin/era-lab-connector.exe` SHA256 `09ebe783f8b39aea09acfb83a793acae26cd79045ab72f3c1cd972a95c271e77` · 18189824 bytes
