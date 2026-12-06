# ADR (DRAFT): Hotel PMS — compliance first, guest journey, open platform, revenue guidance

**Status:** Proposed (draft for review; not accepted until the owner says so)
**Analysis lenses (reconstructed, pending owner confirmation):** A operator / B architect-integrator / C owner-market. The original "three experts" definition could not be recovered; these lenses were reconstructed for the T21 cycle and may be renamed or redefined. Competitor claims come from vendor pages; "absent in code" claims are grep-based and must be re-verified by the implementing agent. "C<n>" identifiers refer to the T21 core-invariants checklist derived from the accepted core ADRs.
**Proposed path:** `docs/adr/hotel-competitive-gap-closure.md`
**Date:** 2026-12-06
**Scope:** `era-hotel-pms` (+ explicit contract asks to `packages/era-contracts` and `era-orchestrator`)
**Evidence:** the T21 analysis (kept outside the repo, with the cloud briefs) (competitors: Mews, OPERA Cloud, Cloudbeds, Apaleo, Elektraweb, Exely/Bnovo/TravelLine, Б-Офис ХИТ)
**Related:** `hotel-channel-manager-pack.md`, `hotel-ota-adapter-strategy.md`, `hotel-tourism-registry-gateway.md`, `guest-stay-app.md`, `hotel-guest-pii-ops-cache.md`, `hotel-dynamic-rate-plans.md`, `clinic-hotel-capacity-foresight.md`, `hotel-vouchers-promotions-certificates.md`, `era-mutation-audit-standard.md`

## Context

The hotel satellite is functionally broad (front office, folio, City Ledger, night audit, HK, B2B contracts, dynamic rates, banquets) but still `mvp`/`pilot_ready: false`. Competitor review shows six gaps that block selling it beyond the pilot property: (1) guest registration with the State Tourism Agency programme is manual, (2) live OTA is a stub, (3) no guest self-service (online check-in), (4) no guest payment layer, (5) no open partner API/webhooks, (6) no booking-pace guidance. It also shows structural strengths no competitor has (sanatorium capacity, one cash desk, MDM person, local compliance in one product) that the plan must protect.

## Decision

**D1 — Compliance is the first wave.** Guest electronic registration (Cabinet of Ministers Resolution No 86, 2023-03-17; State Tourism Agency "Guest Registration Programme" on the Tourism Registry) and DMS registration of foreigners staying >15 days become a tracked workflow on `MigrationRegistration`: responsible person, submission status, retry, check-out sync, exports. Adapter stays behind `TOURISM_REGISTRY_*` runtime config with mock default; live is reported STUB until the owner confirms the agency channel and legal review (the DMS deadline appears as 15 days on one official page and 10 days on another).

**D2 — Live OTA goes through the Channex hub only.** Keep `hotel-channel-manager-pack.md` as the contract: org-scoped `ChannelManagerBinding`, no operational env credentials, ARI push of ≥ 1 year, idempotent reservation ingest, sync-error journal and health. No direct Booking.com/Expedia connectivity (Booking.com is not onboarding new connectivity providers; Expedia CPP requires ETP/VAP/virtual-card booking support and PCI).

**D3 — Guest self-service is a signed-link web flow before it is an app.** Online check-in/pre-arrival is a public, tokenised, rate-limited page (PWA-capable) that creates a `PreArrivalSubmission` in `PENDING`. Staff approve; only then `linkPersonIdentity` runs and the hotel guest cache is updated. Uploaded documents live in `@era/storage` with TTL and are never copied into hotel tables. The native guest app (`guest-stay-app.md`) later reuses the same API.

**D4 — Payments are an adapter interface, not a PCI scope.** The satellite never sees PAN. It requests payment links / card-on-file / pre-auth through the orchestrator's `CardAuthorization` and an `AcquirerAdapter` interface (provider chosen per org). Mock provider ships; real providers are separate tasks gated by credentials.

**D5 — Open platform is an orchestrator capability that the hotel feeds.** Partner API keys, scopes, webhook subscriptions and delivery live in the orchestrator as a `platform_*` add-on. The hotel contributes a stable, versioned **event catalogue** (`hotel.reservation.*`, `hotel.stay.*`, `hotel.folio.*`, `hotel.housekeeping.*`) via `packages/era-contracts` and read endpoints behind the partner scope. No hotel-local API keys.

