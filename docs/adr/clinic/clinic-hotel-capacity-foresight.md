# ADR: Clinic → hotel capacity foresight

## Status

Accepted — 2026-07-14 · Amended — 2026-12-02 (tenant thresholds; guest-eq opt-in)

Related: [clinic-procedure-day-ops.md](./clinic-procedure-day-ops.md) · [sanatorium-vnext.md](./sanatorium-vnext.md)

## Context

Hotel can sell more medical package stays than clinic procedure inventory can absorb. Ops need **early warning** (remaining ~10–15%) and a **hard stop** when inventory is exhausted — without paper coordination.

Clinic exposes weekly **slot inventory** (`remainingPct`) plus an optional **guest-equivalent** heuristic (`scheduledSlots / proceduresPerGuestWeek`). Hardcoding guest-eq ≥ 125 as critical falsely blocked Nafta medical booking while cabinets still had free slots.

## Decision

### Source of truth (window)

Default evaluation window: **calendar week containing `refDate`** (Mon–Sun).

| Metric | Definition |
|--------|------------|
| `totalSlots` | Sum of working slots × resource capacity across the window (resource day matrix; lunch/blocked hours excluded) |
| `occupiedSlots` | Distinct slot cells with a booking overlap |
| `remainingPct` | `(totalSlots − occupiedSlots) / totalSlots × 100` |
| Guest-equivalent | Secondary signal only (`scheduledSlots / capacityProcsPerGuestWeek`) |

### Thresholds (tenant settings; env may override %)

Stored on `Tenant` (SatAdmin `/admin/settings`). Defaults are **Nafta-safe**:

| Field | Default | Role |
|-------|---------|------|
| `capacityWarnPct` | **15** | Soft warn when `remainingPct ≤` |
| `capacityCriticalPct` | **0** | Critical + `bookingAllowed=false` when `remainingPct ≤` |
| `capacityProcsPerGuestWeek` | **8** | Guest-eq divisor |
| `capacityGuestEqMode` | **`off`** | `off` / `warn` / `block` |
| `capacityGuestWarnEq` | null | Soft guest-eq band (unused when null or mode off) |
| `capacityGuestCriticalEq` | null | Block guest-eq band (only when mode=`block`) |

Env (deploy override of % only): `CLINIC_CAPACITY_WARN_PCT`, `CLINIC_CAPACITY_CRITICAL_PCT`.

| Level | When | Hotel behavior |
|-------|------|----------------|
| `ok` | Above warn thresholds | Silent |
| `warning` | Slot remaining ≤ warn **or** (mode≠off and guest-eq ≥ warnEq) | Soft banner; **booking allowed** |
| `critical` | Slot remaining ≤ critical **or** (mode=`block` and guest-eq ≥ criticalEq) | Soft banner + **`bookingAllowed=false`** |

Classic bands 120 / 125 remain **documentation / optional SatAdmin values**, not active defaults. Mode `warn` never escalates guest-eq to critical.

### Integration

1. **Pull (authoritative for gate):** hotel `GET /api/capacity/summary?date=` with bridge secret. Response includes `remainingPct`, `totalSlots`, `occupiedSlots`, `warnPct`, `criticalPct`, `guestEqMode`, `riskDriver` (`slots`|`guestEq`|`both`|`none`), `bookingAllowed`, `from`/`to`, `message` (wording follows `riskDriver` — guest-eq critical must not claim “slots exhausted”).
2. **Push (foresight):** clinic emits `SATELLITE_CLINIC_CAPACITY_CHANGED` when evaluated risk **changes** (debounced via tenant `lastCapacityRiskLevel`). Payload may include `guestEqMode` + `riskDriver`. MVP consumes **pull** on executive + booking assert.

### Non-goals

Per-room “95 beds” mapping; biometrics; blocking walk-in appointments on `/appointments`.

## Consequences

- Medical package create fails only on `critical` (slot empty **or** explicit guest-eq block mode).
- Soft warn does not block check-in of guests already booked.
- Nafta default `guestEqMode=off` → high guest-eq alone does **not** block hotel medical booking.
- UAT: change SatAdmin thresholds → summary / hotel gate follows; mode off → high guest-eq stays bookable while slots remain.
