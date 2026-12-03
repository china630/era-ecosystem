# Wholesale — Product Readiness Matrix (one screen)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.4  
**Purpose:** answer «readiness / can we show / sell?».  
**Not the same as** [`Wholesale-Implementation-Matrix.md`](./Wholesale-Implementation-Matrix.md) (= Scaffold BE / AC only).  
**Not** [`READINESS_MATRIX.md`](../READINESS_MATRIX.md) (engineering API/DELIVERY %).

**Sources:** Sprint-Index · Implementation-Matrix · UAT-SMOKE · COVERAGE · Pilot · [`docs/editions/wholesale.yaml`](../editions/wholesale.yaml)

**Legend:** ✅ · 🟡 · ❌/`[ ]` · ⏸ external · `n/a`  
**Row rollup** = worst(Gate, BE, UI, Demo/TE, Pilot lab, Pilot field) — not BE alone.

**Closeout (2026-12-01 az/ru nav keys):** Gate / BE / UI / Demo / Pilot / Sell unchanged. Filled `nav.home/orders/pickLists/settings/logout` (+ siblings) — MISSING_MESSAGE fix only; not SHOW/SHIPPED. `wholesale.yaml` untouched. CI/CD pause cleared 2026-12-01 — next шип + пуш rebuilds/deploys wholesale. `era-readiness-matrix` N/A.

**Closeout (2026-11-10 access denied):** A missing screen grant opens `/access-denied`. Scaffold stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged. Edition yaml untouched.

**Closeout (2026-11-10 entity grid):** `/admin/access` is an entity × View / Change / Operate / Admin grid. Catalog v2 copies a read key once from the write key; GET uses the read key. RBAC row stays API / SCREEN. Scaffold stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged. Edition yaml untouched.

**Closeout (2026-08-17 Green Scaffold BE Wave 1):** Scaffold BE ✅ (TENANT excl.). UI / Demo / Pilot / Sell unchanged — do **not** claim GA; edition stays `mvp`.

---

## Line summary (SSOT readiness)

| Edition | Gate | Scaffold BE | UI | Demo / TE | Pilot lab | Pilot field | Edition | Sell / show |
|---------|------|-------------|----|-----------|-----------|-------------|---------|-------------|
| **Wholesale** | ✅ | ✅ | 🟡 | 🟡 | [ ] | [ ] | `mvp` | do not claim GA — pilot open |

---

## UI (short)

**UI class rollup:** SCREEN — [UI-COVERAGE-BOARD.md](./UI-COVERAGE-BOARD.md). This table is sell/show; «is there a screen?» lives on the board.

| Surface | Path | Level |
|---------|------|-------|
| Orders | `/orders` | 🟡 |
| Pick lists | `/pick-lists` | 🟡 |
| Access matrix | `/admin/access` | 🟡 SCREEN (WS-RBAC-01; not SHOW) |

Import-order admin now follows the modal CRUD playbook; due dates render `дд.мм.гггг`. Demo/TE stays 🟡 until live sign-off.

**Having routes ≠ UI ready for sell.** Demo/TE stays 🟡 until live sign-off. HEADLESS lines use `n/a` with reason.

---

## Pilot / field

| Item | Status | Evidence |
|------|--------|----------|
| Lab RT (UAT-SMOKE) | [ ] | `era-wholesale/doc/UAT-SMOKE.md` |
| Field checklist | [ ] | — |
| Partner / customer sign-off | [ ] | — |

---

## Sell / show rules

- Edition column copies `docs/editions/wholesale.yaml`.
- Sell text must not contradict the worst layer above.
- Forbidden: «ready» / «GA» while Pilot field open or Demo ❌.
- Forbidden: «SHARED / multi-tenant Wholesale SaaS pool» — AC-WS-TENANT 🟡 (schema+filter ≠ live pool); stays out of BE rollup.
