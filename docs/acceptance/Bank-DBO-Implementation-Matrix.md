# Bank DBO — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Bank-DBO-Product-Readiness-Matrix.md`](./Bank-DBO-Product-Readiness-Matrix.md)  
**Parent scope boundary:** [`Bank-Capability-Inventory.md`](./Bank-Capability-Inventory.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**Waves 2–4 (2026-11-25):** DBO leasing schedule read + parent OB SCA on consent. **No new Scaffold ✅**; AC-DBO-OPEN stays 🟡. Sell/`mvp`/`pilot_ready` unchanged.

**Audit-v3 (2026-11-25):** Leasing BFF confirmed on Nest (`nest/generated/leasing_contracts*`, `/api` via `npm run front`) — not Next `app/api`. Engine customer isolation unchanged. **No Scaffold ✅** uplift.

**Closeout (2026-12-06 DBO auth):** OTP is a random HMAC code (5 attempts, progressive lock, uniform 202/401). Production without a live provider returns 503. ASAN transaction ids are single-use; live complete calls the partner and rejects without `verified`+FIN. AC-DBO-AUTH stays Scaffold ✅ — PRD is lab OTP + ASAN stub, and the negative path is `dbo-auth.service.spec.ts` (wrong code, lock, unknown=known, ASAN mismatch, prod 503). Pilot-ready stays [ ]. No new Scaffold ✅. BE rollup stays 🟡 (OPEN). `era-readiness-matrix` N/A.

---

## AC rollup

| AC ID | Intent (PRD) | Scaffold | Pilot-ready | Proof | Notes / COVERAGE |
|-------|--------------|----------|-------------|-------|------------------|
| AC-DBO-AUTH | Retail/corporate auth (OTP + ASAN/SİMA stub) | ✅ | [ ] | `dbo-auth.service.spec.ts` (wrong OTP ×5, lock on request and verify, unknown=known 202/429/401, ASAN mismatch vs match, prod 503); `bank-auth-jwt.spec.ts`; [ADR](../adr/bank-dbo-customer-auth.md) | Lab stub only. Live ASAN and live OTP provider stay YC-E3. Field Scaffold ⏸. Not a new ✅ |
| AC-DBO-ACC | Accounts + dashboard balances via engine BFF | ✅ | [ ] | BFF → /api/v1/dbo/* | No local ledger |
| AC-DBO-PAY | Transfers + payment orders + AML preflight | ✅ | [ ] | DELIVERY payments + preflight; insufficient-funds / reject paths in UAT | Live rails E1 |
| AC-DBO-CORP | Corporate multi-signatory approve queue | ✅ | [ ] | PaymentSignRequest channel DB; dual-sign reject UAT step |  |
| AC-DBO-OPEN | Open API B2B + API keys | 🟡 | [ ] | engine /dbo/open/* + `/open-api` UI + `dbo-open-negative.spec.ts`; parent OB consent SCA lab (Waves 2–4) | **In BE rollup.** UI class SCREEN. Scaffold still 🟡 — not CBAR Manual ready. [BE-OPEN-AND-TOPO-RETURN.md](./BE-OPEN-AND-TOPO-RETURN.md) |
| AC-DBO-SO | Standing orders / DD list+create+pause | ✅ | [ ] | dbo/standing-orders; CIF scope; unauth 401 | Corp large SO paused pending dual-control |
| AC-DBO-LOAN-APP | Loan application draft→submit | ✅ | [ ] | dbo/loans/applications; no book | Book stays ops SoD |
| AC-DBO-3DS | Card 3DS challenge complete | ✅ | [ ] | dbo/cards/3ds/challenges; card ownership | Ops creates challenge |
| AC-BANK-TENANT | DBO channel `organizationId` + kit tenant filter | 🟡 | [ ] | CP-TENANT-01; era-bank-dbo migration + mergeWhere | **Out of BE rollup.** No SHARED bank pool this edition. Bind + runtime-config HTTP landed (CP-BIND-01 / CP-CFG-01) |

**Edition / wave rollup (BE only)** = worst(AUTH, ACC, PAY, CORP, OPEN, SO, LOAN-APP, 3DS) → **🟡** (OPEN).  
AC-DBO-OPEN is **in Scaffold BE rollup** (owner 2026-08-18). Code residual, not Hotel INT. TENANT stays **out**.  
Do not call this table «product readiness». Do **not** mark OPEN Scaffold ✅ until the return playbook checklist.

### Residual register

| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| AC-DBO-OPEN | Open API B2B + API keys (UI SCREEN; Scaffold not ✅) | Code | **In BE rollup** — see [BE-OPEN-AND-TOPO-RETURN.md](./BE-OPEN-AND-TOPO-RETURN.md) |
| AC-BANK-TENANT | Live SHARED bank pool | Out of BE rollup | Forbidden this edition; schema+filter only |
| (other channel ACs) | — | — | Scaffold ✅ — no Code residual listed |

### Negative-path proof index

| Suite | AC |
|-------|----|
| live Open API UAT (pending — keeps OPEN 🟡) | AC-DBO-OPEN |
| `dbo-auth.service.spec.ts` + `bank-auth-jwt.spec.ts` | AC-DBO-AUTH |
| UAT-SMOKE / DELIVERY negative paths (existing) | AC-DBO-PAY / CORP / SO / LOAN-APP / 3DS |
