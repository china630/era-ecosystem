# ADR (DRAFT): Auto Service — estimates with customer approval, workflow guards, mechanic timers, notifications

**Status:** Proposed · **Proposed path:** `docs/adr/auto-service-competitive-gap-closure.md` · **Date:** 2026-12-06 · **Scope:** `era-auto-service` (+ Finance contracts, orchestrator comms hub, MDM/CRM)
**Analysis lenses (reconstructed, pending owner confirmation):** A operator / B architect-integrator / C owner-market. The original "three experts" definition could not be recovered; these lenses were reconstructed for the T21 cycle and may be renamed or redefined. Competitor claims come from vendor pages; "absent in code" claims are grep-based and must be re-verified by the implementing agent. "C<n>" identifiers refer to the T21 core-invariants checklist derived from the accepted core ADRs.
**Related:** `auto-domain-permissions-and-rbac.md`, `cp-comms-hub-messaging.md`, `unified-settlement-hub.md`, `era-fiscal-kkm-kit.md`

## Context
Local SaaS (Pit.az and others) win on estimate → customer approval → repair → handover. Auto Service has work orders, parts lines, bays/lifts and a tool crib, but no estimate, approval, board, mechanic timer or notifications, and stores customer name/phone locally.

## Decision
**D1 Estimate is a versioned document.** `WorkOrderEstimate` (versions, lines snapshot, totals computed server-side in Decimal). An approved version is frozen; extra work creates a new version.
**D2 Customer approval through a signed link.** Token (HMAC, expiry, revocable), no sequential ids, rate limited; actions: approve / ask / decline; evidence = version, timestamp, hashed device info; no PII beyond what is shown. Link delivery uses the orchestrator comms hub, never direct SMS/WhatsApp from the satellite.
**D3 Workflow guards.** `WorkOrderStatus` has a server-side transition table: repair cannot start without an approved estimate unless a manager overrides with a reason (audited).
**D4 Mechanic timer.** `WorkOrderTimeEntry` (one running timer per mechanic, plan vs actual from labour norm), feeding mechanic reports; payroll stays in Workforce.
**D5 Parts reservation through Finance.** Adding a part line requests a reservation via the Finance stock contract; issue on handover; no local stock ledger.
**D6 Customer data via MDM/CRM.** `CustomerVehicle.customerName/phone` are replaced by a contact reference in two phases (add reference + backfill; stop writing; drop in a later approved migration).
**D7 Reminders.** Next-service reminders (date/mileage, T1 intervals) are emitted as events to comms hub.
**D8 VIN/OEM catalogue** behind an adapter (mock + seam); no scraping.

## Alignment
C5 (D6), C17 (D2), C7/C1 (D5), C19/C21 (D2,D7), C15 (D7), C16 (R10).

## Tensions
| ID | Tension | Resolution |
|---|---|---|
| T-1 | Pre-existing PII in `CustomerVehicle` | D6 two-phase |
| T-2 | Public approval link is an unauthenticated write | token + rate limit + documented exception entry in the PR |
| T-3 | Comms hub contract may not yet cover templated sends | separate orchestrator brief; satellite uses mock sender |
| T-4 | PRD DONE vs thin code | docs honesty PR first |

## Non-goals
Own SMS/WhatsApp gateway, own stock ledger, TecDoc resale, insurance claims.
## Open questions
Pilot garage? Which language/channel for approval links? Is Auto used by Nafta?
