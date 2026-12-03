# Clinic — admin left-nav information architecture

## Status

Accepted, 2026-11-30.

## Context

SatAdmin setup items lived under two overlapping sections: **Catalogs** and **Rules & data**. Master data (practitioners, rooms, resources, procedure types), LIS blanks, note templates, cutover import, and working hours were mixed with price catalogs and seating rules. Ops could not tell “what we sell/pick” from “where/who works” from “how the clinic behaves.”

## Decision

Split setup into four sections (plus Platform):

| Section | Owns |
|---------|------|
| **Catalogs** | Service prices, departments, diagnostic catalog, ICD favorites, diet tables, packages, body parts, physio sites, outpatient patient forms |
| **Facility & staff** | Four nav rows into `/admin/master-data` tabs: practitioners, rooms, resources, procedure types (same page; query `tab=` for highlight) |
| **Rules** | Procedure rules (sanatorium) + working hours / clinic calendar |
| **Templates** | Clinical note templates + LIS / Word blank profiles |
| **Platform** | Cutover import, ops wipe, audit, links, org settings, accounts |

Reports stay above setup. Ops day sections (Front desk / Clinical / Sanatorium) are unchanged.

Practitioners use bare `/admin/master-data` (default tab); other facility rows use `?tab=rooms|resources|procedureTypes` so kit `navHrefMatches` / `bestMatchingNavHref` light the correct row. Clinic `resolveClinicActiveWithLane` also keys Facility rows off `tab` (same idea as lab `lane`). In-page tab clicks `router.replace` the same query shape so the left nav stays in sync.

## Consequences

- Nav-only in the first wave; no new admin routes required.
- Optional follow-up: dedicated `/admin/practitioners` (etc.) URLs; nest procedure-load under resource matrix.
- Permissions and presets on each href stay the same as before the split.
