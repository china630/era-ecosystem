# ADR (DRAFT): Wholesale — client pricing, B2B ordering, field-sales app, e-qaimə trigger, returns

**Status:** Proposed · **Proposed path:** `docs/adr/wholesale-competitive-gap-closure.md` · **Date:** 2026-12-06 · **Scope:** `era-wholesale` (+ Finance, orchestrator `portal`, contracts)
**Analysis lenses (reconstructed, pending owner confirmation):** A operator / B architect-integrator / C owner-market. The original "three experts" definition could not be recovered; these lenses were reconstructed for the T21 cycle and may be renamed or redefined. Competitor claims come from vendor pages; "absent in code" claims are grep-based and must be re-verified by the implementing agent. "C<n>" identifiers refer to the T21 core-invariants checklist derived from the accepted core ADRs.
**Related:** `finance-trade-credit-control.md`, `unified-settlement-hub.md`, `wholesale-domain-permissions-and-rbac.md`, `trade-context-daxili-xarici.md`, `orchestrator-platform-integration-gateway.md`

## Context
Baku distributors run 1C:Trade Management with B2B portals and offline field-sales apps. Wholesale has orders, credit via Finance, pick lists and import POs, but no client prices, portal, agent app or return flow.

## Decision
**D1 Prices are read, not owned.** Finance (or the shared price contract) provides price lists per client/group/contract; Wholesale snapshots the resolved unit price and `priceVersion` on each order line. No local master price table.
**D2 e-qaimə is triggered by shipment confirmation.** Wholesale emits `wholesale.shipment.confirmed`; Finance/`@era/fiscal`/e-taxes seam issues the e-qaimə (queue, retry, status mirrored back). Wholesale never calls e-taxes.
**D3 B2B portal is a platform add-on.** Orchestrator `portal` hosts the buyer UI; Wholesale exposes a buyer-scoped API (buyer identity = Finance counterparty / MDM `globalPersonId` for contacts), reorder/favourites/Excel upload, status, documents, credit and balance read-through.
**D4 Field-sales app is an offline-first PWA** that submits orders with a client UUID; the server enforces `(organizationId, clientOrderId)` uniqueness. Visits/collections are optional and phase-gated.
**D5 Returns/RMA** are documents that create credit notes in Finance; stock effect is a Finance document.
**D6 Promotions** are advisory rules evaluated server-side from T1/T2 configuration, with audit; no hard-coded customer rules.
**D7 Pick scanning** validates barcode vs pick line; mismatches are recorded, not blocked unless configured.

## Alignment
C1/C7 (D1,D2,D5), C5 (D3), C6 (D2), C15 (D6), C16 (R09), C19/C21 (D3).

## Tensions
| ID | Tension | Resolution |
|---|---|---|
| T-1 | Needs Finance price contract | separate Finance brief; wholesale ships against mock and reports STUB |
| T-2 | Portal belongs to orchestrator | wholesale delivers API + docs; UI lives in portal task |
| T-3 | PRD says DONE for thin modules | docs honesty PR first |
| T-4 | e-qaimə rules (timing, content) | follow Finance ADR; verify with accountant |
| T-5 | `trade-context-daxili-xarici` two-context model | keep domestic/foreign flags on orders, do not merge flows |

## Non-goals
Own GL, own product master, own e-taxes client, marketplace.
## Open questions
Which pilot buyer set? Which price contract owner? Is Nafta using wholesale at all?
