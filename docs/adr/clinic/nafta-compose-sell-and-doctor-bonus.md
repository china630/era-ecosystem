# ADR: Nafta composed package sell + doctor bonus extras (Wave D)

**Status:** Accepted — 2026-08-30

## Hotel compose

`composeNaftaPackageNightlySell` / `composeNaftaPackageNightlySellBreakdown`:

- **Same package** = the grid cell for the charged room type, meal, adult count, and that night's date.
- **Standart in the mix** = Standart cell of this room type for the Standart headcount; other packages at their standard-room cell (Premium uses its own flat cell).
- **No Standart, one package has two or more guests** = that package's cell of this room type; the others at base.
- **Dermo and Detoks, one each** = Dermo at this room type; Detoks at its standard-room single.
- The +96 companion and half-of-double are not the sell rule.
- Unresolved / EW Rate Code only, or a missing cell → do not invent sell.
- Night audit posts when `medicalPackageCode` (reservation or any pax) resolved — not only `ratePlan.medicalFlag`.
- `syncComposedDailyRates` writes `ReservationDailyRate`; FO folio shows breakdown (`packageCompose`).

## Clinic bonus

`ProcedureOrder.bonusEligible` at COMPLETED via `resolveBonusEligible` (`amountNet > 0`, not imported). Doctor-bonus report filters `bonusEligible`, splits **IN_HOUSE / WALK_IN**, applies `Tenant.doctorBonusPercentInHouse` / `doctorBonusPercentWalkIn` (default **0** until FO sets). Package confirm / in-quota lines with amountNet 0 are excluded (W3 entitlement charge keeps package fulfillment at 0).

Paid extras store `prescribedByPractitionerId`: the acting practitioner when they are a doctor, otherwise the earliest `EpisodeCareDoctor` on the episode. Rows that were written without a doctor are backfilled the same way (`prisma/scripts/backfill-extra-prescriber.ts`). The procedure report `fulfillment` view counts package and extra assigned (`scheduledAt`) versus completed (`completedAt`); the amount column is completed paid extras only. `/reports/revenue` sums paid extras, paid lab items, and paid visit lines by the revenue code resolved at read time.

**Honesty (2026-12-04, amended):** `/reports/bonus` is **COMPLETED paid extras × schedule rates** — `inPackage: false` and `amountNet > 0` only (same rule as `bonusEligible` / procedure-report Yekun). No catalog fill when `amountNet = 0`. `PENDING_PAY` and package in-quota are excluded. Labs/visits with `amountNet > 0` still enter category columns; `procedureCompletedExtraAzN` and `bonusProcedureTurnover` align on procedure extras.

## Owner KPI money (home)

Executive `blocks.*.amount` hero = **cash paid** (`paidAt` in range on extras). Separate fields: `amountCompleted` (`completedAt`) and `amountPending` (unpaid extras in schedule window). Package qty is never AZN. Procedures use SQL `groupBy`/`aggregate`; do not treat schedule-window `amountNet` sum as cash.

## Related

HOT-PKG-03 (API until UAT), CLI-53 SCREEN; out of CASH/SAN rollups. Amends [hotel-bar-accounting-vs-package-sell.md](./hotel-bar-accounting-vs-package-sell.md).
