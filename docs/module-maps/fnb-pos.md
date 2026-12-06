<!-- moved from era-fnb-pos/.cursor/rules/era-fnb-pos-module-map.mdc on 2026-12-06; body preserved, links normalized -->

# era-fnb-pos — module map

| Route | API | Role |
|-------|-----|------|
| `/floor` | tickets, lines qty, pay, void, tables, outlets, sold-out | Cashier till — hall chips (`PosHall`, blank hall = main) above the table cards, vertical category rail and dishes in one block, check on the right |
| `/floor/hall` | `GET /api/tables`, `POST /api/tables` | Hall grid for `hallMode` outlets. Occupied cell: check, waiter, covers, total, Baku time. New table is `api:tables.manage` |
| `/reports/x` | `GET /api/reports/x`, `GET /api/reports/handover` | X report (open till line, hideable blocks) plus room handover and one cash act per outlet |
| `/reports/journal` | `GET /api/reports/journal` | Manager day journal. White till, yellow room, purple limit. `screen:sales` |
| `/admin/limits` | `GET/POST /api/admin/limit-holders`, `POST …/settle` | Debt ceiling per person. Ceiling returns only after settle |
| `/sales` | `GET /api/sales?scope=today\|shift&date=&channel=&method=&shiftId=` | Sales journal (`screen:sales` — cashier and manager, not waiter). “Today” is the business day. Rows show who closed the check and the shift open time. Drawer filter lists that day’s shifts. Cash drawer is one strip per closed shift. Closed-check Stage1 actions: change-tender / transfer-to-room / refund |
| `/admin/fiscal-status` | `GET /api/admin/fiscal-status`, `POST /api/tickets/:id/fiscal/retry`, `POST …/fiscal/manual-mark` | Manager fiscal watch list (`screen:sales`). Retry + manual mark with PIN |
| `/reports/day-close` | `GET/POST /api/shifts/:id/day-close`, `POST …/card-settlement` | Gün sonu sheet + card settlement entry (`screen:sales` / executive) |
| `/print/adisyon/[ticketId]` | `GET /api/tickets/:id` | Browser 80mm adisyon (Stage1 HTML print) |
| `/select-outlet` | `GET /api/outlets`, `POST /api/outlets/select` | Elektra gate after password/SSO — pick outlet; cookie `era_fb_outlet_id`. ADR fnb-outlet-capabilities-and-gate |
| `/pin` | `POST /api/auth/terminal` (`outletId` / `needOutlet`), `POST /api/auth/pin` | Tablet pair: password → outlet tiles → name + PIN |
| `/m/[slug]` | `GET /api/public/menu/[slug]` | Public QR read-only (no guest order). Outlet by `publicSlug` per pool org (orch registry / process org) with the tenant filter on; registry down → 503 |
| `/orders` | tickets, pay, offline replay | Cashier / manager |
| `/kds` | kds fire | `fnb_kitchen_kds` |
| `/garson` | `GET /api/print-jobs?type=KITCHEN_READY`, PATCH print-job | Waiter board — KDS DONE → PrintJob notify (`fnb_kitchen_kds`) |
| `/admin/access` | `/api/admin/roles`, `…/permissions`, refresh-permissions, `GET /api/internal/v1/workforce/roles` | `admin:access_manage` + `screen:admin.access` — Variant A matrix; role code+name pushed to CP catalog |
| `/admin/menu` | menu CRUD, `/api/menu/[id]/prices`, `/api/menu/export`, `/api/menu/suggest`, `GET /api/admin/finance-products`, `GET /api/admin/hotel-revenue-codes` | `api:menu.manage` for the menu. The revenue list and the outlet revenue code use `api:hotel.revenue_codes`. Charge order: menu category, then outlet |
| `/admin/tables` | tables | `api:tables.manage` / `screen:admin.tables` |
| `/pin` | `POST /api/auth/terminal`, `POST /api/auth/pin` `{ staffId, pin }` | Paired tablet only. Five failures lock that person for 15 minutes. Çıxış and idle of a PIN session return to this name list |

Hotel-only (403 `FNB_HOTEL_MODE_OFF` when `hotelMode=false`, regardless of edition): banquets, in-house, room-charge, defer-to-hub, room-service.

