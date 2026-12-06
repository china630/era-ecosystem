# ERA LIS UI glossary (v0.4.1)

Canonical i18n keys shared by **era-lab-connector** (`frontend/src/i18n`) and **era-clinic** web LIS (`messages/*.json` → `lis.*`).

**Rule:** Do not use the verb «bağla» in Azerbaijani action buttons or action titles (ambiguous with «close»). Close windows with ✕ and `aria.windowClose` only.

## Actions

| Meaning | i18n key | az | ru | en |
|---|---|---|---|---|
| Enter ID (inline) | `act.enterId` | ID daxil et | Ввести ID | Enter ID |
| Change ID | `act.changeId` | ID-ni dəyiş | Изменить ID | Change ID |
| Save corrected ID | `act.saveId` | ID-ni yadda saxla | Сохранить ID | Save ID |
| Add result to order | `act.addToOrder` | Sifarişə əlavə et | Добавить к заказу | Add to order |
| Accept sample (order step) | `act.acceptSample` | Nümunəni qəbul et | Принять материал | Accept sample |
| Archive with reason | `act.archive` | Arxivə göndər | В архив | Archive |
| Restore from archive | `act.restore` | Bərpa et | Восстановить | Restore |
| Choose value (conflict) | `act.chooseValue` | Dəyəri seç | Выбрать значение | Choose value |
| Map unknown test | `act.mapCode` | Testi uyğunlaşdır | Сопоставить тест | Map test |
| Add result manually | `act.addManual` | Əl ilə əlavə et | Добавить вручную | Add manually |
| Edit value (audited) | `act.editValue` | Dəyəri düzəlt | Исправить значение | Edit value |
| Retry send | `act.retry` | Yenidən göndər | Отправить снова | Resend |
| Dismiss update banner | `act.later` | Sonra | Позже | Later |
| Disconnect PC from ERA | `act.disconnect` | ERA-dan ayır | Отключить от ERA | Disconnect from ERA |
| Confirm and send (confirm mode) | `act.confirmAndSend` | Təsdiq et və göndər | Подтвердить и отправить | Confirm and send |
| Recall from buffer | `act.recall` | Geri al | Отозвать | Recall |
| Move to another patient (ERA) | `act.moveToPatient` | Başqa pasiyentə köçür | Перенести другому пациенту | Move to another patient |
| Revert to original version | `act.revertVersion` | Əvvəlkinə qaytar | Вернуть исходную | Revert |
| Modal confirm / cancel | `act.confirm` / `act.cancel` | Təsdiq et / Ləğv et | Подтвердить / Отмена | Confirm / Cancel |
| Close window (aria only) | `aria.windowClose` | Pəncərəni bağla | Закрыть окно | Close window |

## States and toasts

| Key | az | ru | en |
|---|---|---|---|
| `state.archivedAuto` | Avtomatik arxivləndi | Архивировано автоматически | Auto-archived |
| `state.archivedCheckout` | Pasiyent çıxış edib | Пациент выписан | Patient checked out |
| `state.archived` | Arxivləndi | В архиве | Archived |
| `toast.archived` | Arxivə göndərildi ✓ | Отправлено в архив ✓ | Archived ✓ |
| `toast.addedToOrder` | Sifarişə əlavə edildi ✓ | Добавлено к заказу | Added to order ✓ |
| `toast.idChanged` | ID dəyişdirildi ✓ | ID изменён ✓ | ID changed ✓ |
| `toast.sentToBuffer` | Bazaya göndərildi ✓ | Отправлено в буфер ✓ | Sent to buffer ✓ |
| `toast.alreadyInBuffer` | Artıq buferdədir | Уже в буфере | Already in the buffer |
| `toast.reverted` | Əvvəlkinə qaytarıldı ✓ | Возвращено к исходной ✓ | Reverted ✓ |
| `toast.recalled` | Geri alındı ✓ | Отозвано ✓ | Recalled ✓ |
| `toast.moved` | Başqa pasiyentə köçürüldü ✓ | Перенесено другому пациенту ✓ | Moved to another patient ✓ |
| `toast.confirmHeld` | Təsdiq gözlənilir | Ожидает подтверждения | Waiting for confirmation |
| `state.inBuffer` | Buferdə | В буфере | In the buffer |
| `state.pendingConfirm` | Gözləyir | Ожидает подтверждения | Waiting for confirmation |
| `state.recalled` | Geri alındı | Отозвано | Recalled |
| `state.amended` | Nəticə düzəldilib | Результат исправлен | Result amended |
| `state.sentFilter` | Göndərildi | Отправлено | Sent |
| `mode.confirm` | Təsdiq ilə | С подтверждением | Confirm |
| `mode.auto` | Avtomatik | Автоматически | Auto |

