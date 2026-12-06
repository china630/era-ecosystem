# Bank — Product Readiness Matrix (one screen)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.4  
**Purpose:** answer «readiness / can we show / pilot / sell?» for the **declared** Bank edition **and** each `banking_*` module.  
**Not the same as** [`Bank-Implementation-Matrix.md`](./Bank-Implementation-Matrix.md) (= Scaffold BE / AC only).  
**Not** [`READINESS_MATRIX.md`](../READINESS_MATRIX.md) (engineering API/DELIVERY %).  
**Not** [`Bank-Capability-Inventory.md`](./Bank-Capability-Inventory.md) (IN/PARTIAL/OUT scope boundary — use when asked «чего нет в АБС»).  
**BE waves:** [`Bank-BE-Roadmap.md`](./Bank-BE-Roadmap.md).

**Sources:** Sprint-Index · Implementation-Matrix · Capability Inventory · UAT-SMOKE · COVERAGE · Pilot · [`docs/editions/bank.yaml`](../editions/bank.yaml)

**Legend:** ✅ · 🟡 · ❌/`[ ]` · ⏸ external · `n/a`  
**Row rollup** = worst(Gate, Scaffold BE, UI, Demo/TE, Pilot lab, Pilot field) — not BE alone.  
**Line rollup** = worst across **all** module rows in § Modules × layers.

**Closeout (2026-12-06 DBO auth):** Customer OTP and access-token claims hardened. No screen class change. Live ASAN stays BLOCKED / DECLARED. **Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [x] / Pilot field [ ] / Edition `mvp` / Sell unchanged.** Rollup unchanged (Pilot field open; ≠ ga). `bank.yaml` `pilot_ready: false` untouched. `era-readiness-matrix` N/A. Not a full commercial CBS claim.

**Closeout (2026-11-26 MFI meeting date):** `/mfi` default date is the Baku calendar day. Leasing / MFI stays **SCREEN** 🟡 (not SHOW). Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [x] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Rollup unchanged. `bank.yaml` `pilot_ready: false` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 posting lock org filter):** Account and nostro `FOR UPDATE` filters `organization_id`. No screen change. AC-BNK-CORE stays Scaffold ✅. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [x] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Rollup unchanged. `bank.yaml` `pilot_ready: false` untouched. `era-readiness-matrix` N/A. Not a full commercial CBS claim.

**Closeout (2026-11-10 access denied):** A missing screen grant opens `/access-denied`. AC-BNK-RBAC stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged. Edition yaml untouched.

**Closeout (2026-11-10 entity grid):** `/admin/access` is an entity × View / Change / Operate / Admin grid. No new permission keys. AC-BNK-RBAC stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged. Edition yaml untouched.

**Closeout (2026-11-25 CBS-gap + audit diamond):** Engine depth + Inventory honesty + money/stub/ADR fixes + EOD hold recompute. UI: leasing/MFI/prudential/DBO prepay → **SCREEN** (UAT open → not SHOW). **Gate / Scaffold BE rollup / Demo / Pilot lab / Pilot field / Sell unchanged** — still `mvp`, `pilot_ready: false`, ≠ ga; do not sell SCAFFOLD/PARTIAL as full ABS. Live AZIPS/cards/ASAN BLOCKED. Edition [`bank.yaml`](../editions/bank.yaml). ADR [`docs/adr/bank/`](../adr/bank/README.md).

**Second-pass closeout (2026-11-25):** MM open nostro parity; BFF `leasing`/`mfi`→`LOANS_*`. Leasing/MFI stay **SCREEN** 🟡 (not SHOW). **Gate / BE / UI rollup / Demo / Pilot / Sell / edition unchanged** (`mvp`, `pilot_ready: false`).

**Waves 2–4 closeout (2026-11-25):** IFRS16/MFI/ECL/CKR/OB/outbox/MIS/YAML/ADIF lab deepen + ASAN fail-closed honesty. Leasing/MFI stay **SCREEN** 🟡. **Gate / BE / UI rollup / Demo / Pilot / Sell / edition unchanged** (`mvp`, `pilot_ready: false`). No Scaffold ✅ uplift.

