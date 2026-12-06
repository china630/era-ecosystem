# ADR (DRAFT): F&B POS — delivery aggregators, QR table ordering, CRM guest, manager analytics

**Status:** Proposed · **Proposed path:** `docs/adr/fnb-competitive-gap-closure.md` · **Date:** 2026-12-06 · **Scope:** `era-fnb-pos` (+ contract asks to orchestrator/CRM/contracts)
**Analysis lenses (reconstructed, pending owner confirmation):** A operator / B architect-integrator / C owner-market. The original "three experts" definition could not be recovered; these lenses were reconstructed for the T21 cycle and may be renamed or redefined. Competitor claims come from vendor pages; "absent in code" claims are grep-based and must be re-verified by the implementing agent. "C<n>" identifiers refer to the T21 core-invariants checklist derived from the accepted core ADRs.
**Evidence:** the T21 analysis (kept outside the repo, with the cloud briefs) · **Complements (does not replace):** UX plan G1–G30 / UX-1…UX-4 in the owner's F&B UI/UX spec (kept outside the repo)
**Related:** `era-kafe-edition.md`, `fnb-outlet-capabilities-and-gate.md`, `fb-mixed-settlement-routing.md`, `era-fiscal-kkm-kit.md`, `unified-settlement-hub.md`, `ADR-integration-map-target.md`

## Context
F&B is operationally strong for hotel-attached restaurants but lacks the channel features a Baku café/restaurant expects in 2026: Wolt/Bolt Food orders directly in the POS, guest QR ordering, loyalty, real-time food-cost analytics. The local competitor Clopos ships these natively with e-kassa.

## Decision
**D1 — Delivery aggregators are adapters in the orchestrator, consumed by F&B as events.** Org-scoped credentials and webhooks/polling for Wolt and Bolt Food live in orchestrator (`platform_delivery`); F&B receives a normalised `delivery.order.*` event, opens a ticket on a configured outlet/sale-method, sends the kitchen ticket, and posts status back (accepted/rejected/ready/handed-over) through the same adapter. Menu and stock-availability push is two-way and opt-in per category/tag. Auto-accept is a per-outlet setting. Revenue code and fiscal handling follow outlet rules (C6).
**D2 — QR ordering is "guest adds to the table's check; staff confirms".** Each table has a signed, rotating token. Guests browse the menu (extend the existing read-only `GET api/public/menu/:slug`, gated by `fnb_qr_menu`, which today is per outlet slug with `orderEnabled:false`) and submit an order **draft** to the table; staff confirm (or auto-confirm per outlet) → ticket lines. Payment from phone is a later step behind the acquirer adapter. No guest PII is stored; optional phone for loyalty is passed to CRM, not stored in F&B.
**D3 — Guest identity and loyalty come from CRM.** F&B asks the CRM contract for a guest (by phone/card), applies a discount/benefit through a contract, and emits `loyalty.accrual` events; F&B holds `globalPersonId`/CRM party reference only.
**D4 — Manager analytics on a mart.** Daily `fnb_fact_*` mart (sales by item/outlet/hour, food-cost % from Finance recipe cost, void/discount ratios, ABC classification) and a mobile-friendly manager page; no heavy queries on live tickets (C16).
**D5 — Bank-POS acquiring through `@era/fiscal`.** Extend the kit contract usage (sale/refund/settlement via device id); F&B stays vendor-blind.
**D6 — Multi-outlet menu inheritance.** Org-level menu with per-outlet overrides (price, availability), managed as T1 catalogs.
**D7 — Table reservations with optional deposit** reuse the payment-link adapter contract when available.

## Alignment
| D | Invariants | How |
|---|---|---|
| D1 | C1, C2, C6, C19, C21 | cross-plane adapter in orchestrator; events via contracts; creds per org |
| D2 | C5, C13, C17 | token + rate limit; no PII stored; i18n |
| D3 | C5, C21 | CRM is client layer; ids only |
| D4 | C16, C9 | marts; Baku business day |
| D5 | C6 | kit-only |
| D6 | C15, C3 | T1 catalogs; org-scoped |
| D7 | C7 | atomic deposit posting |

## Tensions
| ID | Tension | Resolution |
|---|---|---|
| T-1 | D2 adds an unauthenticated *write* (the read already exists) | HMAC table token + rate limit + staff confirm; documented exception in the PR with RBAC `HANDLER_GATE_EXCEPTIONS` style entry |
| T-2 | D1/D3 need orchestrator and CRM changes | separate `shared`/orchestrator/CRM briefs; F&B ships against mock adapters |
| T-3 | PRD marks M1–M10 PLANNED while code exists | docs sync only (module map note), no status flips |
| T-4 | Overlap with UX-1…UX-4 PRs touching same screens | rebase; do not start R-items on files owned by an open UX PR |

## Consequences / Non-goals
Positive: parity with Clopos on channels, new revenue levers. Negative: dependency on orchestrator/CRM work; aggregator credentials needed for live. Non-goals: own delivery fleet, dark-kitchen suite, local warehouse/GL, cloning iiko.

## Open questions
Which aggregators first (Wolt, Bolt Food)? Does Nafta need delivery at all? Which bank POS first?
