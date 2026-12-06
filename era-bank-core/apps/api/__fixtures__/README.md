# Bank-core payment / statement fixtures

Convention:

- Path: `__fixtures__/payments/<source>/<case>.<ext>` + `<case>.expected.json` describing posted lines / status.
- Anonymise account holders, IBANs (keep format with fake digits), phones. Keep amounts, currencies (AZN), and clearing codes intact.
- Use `scripts/anonymize-fixture.mjs`.
- Prefer recorded clearing/SWIFT samples over invented ones once importers are identified.

Docs only in Phase 1 — no importer wiring yet.
