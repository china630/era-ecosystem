# ADR: Clinic staff kind + monthly duty roster (CLI-38)

## Status

Accepted — 2026-08-17  
**Amended — 2026-09-03** (dual table views; head-doctor day substitution; no silent auto-fallback)  
**Amended — 2026-10-07** (several people per procedure; staff kinds BATH and MASSAGE on the procedure chart)  
**CLI-38b SHIPPED — 2026-09-03** (`StaffDutyDayOverride`; dual Procedures|Nurses UI; planner order override → posted → no silent pool)  
**Amended — 2026-11-30** (optional **home cabin** on `StaffDutyLine`: person×procedure → LOCATION; Saxla seats the pair; Approve reseats future SCHEDULED staff **and** cabin when home is set)  
**Amended — 2026-12-01** (Approve in-pass cabin+staff simulation; miss report; no silent orphan cabin; roster dual-post / mixed-home warnings; PENDING_PAY blocks HARD; check-in warns when STAFF empty)  
**Amended — 2026-12-03** (Approve/Saxla also **creates** STAFF on orphan OPEN day-buckets that have no STAFF allocation; cabin stays null)  
**Amended — 2026-12-03** (SOFT reseat/seat: least procedure-type load then overlap — not first posted; shared bath pool e.g. 4-chamber)