**D6 — Revenue guidance is advisory.** Add a `hotel_fact_*` daily mart (pace, pickup, ADR, occupancy forecast) and show **recommended BAR deltas** next to the existing yield/load rules. No autopilot; applying a recommendation is a normal audited rate edit (`HOT-OCC-01` flags stay authoritative).

**D7 — Task engine for HK/service.** One `Task` model (type, checklist, photo proof, SLA, assignee, linked room/work-order) behind HK board and service requests; the existing `HousekeepingTask` / `MaintenanceWorkOrder` migrate by adapter, not by rewrite.

**D8 — Sanatorium capacity-aware selling is a contract, not an import.** The hotel asks "do procedure slots exist for this stay window?" through a read contract in `era-contracts` answered by the clinic side via events/gateway; the hotel never imports clinic code. Overselling policy is a per-org setting (warn / block).

**D9 — Elektraweb dual-run has an exit plan.** Dual-run bridge stays HEADLESS; add a reconciliation report (reservations, folio totals, night audit) with an explicit cut-over checklist so a migrating hotel can switch off Elektraweb.

## Alignment with the core ADR set (see the T21 core-invariants checklist (kept outside the repo))

| Decision | Invariants honoured | How |
|---|---|---|
| D1 | C5, C8, C9, C10, C20 | PII stays MDM-linked; every status change audited (Layer B); Baku business day for deadlines; STUB until live |
| D2 | C1, C3, C17, C19, C20 | credentials per org in CP binding, no env; Nest endpoints; honest STUB |
| D3 | C5, C13, C14, C17 | no PII persisted outside MDM/storage; az/ru/en; kit UI; public endpoint is token-gated + rate-limited |
| D4 | C1, C6, C7 | PCI in CP/provider; fiscal through `@era/fiscal`; folio posting atomic |
| D5 | C1, C2, C11, C21 | cross-plane capability owned by orchestrator; contracts in `era-contracts`; billing via add-on |
| D6 | C16, C9, C20 | marts, not OLTP; advisory only |
| D7 | C8, C12, C15 | audited; new grants; checklist templates are T1 catalogs |
| D8 | C2, C4 | contract + events; per-org policy, not topology |
| D9 | C3, C20 | read-only reconciliation; no schema fork |

## Tensions (flagged, none silently bent)

| ID | Tension | Resolution proposed |
|---|---|---|
| T-1 | D3 collects identity data before MDM exists, against C5 "PII only in MDM" | store only in `@era/storage` with TTL (e.g. 30 days), encrypted, auto-purged; MDM link on approval; hotel tables hold `globalPersonId` + masked cache (`hotel-guest-pii-ops-cache.md`) |
| T-2 | D5 touches `era-orchestrator` and `era-contracts`, outside the hotel agent card scope | separate PRs labelled `shared`/orchestrator; hotel agent only emits events |
| T-3 | D1 live submission needs a state channel that may require ASAN/Vahid Giriş-identified responsible person | model the responsible person as a staff attribute; no credential storage in hotel; confirm channel with owner/legal |
| T-4 | `industry-satellite-api-nest-migration.md` is still "Implementing" while the owner's task #1 rewrites hotel controllers | all new endpoints are native Nest controllers; items touching the same files rebase on task #1 |

## Consequences

- Positive: removes the regulatory blocker, makes OTA live path concrete, adds the three features reviewers expect from a 2026 PMS (self check-in, payments, API), keeps unique sanatorium advantage.
- Negative: several items depend on external credentials/certification and stay STUB; D5/D8 need cross-team PRs; more T1 catalogs to administer.

## Non-goals

Opera-class folio windows/styles; chain CRS/multi-property; becoming a payment processor; a general report builder or deep BI on SHARED (`extensibility-forms-print-reports.md` §2); native mobile app in this ADR.

## Open questions for the owner

1. Which Channex plan/credentials will be used for the pilot property? 2. Who is the registered "responsible person" and is ASAN/Vahid Giriş automation allowed? 3. Which local acquirer (bank e-commerce API) should be the first real `AcquirerAdapter`? 4. Is the Elektraweb dual-run cut-over date known?
