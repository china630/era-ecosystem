# UAT — ERA Lab Connector operator update (v0.4-update)

Проверка обновления **только по кнопке оператора** (без авто-апдейта). Нужны: clinic migrate `20261202180000_lis_connector_update`, опубликованный релиз (SA), paired коннектор `0.4.0+`.

1. Релиз опубликован → после check (старт / 6 ч / «Yeniləmələri yoxla») баннер появляется, пока приём молчит; `×` скрывает на 24 ч (бейдж/точка остаётся).
2. Идёт приём с прибора (пакет &lt; 2 мин / connected) → в модалке кнопка «İndi yenilə» неактивна + предупреждение.
3. Без галочки — нельзя обновить; с галочкой (+ PIN если есть) — swap exe, данные/`data/` и очередь на месте, тост success.
4. Битый SHA/подпись → баннер не появляется, `update/report` status `failed`.
5. Новая версия падает на `--post-update` health → автооткат `.old.exe`, report `rolled_back`, баннер/тост отката; эта сборка не предлагается снова.
6. `pinnedVersion` у лаборатории = текущая → `available:false`, обновление не предлагается.
7. Без сети → проверка молча пропускается, приём не страдает.

## Ops notes

- Подпись: ed25519 над `sha256|version` (hex lowercase). Публичный ключ вшит в exe (`internal/core/update/dev_public.pem`); private PEM — в `system_config` key `lis_update.ed25519_private_key_pem` или передаётся в SA publish.
- Бинарники: каталог `system_config` `lis_update.storage_dir` (иначе `cwd/data/lis-connector-releases`).
- Authenticode (signtool) — вне волны; в build-скрипте место закомментировано.