## Terms and tray

| Key | az | ru | en |
|---|---|---|---|
| `term.result` | nəticə | результат | result |
| `term.buffer` | Aralıq baza | Промежуточная база | Result buffer |
| `term.unmatched` | Uyğunsuz nəticələr | Несопоставленные результаты | Unmatched results |
| `term.attention` | Diqqət | Требует внимания | Needs attention |
| `term.patientBoard` | Pasiyent lövhəsi | Доска пациентов | Patient board |
| `term.history` | Tarixçə | История | History |
| `term.incoming` | Gələnlər | Входящие | Incoming |
| `tray.openWindow` | Pəncərəni aç | Открыть окно | Open window |
| `tray.quit` | Proqramdan çıx | Выйти | Quit |

Do not show «sətir» / «satır» to users; use `term.result` («nəticə»).

## Unmatched reasons

| Code | az | ru | en | Primary action | In ⋯ menu |
|---|---|---|---|---|---|
| `no_id` | ID yoxdur | Нет ID | No ID | Edit ID + `act.saveId` | `act.archive` |
| `bad_id` / `bad_format` | ID tanınmadı | ID не распознан | ID not recognized | Edit ID + `act.saveId` | `act.archive` |
| `not_collected` | Nümunə qəbul edilməyib | Материал не принят | Sample not accepted | `act.acceptSample` | `act.addToOrder`, `act.changeId`, `act.archive` |
| `no_patient_orders` | Açıq sifariş yoxdur | Нет открытого заказа | No open order | `act.addToOrder` or hint | `act.changeId`, `act.archive` |
| `ambiguous` | Bir neçə uyğun sifariş | Подходит несколько заказов | Several matching orders | `act.addToOrder` (pick) | `act.archive` |
| `conflict` | Dəyərlər fərqlənir | Значения расходятся | Values differ | `act.chooseValue` | — |
| `unrecognized_test` | Test tanınmadı | Тест не распознан | Test not recognized | `act.mapCode` | `act.archive` |
| `no_patient` | Pasiyent tapılmadı | Пациент не найден | Patient not found | `act.changeId` | `act.archive` |

i18n keys: `reason.no_id`, `reason.bad_id`, `reason.bad_format`, `reason.not_collected`, `reason.no_patient_orders`, `reason.ambiguous`, `reason.conflict`, `reason.unrecognized_test`, `reason.no_patient`.

## Archive reasons

| Code | az | ru | en | Set by |
|---|---|---|---|---|
| `qc` | QC / kalibrasiya | QC / калибровка | QC / calibration | operator |
| `repeat` | Təkrar ölçmə | Повторное измерение | Repeat run | operator |
| `wrongSample` | Səhv nümunə | Не тот образец | Wrong sample | operator |
| `other` | Digər | Другое | Other (comment required) | operator |
| `auto_stale` | Avtomatik arxivləndi | Архивировано автоматически | Auto-archived | system |
| `checkout` | Pasiyent çıxış edib | Пациент выписан | Patient checked out | system |

i18n keys: `closeReason.qc`, `closeReason.repeat`, `closeReason.wrongSample`, `closeReason.other`, `closeReason.auto_stale`, `closeReason.checkout`.

## Lab order status (never show enum)

