# ADR (DRAFT): Logistics — driver PWA, telematics adapter, trip economics, e-documents

**Status:** Proposed · **Proposed path:** `docs/adr/logistics-competitive-gap-closure.md` · **Date:** 2026-12-06 · **Scope:** `era-logistics` (+ Finance, `@era/storage`, workforce)
**Analysis lenses (reconstructed, pending owner confirmation):** A operator / B architect-integrator / C owner-market. The original "three experts" definition could not be recovered; these lenses were reconstructed for the T21 cycle and may be renamed or redefined. Competitor claims come from vendor pages; "absent in code" claims are grep-based and must be re-verified by the implementing agent. "C<n>" identifiers refer to the T21 core-invariants checklist derived from the accepted core ADRs.
**Related:** `logistics-domain-permissions-and-rbac.md`, `unified-settlement-hub.md`, `finance-trade-credit-control.md`, `trade-context-daxili-xarici.md`

## Context
Local TMS vendors combine GPS, offline driver apps, CMR/e-qaimə and demurrage billing. Logistics has trips, multi-stop, POD URLs, ETA and fleet compliance alerts, with Finance owning COD/tariff/GL.

## Decision
**D1 Driver PWA is offline-first and idempotent.** Status changes, photos, signatures and expenses are queued with client UUIDs; the server enforces uniqueness and ordering rules.
**D2 POD and evidence live in `@era/storage`.** `Trip.podPhotoUrl/podSignatureUrl` become storage object references with content hash and retention policy; no public URLs.
**D3 Telematics through an adapter interface** (`TelematicsProvider`: positions, fuel, sensors). Wialon is the first implementation behind a flag; mock for tests. Positions are stored as a position log with retention (T1) and served via marts.
**D4 e-documents are triggered, not implemented.** Trip completion emits events; Finance/e-taxes seam issues e-qaimə; CMR/AYNA output is a generated document from trip data (PDF via kit helper) with status mirrored back.
**D5 Trip economics.** Expenses (fuel, tolls, per-diem) are trip lines in `trip_expenses`; margin = freight − expenses, reported via mart; accounting entries are Finance's.
**D6 Demurrage.** Waiting time is derived from stop arrival/departure and contract terms (T2 config); proposed charge is an advisory line; invoicing is Finance.
**D7 Subcontract carriers** are Finance counterparties; a trip may be assigned to an external carrier with cost; no separate carrier master.
**D8 Customer tracking** stays token-based (no PII), adds webhooks via the orchestrator gateway.

## Alignment
C5/C11 (D2), C6 (D3,D4), C7 (D5–D7), C16 (D3,D5), C17 (D8), C19/C21 (D7,D8).

## Tensions
| ID | Tension | Resolution |
|---|---|---|
| T-1 | GPS positions are high volume | partition/retention, mart, no ad-hoc queries |
| T-2 | Existing POD URL fields | create-only migration adds refs; old fields deprecated, not dropped |
| T-3 | CMR/AYNA formal requirements unverified | document template + legal review before LIVE |
| T-4 | PRD DONE vs thin code | docs honesty PR first |

## Non-goals
Own GPS hardware layer, full VRP solver, GL, carrier master.
## Open questions
Is Wialon the right first adapter? Which clients need CMR? Is Logistics used by Nafta?
