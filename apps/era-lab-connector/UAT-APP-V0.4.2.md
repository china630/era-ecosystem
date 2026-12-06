# UAT ERA Lab Connector 0.4.2

Коннектор **0.4.2** + ERA Clinic (буфер, версии, политика 72ч/30д). База: [`docs/era-lab-connector-v0.4.2-desktop-ui-cursor-prompt.md`](../../docs/era-lab-connector-v0.4.2-desktop-ui-cursor-prompt.md). Словарь: [`docs/era-lis-ui-glossary.md`](../../docs/era-lis-ui-glossary.md).

## Чеклист

1. Вход: «Daxil ol» сразу синяя с белым текстом (не только hover); disabled — серый фон, тёмный текст; Enter с любого поля; показ пароля; Caps Lock; инлайн-ошибка; «Təşkilatı dəyiş» вторичная; «Yalnız qəbul» — мелкая ссылка.
2. Нет левого меню и языков в шапке; меню Fayl/Görünüş/…; тулбар; F5; язык из «Ümumi».
3. Вкладки Lövhə / Uyğunsuz (N) / Gələnlər. Lövhə: только пациенты с результатами за день; master-detail без «Yüklə»; одна строка на аналит; чипы не STORED/DISTRIBUTED; имя прибора; история.
4. Строка состояния: приём, точки приборов, ERA (в т.ч. Server xətası при heartbeat fail), очередь, Diqqət, техрежим, пользователь, v0.4.2. Жёлтых баннеров нет. Критическая плашка — только ERA down + растущая очередь.
5. Texnik rejimi по PIN; без PIN — «PIN təyin et».
6. Диалоги Tamam/Ləğv et/Tətbiq et; ERA cihazı заполнен после fetch; Finecare UDP opt-in; живое превью ID; язык в Ümumi.
7. Gələnlər: пайплайн + ящик raw; Hadisə jurnalı (меню Alətlər) — события/heartbeat.
8. confirm/auto, правка ID, Geri al — по UAT v0.4.1 в этом UI.
9. Нет English/enum утечек в az/ru; даты по языку UI.
10. Трей 10× и второй запуск — регресс v0.4.1.

После совместного выката клиники (§10 промпта): heartbeat 200, регистрация без 500.
