# UAT ERA Lab Connector 0.4.3

Коннектор **0.4.3** + Orchestrator resolve + Clinic checkout grace. База: [`docs/era-lab-connector-v0.4.3-quit-url-checkout-cursor-prompt.md`](../../docs/era-lab-connector-v0.4.3-quit-url-checkout-cursor-prompt.md).

## Чеклист

1. ✕ прячет в трей; слушатели живы; окно возвращается из трея.
2. «Proqramdan çıx» из трея → подтверждение (приём остановится) → OK → процесс исчезает; повторный запуск exe открывает новое окно.
3. Fayl → Çıxış — тот же диалог и полный выход.
4. Отмена в диалоге не останавливает приём и не выходит.
5. На входе 6-значный ID организации подставляет URL клиники; в Texnik rejimi URL можно сменить; неверный код — ошибка, не падение.
6. После выката: завершение визита + grace → Uyğunsuz в архиве «Pasiyent çıxış edib»; CONFLICT остаётся; стационар DISCHARGED и фактический checkout санатория — так же; плановая дата без departure — нет архива.

После совместного выката: heartbeat 200, регистрация без 500 (из v0.4.2).
