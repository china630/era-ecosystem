# ADR: Finance audit hash-chain serialization and HARD_BLOCK ops

## Status

Accepted — 2026-12-01

## Context

`HARD_BLOCK_PLATFORM` is applied by the nightly `AuditChainCronService` when `verifyOrganizationChain` finds any compromised `audit_logs` row. On staging/droplet, NAFTA and ERA-365 were blocked with **zero** null hashes: parallel `integration.failure` writes from bank `Promise.all` raced `findFirst(prevHash)` + `create`, breaking the chain for a minority of rows. Lifting `mode` without reseal re-blocks at 02:00. There was no SuperAdmin diagnose → reseal → lift UI.

## Decision

1. **Serialize tenant chain append** in `AuditService.appendTenantAuditChainEntry` via `pg_advisory_xact_lock` inside a transaction; HTTP mutation audit uses the same path.
2. **Bank balances**: keep parallel HTTP to providers; write **one** aggregated `integration.failure` after `Promise.all`, plus one `banking.sync_balances` SYNC row — never per-provider audit inside the parallel map.
3. **Route raw `auditLog.create` domain writers** through `appendTenantAuditChainEntry` (optional join on caller's tx).
4. **Persist** `OrganizationSecurityIncident` with machine classification on HARD_BLOCK.
5. **Finance SuperAdmin** owns diagnose / reseal / lift API + UI (`/admin/security-blocks`). Orchestrator may deep-link later; SoR stays Finance.
6. **No temporary cron softeners** (still HARD_BLOCK on any break).

## Consequences

- Parallel system writers no longer corrupt prevHash when they use append.
- Existing broken chains need one-time `audit:reseal` then lift.
- Rotating `AUDIT_HASH_SECRET` requires reseal of all orgs (separate runbook).
- Mass timesheet approve writes chain rows sequentially (correct, slower).