| Enum | az | ru | en |
|---|---|---|---|
| ORDERED | Sifariş verilib | Назначен | Ordered |
| COLLECTED | Nümunə qəbul edilib | Материал принят | Sample accepted |
| IN_PROGRESS | İcradadır | В работе | In progress |
| RESULT_READY | Nəticə hazırdır | Результат готов | Result ready |
| PUBLISHED | Dərc edilib | Опубликован | Published |
| COMPLETED | Tamamlanıb | Завершён | Completed |
| CANCELLED | Ləğv edilib | Отменён | Cancelled |

i18n keys: `orderStatus.ORDERED`, … `orderStatus.CANCELLED`.

## Distribution state (`distState`)

| Code | az | ru | en |
|---|---|---|---|
| PENDING | Gözləyir | Ожидает | Pending |
| DISTRIBUTED | Sifarişdədir | В заказе | In order |
| STORED | Sifarişsiz saxlanılır | Хранится без заказа | Stored, no order |
| WAITING_PAYMENT | Ödəniş gözlənilir | Ждёт оплаты | Awaiting payment |
| UNMATCHED | Uyğunsuz | Несопоставлено | Unmatched |
| AMBIGUOUS | Bir neçə uyğun sifariş | Подходит несколько заказов | Several matching orders |
| CONFLICT | Dəyərlər fərqlənir | Значения расходятся | Values differ |
| UNRECOGNIZED | Test tanınmadı | Тест не распознан | Test not recognized |
| IGNORED | Nəzərə alınmır | Не учитывается | Ignored |
| CLOSED | Arxivləndi | В архиве | Archived |
| AWAITING_SEND | Göndərmə gözləyir | Ждёт отправки | Awaiting send |

i18n keys: `distState.PENDING`, … `distState.CLOSED`, `distState.AWAITING_SEND`.

## Panel send UI (v0.4.6)

| Key / term | az | ru | en |
|---|---|---|---|
| item WAITING | Gözləyir | Ожидает | Waiting |
| item PARTIAL | Qismən | Частично | Partial |
| item READY | Hazır | Готово | Ready |
| item SENT | Göndərildi | Отправлено | Sent |
| item SENT_PARTIAL | Qismən göndərildi | Частично отправлено | Partially sent |
| `act.sendPanel` | Göndər | Отправить | Send |
| `act.sendReady` | Hazır olanları göndər | Отправить готовые | Send ready panels |
| `act.correct` | Düzəliş | Исправление | Correction |
| `term.unordered` | Sifarişsiz | Без заказа | Unordered |
| `term.repeat` | təkrar | повтор | repeat |
| `term.serverPolicy` | Server siyasəti | Политика сервера | Server policy |
| mode MANUAL | Əl ilə | Вручную | Manual |
| mode AUTO | Avtomatik | Автоматически | Automatic |
| policy unknown | Məlum deyil (server cavab vermir) | Неизвестно (нет ответа сервера) | Unknown (server not responding) |
| doctor wait | Göndərildi · həkim təsdiqi gözlənilir | Отправлено · ждёт подтверждения врача | Sent · awaiting doctor validation |

## Storage policy (§3.H)

Configurable defaults (not hard-coded forever in UI copy):

- **Incoming journal («Gələnlər»):** default visible window **72 hours**; older rows in local archive up to **30 days** (same thresholds).
- **Auto-archive open unmatched without ID:** **72 hours** since receive (`auto_stale` / `state.archivedAuto`); any ID edit or comment resets the timer.
- **Checkout:** auto-archive open unmatched when visit closed (`checkout` / `state.archivedCheckout`); rows already in buffer (`buferdə`) are not archived by this rule.
- **Local purge:** connector local archive and journal copy **30 days**, then delete **on the PC only**; server `LabRawResult` and raw frames are never deleted.

