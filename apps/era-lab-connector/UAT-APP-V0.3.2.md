# UAT ERA Lab Connector 0.3.2 (краткий чеклист)

Коннектор `apps/era-lab-connector` **0.3.2** + ERA clinic (хранилище, докупка, зеркало неразобранных). Права: `lab.unreleased.view` / `lab.unreleased.manage`, `lis.unmatched.overview`. Страницы ERA: `/lab-orders/unreleased`, `/lab-orders/unmatched`.

1. **Забыли ID → исправили** — Mythic без ID → Uyğunsuz; «ID daxil et» → AssignID → toast «Göndərildi ✓»; в ERA заказ с результатами; в аудите old→new.
2. **Закрыли с причиной** — «Bağla» → QC / Səhv nümunə / Digər (+комментарий) → архив, не удалено; в ERA закрыта с причиной.
3. **Авто-архив** — строка старше политики (7 дн. по умолчанию) → «avtomatik bağlandı»; «Bərpa et» в открытые; срок в ERA (напр. 3 дн.) подтягивается.
4. **Служебные кадры** — STARTUP/CONNECT не в Uyğunsuz; видны в «Jurnal» / `diagnostic_journal`.
5. **Подсветка >24 ч** — OPEN старше `highlightHours` подсвечены; при входе счётчик неразобранных.
6. **Заведующий в ERA** — право `lis.unmatched.overview`: счётчики по ПК/прибору, список и история (`/lab-orders/unmatched`).
7. **Докупка без нового забора** — `stabilityHours` + `autoPublish` у услуги/показателя; показатель уже в хранилище и свежий → заказ сам: принят → введено → сохранено → опубликовано; аудит «из пробы X от Y».
8. **Вне нормы / критично** — автопубликация не срабатывает; статус «данные введены»; лаборант публикует вручную.
9. **Просрочено / нет в хранилище** — обычный путь, новый забор.
10. **Невыданные только staff** — карточка пациента и `/lab-orders/unreleased`; не в кабинете пациента и бланке; незаказанные коды не в бланке заказа.
11. **Нераспознанные коды** — нет в `codeMap` → список нераспознанных; «Назначить код» применяет правило.
12. **Архив хранилища** — невыданное старше N дней → архив (не удалено); `lab.unreleased.manage`.
13. **Кнопки и toast** — hover, pressed, focus, disabled, busy; toast az/ru/en после действий; таблицы реагируют на hover/клик.

**Коннектор (0.3.2):** экспорт diag — `unmatched_items.json`, `unmatched_policy.json` без ФИО; ERA sync `POST /api/lis/unmatched/sync` — 404 не ломает локальную работу.

**ERA (0.3.2 tails):** `/lab-orders/unreleased` — выбор строк + переназначение пациента (`POST /api/lis/device-results/:id/reassign`); cron `POST /api/cron/lis-unmatched-archive` по `lisUnmatchedAutoArchiveDays`. `/lab-orders/unmatched` — фильтр статуса и история событий. `/admin/lis-connectors` — «Назначить код» для UNRECOGNIZED (`rematchedCount` в ответе `POST /api/lis/code-maps`).