Edition / preset / hotel mode are three fields on `FnbOrgProfile` (`src/lib/fnb-edition.ts`, ADR era-kafe-edition §1a). `GET /api/edition` → `{ edition, hotelMode, enabledPresets, allowedPresets, kitchen, activeModules }`. `/api/auth/me` also returns `edition`, `enabledPresets`, `activeModules`, `hotelMode`.

Sidebar: `useOpsNavProfile` + `visibleOpsNavItems` (`@era/satellite-kit/ui`). Each row: `permission`, `preset` (`cafe` / `restaurant`), modules, plus `when` from **selected outlet capabilities** (`capTill` / `capTables` / `capBuffetPlanner` on `/api/auth/me.selectedOutlet`). Buffet → `fnb_buffet_planner` ∩ buffetPlanner; Zal/Masalar → till/tables. Shell reads only `/api/auth/me` once.

Org bind: runtime-config `onSharedOrgSnapshot` → `FnbOrgProfile` + kafe outlet/T-01. Ops default: KAFE → NAFTANI → first active (`resolveOpsOutlet` — never invents `RESTAURANT`). Public signup: orch S2S `POST /api/internal/v1/kafe/bootstrap-owner`. Quotas: 120 ticket creates/min/org, 600 QR reads/min/IP.

**SaaS:** login JWT `organizationId`; Kafe onboard upserts `SatelliteEndpoint` to pool URL (`ERA_FNB_POS_ORIGIN`). Schema+kit SHARED is in production path; live two-org field UAT remains a Product-Readiness 🟡, not a missing process. Line tables `ticket_lines`, `menu_item_prices`, `daily_menu_entries` carry `"organizationId"` (hotel column name), backfilled from the parent.
| `/orders` | tickets, in-house link, room-charge, pay via `GET /api/payment-methods` (org Sync catalog; fallback CASH/CARD/TRANSFER), `defer-to-hub`, shift panel (`POST /api/shifts/drop`, Z close with counted cash) | Waiter / manager |
| `/kds` | kds fire | Kitchen |
| `/admin/menu` | `/api/menu`, `/api/menu/categories`, `/api/menu/[id]`, `/api/menu/[id]/prices` | Manager — category rail + one dish table (name, price); search; inactive hidden; PLU/recipe/image inside dish modal |
| `/admin/cedvel` | `GET/POST /api/admin/cedvel/week` (+ copyPreviousWeek), `…/personnel`, `…/binding` | Manager — WEEK_PERSON staff cədvəl (last before Settings). Click cell → shift; settings collapsed. Workforce picker. PIN `StaffRoster` / `/api/labor/roster` unchanged. ADR [hotel-department-duty-schedules](../adr/hotel-department-duty-schedules.md). UAT open — not SHIPPED |
| `/admin/import` | `/api/import`, `/api/import/[entity]` | Manager — shell item **Cutover import**. EN `#30`/`#31`: category `Revenue Code` (41xx); dish `Finance SKU` + `Recipe SKU` (BOM SoT Finance). Order: product-groups → product-cards → fnb-transactions |
| `/admin/tables` | `/api/halls`, `/api/halls/[id]`, `/api/tables`, `/api/tables/[id]` | Manager — halls on the left, tables of the selected hall on the right. `hallId` null is the main hall. |
| `/admin/daily-menu` | `/api/admin/daily-menu` | Manager |
| `/admin/buffet` | Plans APIs below | Planlar — module `fnb_buffet_planner`; spawn week + kind filter; covers rollup; composition modals |
| `/admin/buffet/templates` | `…/templates` (+ `[id]`, `slots`, `spawn`, `capture-from-plan`) | Şablonlar — `kind` GUEST\|STAFF; list + composition ModalShell; 21-slot seed |
| `/admin/buffet/management` | `…/management-meals`, `…/management-eaters` | Rəhbərlik — date×meal grid; roster from orch leadership; today sign; past lock |
| `/admin/buffet/forecast` | `…/guest-nights`, `…/guest-nights/sync-hotel`, `…/forecast-pack` (read) | Proqnoz — guest-nights calendar + hotel pax sync |
| `/admin/buffet/norms` | `…/forecast-pack` (PATCH norms/bands) | Normalar — key SKU + bands |
| `/admin/buffet/cost-run` | `…/cost-run-export`, `…/hybrid-handoff`, `…/staff-plans/cost-run-export` | Maya dəyəri — PageHeader CTAs; KPI planks always; Finance URL from Settings integrations |
| (buffet APIs shared) | `/api/admin/buffet/plans` (+ status), `…/plans/[id]`, copy, lines, materials, publish-daily-menu, menu-items, covers-rollup, staff-plans | Manager/Kitchen — Settings `/admin/settings` + `/api/settings/buffet-cost` (`productionFactorPct*`, `forecastPack`, overlap). ADR [fnb-buffet-planner](../adr/fnb-buffet-planner.md) · [fnb-buffet-cost-attribution](../adr/fnb-buffet-cost-attribution.md); UAT open — not SHOW |
| `/admin/settings` | `GET/PATCH /api/settings/business-day`, `GET/PATCH /api/settings/presets`, `GET/PATCH /api/settings/buffet-cost`, `GET/PATCH /api/settings/integrations`, `GET/POST /api/outlets`, `PATCH/DELETE /api/outlets/[id]` | Outlets + buffet cost + **Finance web URL** in `integrationSettingsJson` (Open Finance). Hotel/HR S2S = peer / orch resolve — not Settings Hotel/Orch fields. ADR [fnb-outlet-capabilities-and-gate](../adr/fnb-outlet-capabilities-and-gate.md) · [fnb-buffet-planner](../adr/fnb-buffet-planner.md) |
| `/admin/audit` | `GET /api/admin/audit?entityType&entityId&action&dateFrom&dateTo&userId&limit` | SatAdmin mutation audit (`screen:admin.settings`). Default `HTTP_MUTATION`; TicketLine / Ticket / Role Layer B. FNB-AUD-01 SCREEN; UAT open — not SHIPPED |
| `/admin/links` | `GET/PATCH /api/admin/links` → CP internal channels | SatAdmin peer channels + money mode (`screen:admin.settings`); ACCEPTOR inbound disable; CP-CHANNELS-01 SCREEN. LOCAL_CASHIER pay + Z-close assert `REVENUE_EVENT` before mutate |