**Not active as product thresholds (legacy v0.3.2 / v0.4):** highlight-at-24h-only lifecycle, auto-archive at **7 days**, retention **90 days** — replaced by **72h / 30d** and checkout rule above. Existing DB columns (`lisUnmatchedAutoArchiveDays`, `lisUnmatchedRetentionDays`) are not altered; **cron, `GET /api/lis/policy`, connector config, and agent maintenance read `lisUnmatchedAutoArchiveHours` / `lisUnmatchedLocalRetentionDays` / `lisUnmatchedArchiveOnCheckout`**. Stay close (`closeEpisodes`) archives OPEN unmatched by patient PID when the checkout toggle is on.

Legacy keys (`btn.close`, `btn.rebind`, `linkToOrder`, `unmatched.closeTitle`, `toast.closed`, `unmatched.autoClosed`, `updateDismiss`, `unpair`, …) are phased out in favor of this glossary.

## Desktop shell v0.4.2 (menu / status / dialogs)

| Key | az | ru | en | Note |
|---|---|---|---|---|
| `tab.board` | Lövhə | Доска | Board | short tab |
| `tab.unmatched` | Uyğunsuz | Несопоставленные | Unmatched | + (N) |
| `tab.incoming` | Gələnlər | Входящие | Incoming | |
| `techMode` | Texnik rejimi **[ревью]** | Режим техника | Technician mode | was Servis rejimi |
| `pinSet` | PIN təyin et **[ревью]** | Задать PIN | Set a PIN | |
| `menu.file` … `menu.help` | Fayl / Görünüş / Cihazlar / Alətlər / Parametrlər / Kömək **[ревью]** | Файл / Вид / Приборы / Сервис / Параметры / Справка | File / View / Devices / Tools / Settings / Help | |
| `dlg.ok` / `dlg.cancel` / `dlg.apply` | Tamam / Ləğv et / Tətbiq et | ОК / Отмена / Применить | OK / Cancel / Apply | |
| `era.connected` … `era.serverError` | Bağlı / Oflayn / … / Server xətası **[ревью]** | Подключено / Офлайн / … / Ошибка сервера | Connected / Offline / … / Server error | status bar |
| `pipeline.*` | Cihazdan gəldi → … **[ревью]** | Пришло с прибора → … | Received → … | Gələnlər |
| `act.copyRaw` | Xamı köçür **[ревью]** | Копировать сырое | Copy raw | Incoming drawer |
| `dlg.queue/audit/eventLog/packets/about.title` | Növbə / Audit jurnalı / … | Очередь / Аудит / … | Queue / Audit / … | menu dialogs |
| `preview.tests` | analiz | анализов | tests | Incoming preview count |
| `urlResolved` / `urlResolveFail` | ERA ünvanı tapıldı / … | Адрес ERA найден / … | ERA address resolved / … | v0.4.3 login resolve |
| checkout grace | (policy) 24 saat | 24 часа | 24 hours | `lisUnmatchedCheckoutGraceHours` |
| `th_allow` | İcazə **[ревью]** | Разрешённые адреса | Allowed addresses | was Allow |
| `export` | İxrac | Экспорт | Export | was Export in az |

## Desktop shell v0.4.4 (menu polish)

