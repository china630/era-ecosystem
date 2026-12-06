# UAT ERA Lab Connector 0.4.0 (краткий чеклист)

Коннектор **0.4.0** + ERA Clinic (буфер `LabRawResult`, веб-LIS §10). См. [`docs/era-lis-v0.4-spec.md`](../../docs/era-lis-v0.4-spec.md) §12.

## Миграции прод (ERA)

1. Применить runbook [`docs/era-lis-v0.4-prod-migration-runbook.md`](../../docs/era-lis-v0.4-prod-migration-runbook.md): коннекторы, `lab_raw_result`, глоссарий, `label_code`.
2. После деплоя: «Kod yarat» / регистрация ПК → PENDING → ACTIVE; ошибки без текста Prisma.
3. `GET /api/lis/v1/config` → `capabilities` содержит `raw-results`.

## Веб-LIS (выборочно)

4. Меню **Laboratoriya / LIS** — коннекторы, Uyğunsuz, Tətbiq olunmamış, этикетки.
5. Заказ: шаги, «Nümunə götür» без авто-открытия этикетки; округление 56.672 → 56.7.
6. Буфер: результат с прибора → `LabRawResult` → раскладка в заказ / UNRELEASED / Uyğunsuz.

## Коннектор 0.4.0

7. **Версия** — `0.4.0` в about, tray, User-Agent, verify-exe.
8. **Вход** — после перезапуска снова логин/пароль/org (6 цифр) последним; TTL 4 ч; черновики UI не сбрасываются при истечении (повторный вход).
9. **Приём** — без входа капчур и outbox; отправка в буфер по машинному токену при ACTIVE.
10. **Отправка** — `POST /api/lis/v1/raw-results` (machine) / `POST /api/lis/raw-results` (сессия); все строки, `unitConverted:false`; fallback на legacy только если нет `raw-results` в capabilities.
11. **URL** — без хардкода clinic; override в настройках → cache → control plane (`TODO(verify)` launch-url) → «Server ünvanı təyin edilməyib».
12. **UDP Finecare** 8001/20035 выключены по умолчанию; opt-in в настройках.
13. **Pasiyent lövhəsi** — `GET /api/lis/patients/:ref/board` при входе; без pair — баннер, форма доступна.
14. **Uyğunsuz v0.3.2** — ID daxil et / Bağla / архив / offline — без регрессии.
15. Кнопки через `ui/Button`, тосты через `ui/Toast`.
16. **Parametrlər** — карточки (ERA / General / ID / Paths); listeners только в **Servis**.
17. **apiUrl** — пробелы trim; `invalid_api_url` человекочитаемо; badge «Yalnız qəbul» только в capture-only.
18. **Tray** — Hide в трей; клик → UnMinimise/Restore/Show; autostart HKCU Run `--minimized`.
19. **Clinic board** — `/lis/patient-board` (LIS buffer desk; own nav). `/lab-orders` Open/Eye/create → `LabOrderWorkflowModal` (direct `LabResult`/BL). Migrate `20261204100000_*` + `node prisma/load-instrument-analyte-aliases.mjs` на стенде.