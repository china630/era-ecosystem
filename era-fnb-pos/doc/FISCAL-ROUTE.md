# F&B fiscal routing (Stage 1 §2.2)

Fiscal route is **derived at runtime** from orchestrator org settings (not stored or edited in F&B). Code reads `GET /v1/subscription/me` via `@era/satellite-kit` (`operating-mode.ts`, `parseSettlementPolicy`).

## ADR references

| Topic | File |
|-------|------|
| Org mode, `fiscalRouting`, `revenueRouting` | `docs/adr/org-operating-mode.md` |
| Walk-in defer to hotel front cash | `docs/adr/unified-settlement-hub.md` |
| In-house vs walk-in settlement | `docs/adr/fb-mixed-settlement-routing.md` |
| KKM kit, tenders, no satellite drivers | `docs/adr/era-fiscal-kkm-kit.md` |

## Routes

| `FiscalRoute` | When | F&B behaviour |
|---------------|------|----------------|
| `DIRECT` | Settlement `LOCAL_CASHIER` and `!shouldFiscalizeOnParent` | Pay and fiscalize on this org's fiscal kit (`saleForSatelliteRouted`). Cash and card (external terminal, cashless tender). |
| `VIA_HOTEL_HUB` | Settlement `HOTEL_HUB` (`deferWalkInToHub`) | Print adisyon; `defer-to-hub`. F&B does not take cash or card. Reception pays on parent's kit. **Hub cash register fiscalizes both cash (Nağd) and card (Nağdsız).** `fiscalId`, receipt number, and QR return to F&B via `integration/settlement-confirmed` and appear on closed checks. |
| `HOTEL_FOLIO` | In-house (room charge / room service) | Post to hotel folio; fiscal at checkout (no POS fiscal). |
| `SKIPPED_PARENT` | `fiscalRouting=PARENT` and `settlementHub=SATELLITE_OWN` | Ticket may close locally but **no fiscal document** (legacy `parent_fiscal` skip). Status `SKIPPED_PARENT` for manager visibility (§F5). |

## Code map

| Layer | Path |
|-------|------|
| Settlement (revenue destination) | `src/lib/billing-router-core.ts`, `src/lib/billing-router.ts` |
| **Fiscal branch (single place for close)** | `src/lib/fiscal-route.ts` — `resolveFiscalRoute()` |
| Operating mode / hub policy | `packages/satellite-kit/src/integration/operating-mode.ts` |
| Fiscal kit routing | `packages/satellite-kit/src/integration/satellite-fiscal.ts` |
| Pay / defer controllers | `nest/native/controllers/tickets__id_pay.ts`, `tickets__id_defer-to-hub.ts` |
| Hub callback | `nest/native/controllers/integration_settlement-confirmed.ts` |

## Flow (ASCII)

```
ticket + org snapshot
        │
        ▼
 resolveTicketSettlementSync (billing-router-core)
        │
   HOTEL_FOLIO ──► no POS fiscal (folio)
   HOTEL_HUB   ──► VIA_HOTEL_HUB (reception fiscal: cash + card → fiscalId back to F&B)
   LOCAL_CASHIER
        │
        ├─ shouldFiscalizeOnParent ──► SKIPPED_PARENT
        └─ else ──► DIRECT (own kit)
```

Tests: `__tests__/fiscal-route.spec.ts`.