Integration: `GET /api/in-house`, `GET /api/banquets`, `GET /api/billing/context`, `GET /api/edition` (`folioPostEnabled` / `settlementEnabled` fail-closed channel flags), PMS room-charge + settlement pending bridge gated by CP channels (`FOLIO_POST` / `SETTLEMENT`; `POST /api/tickets/[id]/defer-to-hub`, `POST /api/integration/settlement-confirmed`); each dish line sends its finance sku, portion qty, and the outlet finance warehouse. A discount is spread onto the lines; quantity stays when the total is 0. Opening a shift pulls FNB channel prices onto dishes and appends the price journal. Hotel night audit polls `GET /api/internal/v1/shifts/open` with the hotel hub organization. A department shift is reported under that hub org. Room charge sends the menu category revenue code, otherwise the outlet code. Menu file import: wizard `#30`/`#31` or ops `clean-nafta-product-cards.ts` → `split-nafta-menu-import.ts` / `import-menu-cards.ts` (revenue on category; laundry/SPA/souvenirs skipped). CP staff: `POST /api/integration/staff-provision` (`enterRequestTenant`, scrypt User hash, SHA-256 PIN roster). Standalone GL: `SATELLITE_FB_SALE_COMPLETED` on local pay, `SATELLITE_FB_SHIFT_CLOSED` on Z-close. Org bind: `GET/POST /api/internal/v1/organization/bind` (ADR satellite-organization-bind).

**SaaS Wave 3 request tenant:** staff login/SSO JWT `organizationId`; middleware (kit `createSatelliteStaffMiddleware`) `x-era-organization-id`; `getSatelliteSession` (`src/lib/session.ts`): token org, active user or PIN roster row, `requireFnbSatellite(org)`, grants from the role (one call per handler inside `try`; no process bind); ops stamps via `requestOrganizationId()`. Password logout sets `era_fnb_login_choice=password` so a paired tablet redirects to `/login`; `/pin` clears it. SHARED topology is not a sell claim / no TENANT Scaffold ✅.

## Platform billing status

`GET /api/platform/billing-status` — `app/api/platform/billing-status/route.ts` re-exports `@era/satellite-kit/billing/status-route` (banner in `EraAppRouteShell`). Staff calls the orchestrator denies (SOFT_BLOCK export, HARD_BLOCK write) get 402 from kit `readSatelliteStaffSession`; `handleRouteError` returns `{ error, code, billingStatus }`. ADR `docs/adr/billing-enforcement-satellites.md`.