**Audit-v2 remediations (2026-11-25):** ümidsiz write-off on prudential SCREEN; CAP-DBO-OB demoted PARTIAL (Inventory). **Gate / BE / UI / Demo / Pilot / Sell / edition unchanged** — still `mvp`, `pilot_ready: false`; rails/cards BLOCKED.

**Wave 1 code closeout (2026-11-25):** P0/P1-7/P1-9/P2-6 engine+ops/DBO depth. CBAR category on loans/portfolio stays **SCREEN** (not SHOW). Second-pass: `/risk/collateral-items` (RISK_READ), CBAR templates from institution pack. **Gate / Scaffold BE / UI / Demo / Pilot / Sell / edition unchanged** — still `mvp`, `pilot_ready: false`; no sell uplift; partner rails/cards/XSD BLOCKED.

**Audit-v3 remediations (2026-11-25):** money/SoD/contract fixes only (`collectSheet`, lease accrue, `mulRateRound`, ümidsiz human SoD, Nest DBO leasing BFF verified). Leasing/MFI/prudential stay **SCREEN** 🟡. **Gate / Scaffold BE / UI / Demo / Pilot / Sell / edition unchanged** (`mvp`, `pilot_ready: false`). ADR [`BANK-AUDIT-2026-11-25-v3.md`](../adr/BANK-AUDIT-2026-11-25-v3.md) §7.

---

## Line summary (SSOT readiness)