Related: [clinic-multi-resource-scheduling.md](./clinic-multi-resource-scheduling.md) · [clinic-practitioner-shifts.md](./clinic-practitioner-shifts.md) · [clinic-procedure-day-ops.md](./clinic-procedure-day-ops.md) · capability **CLI-38** / **CLI-38b** in [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

Screen: `/sanatorium/nurse-roster` · API: `/api/sanatorium/nurse-roster`, `/api/sanatorium/nurse-roster/day-overrides`, `/api/sanatorium/staff-absences`

---

## Context

Nafta posts a paper form *«Tibb bacılarının fizioterapevtik aparatarda işləmə qrafiki»*: at the start of each month the head doctor assigns nurses to physiotherapy devices. One nurse may cover several devices; some assignments stay stable; vacations and other absences must be visible. Laboratory staff is a third class, not a doctor and not a procedure nurse.

Product workshop (2026-09):

- One procedure may list several people (one SKU, several cabins). HARD still keeps one person off two overlapping slots.
- Operators still want a **nurse-centric table** (nurse → assigned procedures), not only procedure → nurse.
- **Day substitutions** when the posted nurse is away are decided **only by the head doctor** — not by an automatic “any skilled free nurse” picker.

The satellite already had:

- one `Practitioner` list (no doctor / nurse / lab split) → now `staffKind`;
- `PractitionerSkill` = lasting capability;
- CLI-36 shifts = *when* a person works;
- CLI-31 `ProcedureRotationRule` = *patient* treatment rotation (naftalan → iod-brom), not staff posting.

None of those is the monthly duty matrix or an explicit day substitution ledger.

---

## Decision

### 1. Staff kind

**`Practitioner.staffKind`** = `DOCTOR | NURSE | LAB | BATH | MASSAGE`.

Bath attendants and massage therapists are their own kinds. The procedure duty chart lists doctors, nurses, bath attendants, and massage therapists together. The lab chart stays lab-only. A role in `/admin/access` stores the same kind; creating the role does not invent the kind.

- Hire from CP Workforce maps `satelliteRole` (`LAB_TECH` → `LAB`). SatAdmin may correct kind.
- Appointment day matrix lists **doctors only**.
- Duty roster page toggles **Nurses / Lab** on the same screen (`staffKind` on the roster).

### 2. Monthly matrix cardinality

**`StaffDutyRoster` + `StaffDutyLine`** — one draft or approved matrix per org / `YYYY-MM` / staff kind.

| Rule | Meaning |
|------|---------|
| Axis of truth | Rows = **procedure types** (SVC-*); a procedure may list **several** people |
| Uniqueness | `@@unique([rosterId, procedureTypeId, practitionerId])` — one row per person per procedure per month |
| One person, many procedures | Allowed |
| Several people, one procedure | Allowed. One SKU can have several cabins, so the month can post several people. HARD still stops one person covering two overlapping slots; the planner takes the next free posted person. **SOFT** keeps concurrency but Approve/Saxla/`planRosterStaffReassignment` pick **least type-load then least overlap** (not first `sortOrder`) so bath/massage names stay even when cabins are already balanced. |
| Home cabin (optional) | `StaffDutyLine.homeResourceId` — LOCATION from that procedure’s requirement pool. Empty = legacy independent cabin FIFO. When set, Saxla and Approve seat only the **pair** (this person + this cabin). That cabin is **exclusive** to the bound person — no other post may sit there; the bound person never seats on a foreign cabin. Preferred masseur inject must carry the same home. Two people on one procedure must not share the same home cabin. |
| Pair integrity (P1–P4) | Home set → move STAFF and LOCATION together. HARD keeps one person off overlapping wall-clock slots across procedure SKUs. A future `SCHEDULED` slot must not stay as occupied cabin + empty STAFF when posts exist — that is a **miss** (clear STAFF to null, **do not** move cabin; surface counts on Approve/Save). |
| Dual post (P6) | One person on several devices remains allowed (paper Nafta form). Roster UI warns when one person owns ≥2 procedure lines; Apply still HARD-skips and reports misses instead of inventing a silent fallback. |

`stable` copies the line (including home cabin) into the next month’s draft. Opening a new month seeds from the previous month.

**Not** a join table of arbitrary (nurse × procedure) pairs for co-responsibility. That would be true M:N and is explicitly rejected for the monthly process.

### 3. Screen — dual table views (CLI-38b UI)

Screen: `/sanatorium/nurse-roster` (permission `screen:sanatorium.nurse_roster` — DOCTOR + SatAdmin; head-doctor ops, not a catalog). Side nav under **Sanatorium** (not Facility master-data).

**One source of truth** (`StaffDutyLine`); **two layouts**, both real tables (no card-only boards):

| View | Rows | Assignment control |
|------|------|--------------------|
| **By procedure** (shipped baseline) | Procedure type | Assign people; optional home cabin per assignee chip |
| **By nurse** | Each nurse/lab tech in the roster staff pool | Chips of procedure types (+ optional home cabin) this person owns this month |

Toggle on the toolbar: `Procedures | Nurses` (i18n). Editing either view writes the same lines (assigning procedures to a nurse clears/reassigns those procedure rows’ `practitionerId`).

Absence warnings and `stable` remain visible in both views.

### 4. Absences (overlay)

**`StaffAbsence`** (vacation / sick / training / other) is clinic-local. CLI-36 `DAY_OFF` exceptions also warn on the matrix.

Finance HR vacation sync remains **out of band** until a later wave.

Absences **do not** by themselves choose a replacement nurse.

### 5. Day substitution — head doctor only (CLI-38b)

When the posted nurse cannot work a given calendar day (Asia/Baku), the **head doctor explicitly assigns a substitute** for that procedure (or set of procedures) on that date.

#### Target model

**`StaffDutyDayOverride`:**

| Field | Role |
|-------|------|
| `organizationId` | Tenant |
| `rosterId` or (`yearMonth` + `staffKind`) | Month context |
| `dutyDate` | Date in Asia/Baku (store UTC midnight of that civil day) |
| `procedureTypeId` | Which device/procedure |
| `practitionerId` | Substitute nurse/lab tech (required) |
| `reason` / `note` | Optional |
| `createdByUserId` | Audit |
| Uniqueness | Prefer `@@unique([organizationId, dutyDate, procedureTypeId, staffKind])` — one substitute per procedure per day |

API:

- `GET/PUT/DELETE` under `/api/sanatorium/nurse-roster/day-overrides`, gated by `api:sanatorium.nurse_roster`.
- List by `yearMonth` + optional `dutyDate`; roster GET also returns `dayOverrides[]`.

UI:

- Toolbar toggle **Procedures | Nurses**.
- From **by-nurse** view: substitute CTA for owned procedures.
- From **by-procedure** view: action “Substitute for date…” on a row; list/delete overrides per procedure.

#### Planner resolution order

For STAFF allocation on a procedure slot on civil day `D`:

1. If a **day override** exists for `(D, procedureType)` → use that practitioner (if free + skill rules below).
2. Else if month roster is **APPROVED** and a **posted** nurse exists and is **not** absent on `D` → use posted.
3. Else if posted is absent (or unassigned) and **no** override → **do not** auto-pick another skilled nurse. Surface as unallocated / warning / block per scheduling mode — head doctor must create an override (or change the monthly post).
4. Draft / missing roster: skilled pool for placement **without** claiming a named duty post — never as substitution for an absent posted nurse on an **APPROVED** roster.

Approving the **nurse** month (or saving an already approved nurse month) reassigns **STAFF** on `SCHEDULED` orders whose start is still in the future and inside that month. It also **creates** STAFF on OPEN `SCHEDULED` / `PENDING_PAY` day-buckets in that month that have **no** STAFF allocation yet (cabin stays null; same resolve order as open-attendance pin). The lab roster does not move those rows. **Time stays** (no auto shift of the clock). When the chosen post has a **home cabin**, Approve also moves the LOCATION allocation / `ProcedureOrder.resourceId` / booking onto that cabin if it is free in the same interval; if the home cabin is busy, the planner tries the **next posted person’s own home pair** — never the same person on a foreign cabin, and never another person kept on a claimed home. Current staff who are still posted are preferred so Approve relocates their cabin home rather than stealing the seat for the cabin owner. Without a home cabin, cabin stays as today unless that cabin is someone else’s exclusive home (then miss / other candidate). A day override wins over the monthly post (home cabin from the monthly line for that substitute when the override has none — UI shows the inherited cabin read-only). An absent posted nurse is not assigned.

**In-pass simulation:** within one Approve/Save pass the planner maintains mutable staff-busy and cabin-busy sets (including planned moves onto / off home cabins). A later slot in the same pass must not double-book a cabin that an earlier slot just claimed, and may take a cabin that an earlier slot is leaving.

**Home-pair first:** Approve runs two passes — (1) seat only slots whose current cabin already matches a posted home for that person×procedure, (2) fill the rest with full candidate walk (may move cabin). Within a pass, candidates whose home matches the current cabin are tried first. Overlapping dual-post home pairs for the same person still leave the later slot as a miss (HARD).

**Miss policy:** when every posted candidate is absent or HARD-busy (including blocked by non-movable occupations such as `PENDING_PAY` / `CHECKED_IN` / `IN_PROGRESS` staff), the slot’s STAFF is set to `null`, the cabin is **not** moved, and the API returns a reassign summary (`reassignedStaff`, `reassignedCabin`, `staffMisses`, `clearedToEmpty`, sample reasons). The roster toast shows those counts. Matrix check-in warns when STAFF is empty (soft warn — reception may still proceed after confirm).

**Layer B audit:** each changed or missed future slot writes `SatelliteAuditLog` (`entityType=ProcedureOrder`, `action=roster_reseat`) with before/after staff+cabin and `missReason` (Approve and Saxla-on-approved both stamp the acting user). Platform SuperAdmin reads the trail via `GET /api/procedures/:id/trace` (History on matrix card, guest Plan, nurse info modal).

**Course procedure feed (SA):** `GET /api/sanatorium/episodes/:id/procedure-journal` merges episode `package_assign` / `package_apply` audits, per-order `roster_reseat`, and lifecycle stamps from `ProcedureOrder` fields into one chronological feed (not a Plan clone). Entry: Course history modal → tab **Procedures** (platform SuperAdmin only). Row with `procedureOrderId` drills into the per-order Trace panel. Ops and Clinic Admin do not see the tab.

`CHECKED_IN`, `COMPLETED`, and past slots stay as they were. Saxla in home-cabin mode seats only a full pair (never LOCATION without STAFF).

UI: on `/sanatorium/nurse-roster`, each assignee chip (Procedures and Nurses views) may pick a cabin from that procedure’s LOCATION pool. Soft warnings: one person on ≥2 procedure lines; mixed home (some assignees have home, others empty) on the same procedure.

Skills: UI warns if override (or post) lacks `PractitionerSkill` for the procedure; override allowed with warning (same as monthly post).

### 6. AuthZ

- Read/write roster, absences, day overrides: `api:sanatorium.nurse_roster` / `screen:sanatorium.nurse_roster`.
- Same actors as today: head-doctor style DOCTOR role + SatAdmin; not reception by default.

---

## Explicitly out of scope

| Item | Notes |
|------|--------|
| True M:N monthly cells (several nurses co-responsible for one procedure) | Rejected for Nafta process (2026-09) |
| Silent auto-fallback to any skilled nurse when posted is absent | **Superseded** — head doctor day override only (CLI-38b) |
| Finance HR approved vacation import | Later |
| Applying CLI-36 shift grids onto the sanatorium resource matrix | Still open elsewhere |
| Separate lab-analyzer board | Same monthly matrix with `staffKind=LAB` |
| Nurse self-service substitution | Not allowed — head doctor chooses |

---

## Shipped vs planned

| Piece | Status |
|-------|--------|
| `staffKind`, monthly roster CRUD, approve, copy previous, absences, by-procedure table | **SHIPPED** (CLI-38) |
| Planner prefers APPROVED posted nurse; approve reassigns future SCHEDULED staff | **SHIPPED** |
| Dual view (by nurse table) | **SHIPPED** (CLI-38b) |
| `StaffDutyDayOverride` + UI + planner order (override → posted → no silent pool) | **SHIPPED** (CLI-38b) |
| Silent skilled-pool fallback when posted absent | **REMOVED** (CLI-38b) |

---

## Consequences

- Head doctor owns **month** (approve) and **day** (override) staffing truth.
- Dual views improve ops (“who covers what” vs “what does this nurse run”) without changing cardinality.
- FIFO placement and `/nurse?mine=1` follow day override, then posted nurse; they must not invent a substitute.
- Skills remain capability checks; duty remains posting; CLI-36 remains hours/exceptions.
- Login role `LAB_TECH` stays wired; lab-orders nav includes it.

---

## Migration notes (CLI-38b) — done

1. `StaffDutyDayOverride` + `/api/sanatorium/nurse-roster/day-overrides` + audit.
2. `resolveDutyCandidates` / `resolvePostedStaffForSlot` / `applyDutyFilter` — override → posted → empty on APPROVED gap; unit tests cover negative path.
3. Nurse-roster UI: Procedures|Nurses toggle + substitute modal.
4. `era-clinic/doc/UAT-SMOKE.md` step 12 updated for CLI-38b.
5. COVERAGE_MATRIX CLI-38b → SHIPPED.
