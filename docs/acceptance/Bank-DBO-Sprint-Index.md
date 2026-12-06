# Bank DBO — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Bank-DBO-Product-Readiness-Matrix.md`](./Bank-DBO-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Bank-DBO-Implementation-Matrix.md`](./Bank-DBO-Implementation-Matrix.md)

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ · BE 🟡 · UI ✅ · Demo ✅ · Pilot lab [x] · Pilot field [ ] · edition `mvp` · Sell: channel lab-pilot ≠ ga · parent Inventory OUT not included  
**BE honesty:** Scaffold BE 🟡 — AC-DBO-OPEN **in rollup** (curl-only Code stretch). TENANT still out. Playbook: [BE-OPEN-AND-TOPO-RETURN.md](./BE-OPEN-AND-TOPO-RETURN.md). ≠ full digital bank / ABS.  
**Parent scope:** [`Bank-Capability-Inventory.md`](./Bank-Capability-Inventory.md)

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | ✅ | [ ] | `reports/bank-dbo-stage-W0-signoff.md` scaffold-gate-pass |
| YC-B3 DBO UI | gate[x] | ✅ | [ ] | ASAN stub badge + negative UAT paths |
| YC-C2 TE | gate[x] | ✅ | [ ] | `reports/bank-dbo-te-demo-signoff.md` |
| YC-D2 Pilot lab | gate[x] | ✅ | [x] lab | `reports/bank-dbo-pilot-lab-signoff.md` |
| YC-E3/E7 | gate[ ] | ✅ | [ ] | ⏸ live ASAN / field. 2026-12-06: partner complete is wired and still fail-closed; not a gate[x] |
| DBO auth harden | [ ] | 🟡 | [ ] | SEC-AUTH-01/02/03/13. Jest negatives only — no new stage-gate signoff. AC-DBO-AUTH stays ✅. BE rollup stays 🟡 (OPEN). No Pilot / sell / `pilot_ready` flip |
| Green-BE W8 | gate[x] | 🟡 | [ ] | OPEN briefly excl.; **reverted** — OPEN in rollup (Code). TENANT still out |
| Wave 1 loans/lease | gate[x] | 🟡 | [ ] | Full `/loans` schedule+APR/prepay; `/leasing` list honesty SCREEN. Sell/`mvp`/`pilot_ready` unchanged. Parent Wave 1 Bank closeout. |
| Waves 2–4 parent lab | gate[x] | 🟡 | [ ] | DBO lease schedule read + OB SCA on parent consent create; audit-v3 Nest BFF verified. ASAN live complete calls the partner and stays fail-closed. Sell/`mvp`/`pilot_ready` unchanged. |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [x] | `scripts/run-bank-dbo-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [x] | `reports/bank-dbo-pilot-lab-signoff.md` |
| S-3 | Field / customer sign-off | [ ] | YC-E7 |
| S-4 | OPEN in BE rollup + return playbook | [x] | [BE-OPEN-AND-TOPO-RETURN.md](./BE-OPEN-AND-TOPO-RETURN.md); OPEN 🟡 paints BE |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
