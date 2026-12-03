# CRM — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Crm-Product-Readiness-Matrix.md`](./Crm-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Crm-Implementation-Matrix.md`](./Crm-Implementation-Matrix.md)

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ (scaffold only) · BE ✅ · UI 🟡 · Sell: do not claim GA — pilot open  
**BE honesty (Wave 8):** Scaffold BE ✅ with AC-CRM-WA **excluded from rollup** (vendor External ⏸; stays Scaffold 🟡). TENANT still out.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | 🟡 | [ ] | reports/crm-stage-W0-signoff.md scaffold-gate-pass |
| Green-BE W3 | gate[x] | 🟡 | [ ] | PIPE+PARTY Scaffold ✅; WA External kept BE 🟡 |
| Green-BE W8 | gate[x] | ✅ | [ ] | WA excl. from BE rollup (Hotel INT); TENANT still out |
| W1 honesty | gate[ ] | ✅ | [ ] | Close P0 residuals; UAT lab signoff |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [~] | `scripts/run-crm-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-crm/doc/UAT-SMOKE.md` |
| S-3 | Field / customer sign-off | [ ] | — |
| S-RBAC | CRM RBAC Variant A + custom roles | [~] | AC-CRM-RBAC 🟡; `/admin/access` clone + assign; system seed; UAT open — not Pilot |
| S-4 | Green Scaffold BE Wave 8 (WA excl.) | [x] | IM + PRM; WA stays 🟡 External |
| S-SEL-WAR-UI | Selections + warranty ModalShell product forms | [x] | CRM-SEL/WAR playbook SCREEN; AC 🟡 out of BE rollup; UAT open — not SHOW / Pilot / ga |
| S-INT-WAVE | Integrations kit + hygiene (ADR `docs/adr/crm/` + TZ) | [~] | vendor-06 W0–W7 + second-pass (recording apply, duplicate ACK, extensions i18n); API/SCREEN; MSM/Collabo/Apple blocked; Meta sandbox + keys UAT open; AC 🟡; not SHOW / Pilot / ga; sell unchanged |
| S-USERS-UI | Staff users + provision + ops UI deepen | [~] | CRM-USERS-01 SCREEN; AC-CRM-USERS 🟡 out of BE rollup; demo seed; kanban/empty CTA; UAT open — not SHOW / Pilot / ga; `crm.yaml` untouched; sell unchanged |
| S-UI-DEEPEN | CRM UI deepen W0–W6 (Class-A lists, pipeline CatalogField, inbox/access/reports/merge) | [~] | Stay SCREEN; second-pass toast/RBAC/i18n hygiene; UAT open — not SHOW / Pilot / ga; sell/`mvp` unchanged |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