| Key | az | ru | en | Note |
|---|---|---|---|---|
| `menu.file.exportCsv` | İxrac CSV… **[ревью]** | Экспорт CSV… | Export CSV… | visible table export |
| `menu.file.print` | Çap… **[ревью]** | Печать… | Print… | Ctrl+P |
| `menu.file.diagnostics` | Diaqnostika paketini saxla… **[ревью]** | Сохранить пакет диагностики… | Save diagnostics package… | also under Kömək |
| `menu.file.logout` | Növbəni bitir | Завершить смену | End shift | ends session only; confirm `logoutConfirm` |
| `menu.file.quit` | Proqramdan çıx | Выход из программы | Quit application | Alt+F4; stops app |
| `logoutConfirm` | Növbəni bitirmək istəyirsiniz? | Завершить смену? | End your shift? | not `quitConfirm` |
| `menu.view.board` / `unmatched` / `incoming` | Lövhə / Uyğunsuz / Gələnlər **[ревью]** | Доска / … | Board / … | Ctrl+1/2/3 |
| `menu.view.language` | Dil **[ревью]** | Язык | Language | submenu az/ru/en |
| `menu.view.scale` | Miqyas **[ревью]** | Масштаб | Zoom | 100 / 125 / 150 % |
| `menu.view.fullscreen` | Tam ekran **[ревью]** | Полный экран | Full screen | F11 |
| `menu.devices.portStatus` | Port / dinləyici vəziyyəti **[ревью]** | Порт / состояние слушателя | Port / listener status | replaces duplicate listeners in Parametrlər |
| `menu.devices.testConnection` | Test bağlantısı **[ревью]** | Проверка связи | Test connection | tech mode |
| `menu.devices.restart` | Cihazı yenidən başlat **[ревью]** | Перезапустить прибор | Restart device listener | tech mode |
| `menu.devices.releaseMode` | Göndərmə rejimi **[ревью]** | Режим отправки | Release mode | per device |
| `menu.tools.techMode` | Texnik rejimi **[ревью]** | Режим техника | Technician mode | toggle |
| `menu.tools.resync` | Yenidən göndər **[ревью]** | Отправить снова | Resend queue | from queue window |
| `menu.settings.program` / `connection` / `export` | Proqram parametrləri / Bağlantı / İxrac və arxiv | Параметры программы / … | Program / Connection / Export | 3 consolidated settings dialogs |
| `menu.help.shortcuts` | Qısayollar **[ревью]** | Горячие клавиши | Keyboard shortcuts | |
| `menu.disabled.*` | Texnik rejim / sessiya / boş cədvəl **[ревью]** | … | … | disabled tooltips |
| `boardApiStale` | Server API köhnədir… **[ревью]** | API сервера устарел… | Server API is outdated… | handshake banner |
| `boardSelectPatient` | Siyahıdan pasiyent seçin **[ревью]** | Выберите пациента… | Select a patient… | empty detail pane |

## Board and unmatched (v0.4.7)

| Key / term | az | ru | en | Note |
|---|---|---|---|---|
| `board.sendAll` | Hamısını göndər | Отправить всё | Send all | patient header; replaces `board.sendAllReady` |
| `board.itemStatus.noDefinition` | Tərkib verilməyib | Состав не задан | No composition | catalog has no analytes |
| `board.serverStale` | ERA serveri hələ panel göndərişi olan versiyaya yenilənməyib | Сервер ERA ещё не обновлён… | ERA server is not yet updated for panel send | missing `board.panelStatus` |
| `board.sampleNotMarked` | Nümunə klinikada götürülmüş kimi qeyd olunmayıb | Образец в клинике не отмечен как взятый | Sample not marked collected | info only, ORDERED is sendable |
| `board.noDefinition` | Panelin tərkibi kataloqda verilməyib | Состав панели не задан в каталоге | Panel composition is not defined | |
| `unmatched.explain` | Burada avtomatik göndərilə bilməyən nəticələrdir… | Здесь результаты, которые нельзя отправить автоматически… | Results that cannot be sent automatically… | Uyğunsuz is ID or unrecognized code only |
| `unmatched.movedToBoard` | Lövhəyə köçürülüb | Перенесено на доску | Moved to the board | close reason `moved_to_board` |
| `btn.assignCode` | Kod təyin et | Назначить код | Assign code | `no_codes` / `rejected_code` |
| `incoming.fix` / `incoming.openBoard` | Düzəlt / Lövhə-də aç | Исправить / Открыть на доске | Fix / Open on the board | Gələnlər drawer |
| `unit.perField` | görmə sahəsində | в поле зрения | per field of view | tooltip for `g/s` and `n/s` |
| `tech.pinTitle` | PIN-kod | PIN-код | PIN | Texnik rejimi unlock, not program settings |
| `listeners.localHint` | Dinləyicilər bu kompüterdəki lokal vəziyyəti göstərir | Слушатели показывают локальное состояние | Listeners show the local state on this computer | config comes from the server |
| `settings.tab.general` | Ümumi | Общие | General | |
| `settings.tab.security` | Təhlükəsizlik | Безопасность | Security | PIN change only |