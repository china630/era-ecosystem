# ADR (DRAFT): Retail POS — competitive gap closure (pharmacy compliance, devices, loyalty, omni)

**Status:** Proposed · **Proposed path:** `docs/adr/retail-competitive-gap-closure.md` · **Date:** 2026-12-06 · **Scope:** `era-retail-pos` (+ asks to Finance, CRM, `@era/fiscal`, `@era/contracts`)
**Analysis lenses (reconstructed, pending owner confirmation):** A operator / B architect-integrator / C owner-market. The original "three experts" definition could not be recovered; these lenses were reconstructed for the T21 cycle and may be renamed or redefined. Competitor claims come from vendor pages; "absent in code" claims are grep-based and must be re-verified by the implementing agent. "C<n>" identifiers refer to the T21 core-invariants checklist derived from the accepted core ADRs.
**Related:** `era-fiscal-kkm-kit.md`, `retail-domain-permissions-and-rbac.md`, `unified-settlement-hub.md`, `clinic-cashier-ops.md`, `ADR-integration-map-target.md`

## Context
Baku mass-market competitors (1Cloud, evyanı, Kasso, RSPOS, Simple Kassa) cover offline, scales, terminals, loyalty and light stock at 25–100 AZN/month. For pharmacies, Azerbaijan runs an electronic prescription system (MyGov ID, third-party API) and a medicine track-and-trace system (GS1 DataMatrix) with phased retail coverage. Retail POS keeps stock and GL in Finance and therefore must consume, not own, those domains.

## Decision
**D1 — Honest scope.** PRD/module-map statuses are re-aligned to code; each module is marked THIN/MVP/FULL by evidence. No new claims without tests.
**D2 — Idempotent offline.** Every offline receipt carries a client UUID; server enforces uniqueness `(organizationId, clientId)`; replay is safe; a failed fiscalisation is queued, never lost.
**D3 — Devices via kit contracts.** Scales (weighted EAN format and serial scale input), bank-terminal amount handoff and label printing are exposed as contracts/adapters in `@era/fiscal`/kit (or a new `@era/devices` only via a separate shared decision). Retail never imports vendor SDKs.
**D4 — Guest and loyalty via CRM.** Receipt stores a CRM reference, not a phone number; benefits/accrual via contract events (`platform_loyalty`).
**D5 — Pharmacy compliance behind adapters.** e-Resept lookup/fulfilment and Track&Trace scan/report are adapters (mock + live seam, flag-gated). Patient data is not stored beyond a reference/hash and the fulfilment id. Rx-restricted lines cannot close without a fulfilment record when the module is enabled. Legal text and API terms are verified with the pharmacist/legal owner before LIVE.
**D6 — Stock/expiry via Finance contract.** POS reads on-hand and batch/expiry (read-only); stocktake documents are created in POS (mobile count) and submitted to Finance as documents.
**D7 — Gift cards are liabilities.** Issuance/redemption events go to Finance; POS holds only the card reference/balance mirror.
**D8 — Omnichannel completes BOPIS and marketplace inbound** through the orchestrator `platform_delivery`/marketplace adapters; retail consumes events.
**D9 — Migration.** Replace `customerPhone` with a contact-link reference (create-only migration, backfill job in a separate PR, no destructive drop in the same PR).

## Alignment
C1 (D1,D6,D7), C2/C6 (D3), C5 (D4,D5,D9), C7 (D6,D7), C16 (R10 analytics mart), C19 (D8), C21 (D4).

## Tensions
| ID | Tension | Resolution |
|---|---|---|
| T-1 | POS stocktake vs Finance ownership | documents only |
| T-2 | e-Resept API terms and track-and-trace roles unverified | adapter + mock; LIVE after legal/ops confirmation |
| T-3 | `customerPhone` exists | D9 migration, two-phase |
| T-4 | Fractional quantities need `qty` type change | create-only migration to `Decimal(12,3)` with data-preserving cast; touches shared receipt event payload → `shared` PR first |
| T-5 | Mass-market price vs Foundation+Gate stacking | catalog-owner decision (flag to Mika), no change here |

## Non-goals
Own warehouse/GL, CCTV integration, marketplace catalogue master, pharmacy wholesale ordering.
## Open questions
Which scales/terminals first? Does Nafta use the pharmacy preset beyond sanatorium dispense? Who legally approves e-Resept LIVE?
