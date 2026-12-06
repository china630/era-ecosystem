# ADR (DRAFT): Finance — statutory channel reliability, live bank feeds, assisted reconciliation

**Status:** Proposed · **Proposed path:** `docs/adr/finance-competitive-gap-closure.md` · **Date:** 2026-12-06 · **Scope:** `era-finance-core` (+ contract asks)
**Analysis lenses (reconstructed, pending owner confirmation):** A operator / B architect-integrator / C owner-market. The original "three experts" definition could not be recovered; these lenses were reconstructed for the T21 cycle and may be renamed or redefined. Competitor claims come from vendor pages; "absent in code" claims are grep-based and must be re-verified by the implementing agent. "C<n>" identifiers refer to the T21 core-invariants checklist derived from the accepted core ADRs.
**Evidence:** the T21 analysis (kept outside the repo, with the cloud briefs) (1C, Business Central, Odoo, Xero/QBO, NetSuite) · **Related:** `eqaime-s2s-submission.md`, `etaxes-hsm-asan-submission.md`, `finance-tax-scheme.md`, `finance-trade-credit-control.md`, `satellite-finance-bridge-pattern.md`, `era-mutation-audit-standard.md`, `finance-migration-machine.md`

## Context
Finance is the accounting truth of the ecosystem and already broad. Its commercial weak points are external: e-qaimə is RPA-first with an S2S path behind a flag, bank feeds exist as adapters but are off by default, reconciliation lacks learning rules, no partner API, and the 1C migration is the main sales path. 2026 e-qaimə timing rules changed (regular/continuous services at the start of each calendar month; advances when received; international carriage at the start of carriage — State Tax Service 2026 leaflet).

## Decision
**D1 — One statutory submission channel with a durable queue.** e-qaimə, ƏDV package and later DSMF/customs share the e-taxes channel seam (`etaxes-hsm-asan-submission.md`): queue → submit → poll status → store government id; idempotency key per document; retry with backoff; dead-letter view; RPA extension stays as fallback and writes back the same status fields. Timing rules (monthly services, advances, carriage start) are computed by a pure, unit-tested **rule module** that satellites' events feed; a Baku-day scheduler raises "due" tasks.
**D2 — Live bank feeds are per-org opt-in, adapter-based.** Enable `bankingDirect.syncMode` per org with sandbox mode first; credentials only in the org credential vault (`banking-credentials.service.ts`); statements idempotent by bank transaction id; payment orders initiated from Finance use the existing approval workflow with dual control; all bank mutations carry Layer B audit.
**D3 — Assisted reconciliation = deterministic rules first.** Org rules (counterparty, IBAN, reference regex, amount tolerance) with confidence and an explicit "why". Suggestions need a human confirm; auto-post only above an org-set threshold and only for rule-matched lines. No external LLM by default; any provider is behind a flag and receives no PII (C5).
**D4 — Migration machine v3 for 1C.** Mappers for NAS chart, opening balances, counterparties, stock, fixed assets; dry-run report with trial balance equality check (`trial000`); no change to applied migrations.
**D5 — Statutory reports parity list.** A checked list of 1C-parity reports (OSV, account card, account analysis, by-counterparty) with status per report; gaps closed via the statform engine.
**D6 — Partner API and webhooks are orchestrator-owned.** Finance exposes read scopes and emits events through contracts; no Finance-local API keys.
**D7 — Group consolidation is read-only reporting with elimination rules**, built on existing multi-org membership and holdings ADRs; no cross-org writes.

## Alignment (see the T21 core-invariants checklist (kept outside the repo))
| D | Invariants | How |
|---|---|---|
| D1 | C7, C8, C9, C20 | atomic status transitions; audit Layer B; Baku-day due dates; STUB until live proven |
| D2 | C3, C8, C19, C20 | org-scoped creds in vault, no env; sandbox first |
| D3 | C5, C7, C8, C16 | PII safe; posting atomic; rules are org data, not code |
| D4 | C18, C7 | create-only; dry-run |
| D5 | C16 | canon reports, no ad-hoc SQL |
| D6 | C1, C21 | orchestrator owns |
| D7 | C3, C16 | marts/read-only |

## Tensions
| ID | Tension | Resolution |
|---|---|---|
| T-1 | e-qaimə S2S needs DVX B2B credentials the owner may not have | keep RPA primary, S2S flag, report STUB |
| T-2 | Bank APIs need contracts with each bank | adapters with sandbox/mock; live is per-org operational task |
| T-3 | PRD claims modules DONE that code/acceptance shows 🟡 | follow C20: no SHIPPED claims from this ADR |

## Consequences / Non-goals
Positive: closes the compliance and bank-feed gaps that decide deals against 1C. Negative: external credentials gate "live". Non-goals: becoming a payment institution, general BI studio, IFRS 9/ECL, replacing the bank satellite.

## Open questions
Does the owner hold DVX B2B/S2S credentials? Which bank is the first live feed? Policy on external AI providers?