| Edition | Gate | Scaffold BE | UI | Demo / TE | Pilot lab | Pilot field | Edition | Sell / show |
|---------|------|-------------|----|-----------|-----------|-------------|---------|-------------|
| **Bank** | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` (`pilot_ready: false`) | **Full commercial CBS** — FC/XO lab depth shipped; YC-E adapters ready; Pilot field / `pilot_ready` ⏸ partner; ≠ ga |

Channel line: [`Bank-DBO-Product-Readiness-Matrix.md`](./Bank-DBO-Product-Readiness-Matrix.md).

---

## Modules × layers (SSOT)

Same columns as the line. Use **this** table when asking readiness of a module — not Inventory IN/OUT and not AC alone.

| Module | Gate | Scaffold BE | UI | Demo / TE | Pilot lab | Pilot field | Edition | Sell / show |
|--------|------|-------------|----|-----------|-----------|-------------|---------|-------------|
| `banking_core` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot ops / kernel |
| `banking_deposits` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot |
| `banking_loans` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot; AKB/ECL **live/cert** ⏸ |
| `banking_payments` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot; rails **live** ⏸ |
| `banking_cards` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot; gateway mock → YC-E2 |
| `banking_aml` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot; sanctions feed BLOCKED |
| `banking_treasury` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot; not markets FO |
| `banking_regreporting` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot; CBAR submit ⏸ |
| `banking_risk` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot; **methodology=lab**, not certified |
| `banking_dbo` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | see DBO Product-Readiness (channel) |
| `banking_trade` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot ops; SWIFT **stub** (not live) |
| `banking_collections` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot ops SoD |
| `banking_cash` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot cash desk / fees+SDB |
| `banking_islamic` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot ops; DBO read-only thin |
| `banking_wealth` | ✅ | ✅ | ✅ | ✅ | [x] | [ ] | `mvp` | lab-pilot thin custody; no FO/CSD |

**How to read**

- Scaffold BE ✅ comes from Implementation-Matrix AC for that surface (with negative path).  
- UI ✅ = ops/DBO screens in UAT-SMOKE / TE pack for that module.  
- Demo / TE and Pilot lab use Bank TE + Pilot lab signoffs (full envelope after UI waves).  
- Pilot field and edition `ga` / `pilot_ready` stay closed until YC-E7 (+ applicable live YC-E*).

---

## UI (short)

**UI class rollup:** SHOW (lab) — BANK-REF-01 snapshot is **HEADLESS** — [UI-COVERAGE-BOARD.md](./UI-COVERAGE-BOARD.md). This table is sell/show; «is there a screen?» lives on the board.

| Surface | Path | Level |
|---------|------|-------|
| Teller / ops | `era-bank` ops | ✅ lab — civil dates on deposits, loans, postings, treasury, and ECL render `дд.мм.гггг`; remaining date fields are `DatePicker`. Does not move Gate, UI ✅, Demo ✅, Pilot field, or edition |
| Product Factory | `/admin/product-factory` | ✅ lab |
| Risk capital / ECL | `/risk/capital`, `/risk/ecl`, `/risk/prudential` | ✅ lab (`methodology=lab`; prudential SCREEN + ümidsiz WO button, not SHOW) |
| Leasing / MFI | `/leasing`, `/mfi` + DBO `/leasing` schedule | 🟡 SCREEN — IFRS16/MFI collection lab; meeting date default Baku; UAT open → not SHOW |
| Cash / fees / SDB | `/cash`, `/fees` | ✅ lab |
| Payments tails | `/payments/extras` | ✅ lab |
| Collections | `/collections` | ✅ lab |
| Trade | `/trade` | ✅ lab (SWIFT stub) |
| Islamic / wealth | `/islamic`, `/wealth` | ✅ lab |
| AML cases / card disputes / 3DS ops | `/aml/cases`, `/cards/disputes`, `/cards/3ds` | ✅ lab |
| Loans deep | `/loans/applications`, `/loans/credit-lines` | ✅ lab |
| Access matrix | `/admin/access` | 🟡 SCREEN (BANK-RBAC-01; not SHOW) |

**Having routes ≠ field-ready.** Sell/show: mvp Full CBS program until PARTIAL→IN + Pilot field (YC-E7).

---

## Not in this edition (must disclose)

Do **not** claim coverage for CAP-* **OUT** / **BLOCKED** in [`Bank-Capability-Inventory.md`](./Bank-Capability-Inventory.md):

| Area | Examples |
|------|----------|
| Markets FO | Derivatives FO, bond FO, full AM/brokerage/CSD |
| Channels | Own ATM switch / in-house card scheme; PFM |
| Specialized | Pension/social agency; public-sector TSA |
| Platform extras | Multi-entity holding CBS; enterprise MIS/BPM/DMS; live sanctions feed (BLOCKED) |
| Certification | Certified Basel/IFRS9 / ICAAP (CAP-RSK-CERT) |
| Live rails / SWIFT | STUB / SENT_STUB — YC-E track |

**DECLARED live (not ga):** rails, cards gateway, ASAN, AKB+certified ECL, FMN/CBAR, pentest/HA, Pilot field — [CERTIFICATION-TRACK](../../era-bank/doc/CERTIFICATION-TRACK.md).

---

## Pilot / field

| Item | Status | Evidence |
|------|--------|----------|
| Lab RT (UAT-SMOKE) — **ops-backed subset** | [x] kit | `reports/bank-pilot-lab-signoff.md` + `era-bank/doc/UAT-SMOKE.md` |
| Lab RT — **full module envelope** (UI-1…4) | [x] | UAT steps 17–24 + TE pack + `reports/bank-te-demo-signoff.md` |
| Field checklist | [ ] | YC-E7 |
| Partner / customer sign-off | [ ] | — |

Line **Pilot lab** = [x] for **lab** full envelope only — not Pilot field / not `pilot_ready`.

---

## Sell / show rules

- Edition column copies `docs/editions/bank.yaml` (`mvp`, `pilot_ready: false` until E7).
- Answer «готовность модуля» from **Modules × layers**; «готовность продукта / линии» from **Line summary**.
- Forbidden: «полная АБС» / «100% задач банка» / «GA» / certified risk / live rails / live SWIFT.
- Forbidden: claiming a live **SHARED SaaS pool** (bank or any satellite) — CAP-NFR-TOPO DECLARED; AC-BANK-TENANT 🟡 (schema+filter ≠ live pool). Same honesty as hotel/clinic TENANT. Current typical deploy = DEDICATED/ONPREM (D8 implementation).
