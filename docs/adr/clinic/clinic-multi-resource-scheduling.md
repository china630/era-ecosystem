# ADR: Clinic multi-resource scheduling (Pattern A / Pattern B)

## Status

Accepted — 2026-07-18

Related: [clinic-procedure-day-ops.md](./clinic-procedure-day-ops.md) · [clinic-scheduling-time-layers.md](./clinic-scheduling-time-layers.md) · [clinic-product-lines-and-presets.md](./clinic-product-lines-and-presets.md) · [sanatorium-vnext.md](./sanatorium-vnext.md) (SV6)

Amended 2026-08-21 — staff calendars stay independent of cabin resource gap.  
Amended 2026-11-30 — optional duty-line **home cabin** binds a posted person to one LOCATION for that SKU; the seat search then takes the free **pair** (person + home cabin), not independent FIFO. Unset home cabin keeps the prior independent pick. See [clinic-staff-duty-roster.md](./clinic-staff-duty-roster.md).  
Amended 2026-12-03 — SOFT pick is least **procedure-type** pass load, then overlap (planner seating + roster reseat); shared pools (e.g. 4-chamber) are not starved by other SOFT SKUs.

## Context

Hotel inventory books a single scarce unit (room-night). Clinic procedures consume **multiple actors for one interval**: a cabin/device and a qualified practitioner. Bolting `practitionerId` onto cabin `ResourceBooking` conflates preference with capacity and blocks a staff timeline.

Industry practice (FHIR Appointment participants, ambulatory EHR, spa multi-resource holds): a **service** declares requirements; the engine finds a time where **all** required calendars are free.

## Decision

### Pattern A — Sanatorium (`sanatorium_clinical`)

Equal multi-resource search for procedures:

1. `ProcedureTypeRequirement` lists roles: `LOCATION` | `EQUIPMENT` | `STAFF` (quantity, preferred `resourceCode`/`resourceKind`, `staffMode` HARD|SOFT).
2. `PractitionerSkill` links practitioners to procedure types they may perform.
3. `ProcedureAllocation` is SoR for who/what is held (`resourceId` XOR `practitionerId` by role) on `[startsAt, endsAt)`.
4. `ProcedureOrder.resourceId` remains a **denormalized Location/Equipment projection** for the reception matrix (rows = physical resources).
5. `ResourceBooking` is write-through from the LOCATION/EQUIPMENT allocation for legacy queries.
6. **Staff modes (enforced):**
   - **HARD** — practitioner exclusivity: overlapping STAFF allocation blocks the slot.
   - **SOFT** — shared nurse pool: any skilled practitioner may be assigned; concurrency is allowed (load-balanced). **Ops model:** one nurse may cover several cabins in parallel; we do **not** model several nurses on one cabin. Physical `Resource.capacity` remains the scarce constraint (e.g. ozone cabin capacity=3; Halqa often 1).
   - **SOFT pick order (2026-12-03):** among eligible posted/skilled people — (1) least **pass load for this procedure type**, (2) least concurrent overlap, (3) duty `sortOrder` / id. Overlap never blocks SOFT (unlike HARD). Load is **per procedure type** so a shared pool (e.g. 4-chamber naftalan on all bath attendants) is not starved by Kişi/Qadın piles. Planner seating, `pickSoftStaff`, and roster Approve/Saxla reseat share this rule.

Availability = AND(physical free by capacity **and resource gap**, skilled staff available under the type's STAFF `staffMode`). Resource gap is a property of the **procedure type** (cabin/device idle after occupancy), not of the nurse. **SOFT** staff may be assigned to overlapping LOCATION slots (shared pool, load-balanced). **HARD** staff is exclusive on `[startsAt, endsAt)` only — `countStaffHardBusy` does not add the cabin turnover minutes. Do not copy `resourceGapMinutes` onto SOFT nurses. See [clinic-scheduling-time-layers.md](./clinic-scheduling-time-layers.md).

No skilled practitioner configured ⇒ slot unavailable (bootstrap: any active practitioner). New types default STAFF to **SOFT**; bath/massage sanatorium types stay SOFT when one person covers several cabins.

### Pattern B — Outpatient clinic (`outpatient` appointments)

Practitioner is the **primary** scarce calendar. Optional `Appointment.resourceId` is a **secondary** location/equipment constraint (plus legacy `roomCode` for display). Conflict checks: practitioner first; if `resourceId` set, also reject overlapping appointments on that resource. No equal multi-resource search in v1.

### Explicitly not in this wave

- Merging `Practitioner` into `Resource` kind=STAFF.
- Staff timeline board (nurse/staff projection) — future; Location board UX is shipped.
- (Removed 2026-12-03) Soft-staff concurrency enforcement — SOFT load-balance is implemented; exclusivity remains HARD-only.

## Consequences

- Master data: SatAdmin maintains skills and procedure requirements. **Cabinet pool:** several LOCATION/EQUIPMENT `resourceCode` rows on one type; `/admin/master-data` MULTI picker; FIFO uses the first free cabin (`listPhysicalRequirementResources`).
- FIFO planner, available-slots, and reschedule must assign STAFF allocations.
- **Location board UX shipped** — `/sanatorium/resources` sticky matrix with merged bars, status colors, DnD; calendar slots carry `endsAt` / `status` / `procedureCode`; nurse `GET /api/procedures?mine=1` filters STAFF allocations.
- **Tenant working hours** — `Tenant.dayStartHour` … `closedWeekdays` drive FIFO planner, resource calendar, and matrix slot grid; SatAdmin edits via `/admin/settings`.
- **Matrix filters (2026-07)** — horizon (+1h/+3h from now on today, Baku) and patient name filter on reception board.
- **Staff timeline** remains future = projection of STAFF allocations (same SoR).