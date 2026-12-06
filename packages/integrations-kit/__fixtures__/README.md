# Integrations-kit recorded fixtures

Convention mirrors lab-connector frames:

- Path: `__fixtures__/<provider>/<event>.json` (+ optional `<event>.expected.json` for normalised shape).
- Anonymise names, IDs, phones, emails, card/IBAN. Do not alter business amounts, currencies, or event type codes needed for parsing.
- Use `scripts/anonymize-fixture.mjs` with a JSON token map.
- Folder-driven specs should pick up new files without code changes.

Do not commit live customer webhook payloads without anonymisation.
