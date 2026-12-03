# F&B POS — API inventory (F0 draft)

Scanned from `nest/native/controllers/*.ts`. UI caller column is best-effort.

**Likely duplicates / legacy (manual):**

- `GET/PATCH api/admin/integration-settings` — overlaps `stock.consumptionEnabled` with `api/admin/fnb-settings` (both persist `FnbSetting`; prefer `fnb-settings` for full §2.5 keys).
- `doc/openapi/fb-pos-pms-bridge.yaml` vs `fnb-pos-pms-bridge.yaml` — two filenames for PMS bridge docs.
- Buffet admin surface has parallel staff-plan routes (`admin/buffet/staff-plans/*` vs templates/plans).

**OpenAPI skeleton:** `doc/openapi/fnb-pos-api-v1.yaml` (POS main paths only).

| Method | Path | Permission | Body | UI caller | Notes |
|--------|------|------------|------|-----------|-------|
| GET | `api/admin/audit` | — | — | unknown | `admin_audit.ts` |
| GET | `api/admin/buffet/cost-run-export` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_cost-run-export.ts` |
| POST | `api/admin/buffet/cost-run-export` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_cost-run-export.ts` |
| GET | `api/admin/buffet/covers-rollup` | ADMIN_BUFFET | — | unknown | `admin_buffet_covers-rollup.ts` |
| GET | `api/admin/buffet/forecast-pack` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_forecast-pack.ts` |
| PATCH | `api/admin/buffet/forecast-pack` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_forecast-pack.ts` |
| GET | `api/admin/buffet/guest-nights` | ADMIN_BUFFET | — | unknown | `admin_buffet_guest-nights.ts` |
| PUT | `api/admin/buffet/guest-nights` | ADMIN_BUFFET | — | unknown | `admin_buffet_guest-nights.ts` |
| DELETE | `api/admin/buffet/guest-nights` | ADMIN_BUFFET | — | unknown | `admin_buffet_guest-nights.ts` |
| POST | `api/admin/buffet/guest-nights/sync-hotel` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_guest-nights_sync-hotel.ts` |
| GET | `api/admin/buffet/hybrid-handoff` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_hybrid-handoff.ts` |
| DELETE | `api/admin/buffet/lines/:lineId` | ADMIN_BUFFET | — | unknown | `admin_buffet_lines__lineId.ts` |
| GET | `api/admin/buffet/management-eaters` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_management-eaters.ts` |
| POST | `api/admin/buffet/management-eaters` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_management-eaters.ts` |
| PATCH | `api/admin/buffet/management-eaters/:id` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_management-eaters__id.ts` |
| GET | `api/admin/buffet/management-meals` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_management-meals.ts` |
| POST | `api/admin/buffet/management-meals` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_management-meals.ts` |
| DELETE | `api/admin/buffet/management-meals/:id` | ADMIN_BUFFET | — | unknown | `admin_buffet_management-meals__id.ts` |
| GET | `api/admin/buffet/menu-items` | ADMIN_BUFFET | — | unknown | `admin_buffet_menu-items.ts` |
| GET | `api/admin/buffet/plans` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_plans.ts` |
| POST | `api/admin/buffet/plans` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_plans.ts` |
| GET | `api/admin/buffet/plans/:id` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_plans__id.ts` |
| PATCH | `api/admin/buffet/plans/:id` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_plans__id.ts` |
| POST | `api/admin/buffet/plans/:id/copy-lines-from-last` | ADMIN_BUFFET | — | unknown | `admin_buffet_plans__id_copy-lines-from-last.ts` |
| POST | `api/admin/buffet/plans/:id/copy` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_plans__id_copy.ts` |
| POST | `api/admin/buffet/plans/:id/lines` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_plans__id_lines.ts` |
| GET | `api/admin/buffet/plans/:id/materials` | ADMIN_BUFFET | — | unknown | `admin_buffet_plans__id_materials.ts` |
| POST | `api/admin/buffet/plans/:id/publish-daily-menu` | ADMIN_BUFFET | — | unknown | `admin_buffet_plans__id_publish-daily-menu.ts` |
| GET | `api/admin/buffet/staff-plans` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_staff-plans.ts` |
| POST | `api/admin/buffet/staff-plans` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_staff-plans.ts` |
| GET | `api/admin/buffet/staff-plans/:id` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_staff-plans__id.ts` |
| PATCH | `api/admin/buffet/staff-plans/:id` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_staff-plans__id.ts` |
| PUT | `api/admin/buffet/staff-plans/:id/slots` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_staff-plans__id_slots.ts` |
| DELETE | `api/admin/buffet/staff-plans/:id/slots` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_staff-plans__id_slots.ts` |
| GET | `api/admin/buffet/staff-plans/cost-run-export` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_staff-plans_cost-run-export.ts` |
| GET | `api/admin/buffet/templates` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_templates.ts` |
| POST | `api/admin/buffet/templates` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_templates.ts` |
| GET | `api/admin/buffet/templates/:id` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_templates__id.ts` |
| PATCH | `api/admin/buffet/templates/:id` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_templates__id.ts` |
| POST | `api/admin/buffet/templates/:id/capture-from-plan` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_templates__id_capture-from-plan.ts` |
| PUT | `api/admin/buffet/templates/:id/slots` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_templates__id_slots.ts` |
| DELETE | `api/admin/buffet/templates/:id/slots` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_templates__id_slots.ts` |
| POST | `api/admin/buffet/templates/:id/spawn` | ADMIN_BUFFET | zod body | unknown | `admin_buffet_templates__id_spawn.ts` |
| GET | `api/admin/cedvel/binding` | SCREEN_ADMIN_ROSTER | zod body | unknown | `admin_cedvel_binding.ts` |
| PUT | `api/admin/cedvel/binding` | SCREEN_ADMIN_ROSTER | zod body | unknown | `admin_cedvel_binding.ts` |
| GET | `api/admin/cedvel/personnel` | SCREEN_ADMIN_ROSTER | — | unknown | `admin_cedvel_personnel.ts` |
| GET | `api/admin/cedvel/week` | SCREEN_ADMIN_ROSTER | zod body | unknown | `admin_cedvel_week.ts` |
| POST | `api/admin/cedvel/week` | SCREEN_ADMIN_ROSTER | zod body | unknown | `admin_cedvel_week.ts` |
| GET | `api/admin/daily-menu` | ADMIN_DAILY_MENU | zod body | unknown | `admin_daily-menu.ts` |
| PUT | `api/admin/daily-menu` | ADMIN_DAILY_MENU | zod body | unknown | `admin_daily-menu.ts` |
| POST | `api/admin/daily-menu` | ADMIN_DAILY_MENU | zod body | unknown | `admin_daily-menu.ts` |
| GET | `api/admin/finance-products` | MENU_MANAGE | — | unknown | `admin_finance-products.ts` |
| GET | `api/admin/fnb-settings` | SCREEN_ADMIN_SETTINGS | — | unknown | `admin_fnb-settings.ts` |
| PATCH | `api/admin/fnb-settings` | SCREEN_ADMIN_SETTINGS | — | unknown | `admin_fnb-settings.ts` |
| GET | `api/admin/hotel-revenue-codes` | HOTEL_REVENUE_CODES | — | unknown | `admin_hotel-revenue-codes.ts` |
| GET | `api/admin/integration-settings` | ADMIN_INTEGRATION | zod body | unknown | `admin_integration-settings.ts` |
| PATCH | `api/admin/integration-settings` | ADMIN_INTEGRATION | zod body | unknown | `admin_integration-settings.ts` |
| GET | `api/admin/limit-holders` | OUTLETS_MANAGE | zod body | unknown | `admin_limit-holders.ts` |
| POST | `api/admin/limit-holders` | OUTLETS_MANAGE | zod body | unknown | `admin_limit-holders.ts` |
| POST | `api/admin/limit-holders/:id/settle` | OUTLETS_MANAGE | zod body | unknown | `admin_limit-holders__id_settle.ts` |
| GET | `api/admin/links` | — | — | unknown | `admin_links.ts` |
| PATCH | `api/admin/links` | — | — | unknown | `admin_links.ts` |
| GET | `api/admin/roles` | — | zod body | unknown | `admin_roles.ts` |
| POST | `api/admin/roles` | — | zod body | unknown | `admin_roles.ts` |
| PATCH | `api/admin/roles/:code` | — | zod body | unknown | `admin_roles__code.ts` |
| DELETE | `api/admin/roles/:code` | — | zod body | unknown | `admin_roles__code.ts` |
| GET | `api/admin/roles/:code/permissions` | — | zod body | unknown | `admin_roles__code_permissions.ts` |
| PATCH | `api/admin/roles/:code/permissions` | — | zod body | unknown | `admin_roles__code_permissions.ts` |
| POST | `api/auth/login` | — | — | unknown | `auth_login.ts` |
| GET | `api/auth/login` | — | — | unknown | `auth_login.ts` |
| POST | `api/auth/logout` | — | — | unknown | `auth_logout.ts` |
| GET | `api/auth/me` | — | — | unknown | `auth_me.ts` |
| POST | `api/auth/pin` | — | zod body | unknown | `auth_pin.ts` |
| POST | `api/auth/session/refresh-permissions` | — | — | unknown | `auth_session_refresh-permissions.ts` |
| POST | `api/auth/sso/exchange` | — | — | unknown | `auth_sso_exchange.ts` |
| GET | `api/auth/terminal` | — | — | unknown | `auth_terminal.ts` |
| POST | `api/auth/terminal` | — | — | unknown | `auth_terminal.ts` |
| GET | `api/banquets` | — | — | unknown | `banquets.ts` |
| GET | `api/billing/context` | — | — | unknown | `billing_context.ts` |
| GET | `api/dashboard/today` | — | — | unknown | `dashboard_today.ts` |
| GET | `api/delivery-inbox` | — | zod body | unknown | `delivery-inbox.ts` |
| POST | `api/delivery-inbox` | — | zod body | unknown | `delivery-inbox.ts` |
| POST | `api/delivery-inbox/:id/accept` | — | — | unknown | `delivery-inbox__id_accept.ts` |
| GET | `api/edition` | — | — | unknown | `edition.ts` |
| POST | `api/events/dispatch` | — | — | unknown | `events_dispatch.ts` |
| GET | `api/fiscal/devices` | TICKETS_PAY | — | unknown | `fiscal_devices.ts` |
| GET | `api/halls` | TABLES_MANAGE | zod body | unknown | `halls.ts` |
| POST | `api/halls` | TABLES_MANAGE | zod body | unknown | `halls.ts` |
| PATCH | `api/halls/:id` | TABLES_MANAGE | zod body | unknown | `halls__id.ts` |
| DELETE | `api/halls/:id` | TABLES_MANAGE | zod body | unknown | `halls__id.ts` |
| GET | `api/health` | — | — | unknown | `health.ts` |
| GET | `api/import` | — | — | unknown | `import.ts` |
| POST | `api/import/:entity` | — | — | unknown | `import__entity.ts` |
| GET | `api/in-house` | — | — | unknown | `in-house.ts` |
| POST | `api/integration/settlement-confirmed` | — | zod body | unknown | `integration_settlement-confirmed.ts` |
| POST | `api/integration/staff-provision` | — | — | unknown | `integration_staff-provision.ts` |
| POST | `api/internal/v1/kafe/bootstrap-owner` | — | — | unknown | `internal_v1_kafe_bootstrap-owner.ts` |
| GET | `api/internal/v1/shifts/open` | — | — | unknown | `internal_v1_shifts_open.ts` |
| GET | `api/internal/v1/workforce/roles` | — | — | unknown | `internal_v1_workforce_roles.ts` |
| GET | `api/kds/lines` | KDS_BUMP | — | unknown | `kds_lines.ts` |
| PATCH | `api/kds/lines/:lineId` | KDS_BUMP | zod body | unknown | `kds_lines__lineId.ts` |
| POST | `api/labor/clock` | — | zod body | unknown | `labor_clock.ts` |
| GET | `api/labor/roster` | — | zod body | unknown | `labor_roster.ts` |
| POST | `api/labor/roster` | — | zod body | unknown | `labor_roster.ts` |
| POST | `api/locale` | — | zod body | unknown | `locale.ts` |
| GET | `api/menu` | MENU_MANAGE | zod body | unknown | `menu.ts` |
| POST | `api/menu` | MENU_MANAGE | zod body | unknown | `menu.ts` |
| PATCH | `api/menu/:id` | MENU_MANAGE | zod body | unknown | `menu__id.ts` |
| DELETE | `api/menu/:id` | MENU_MANAGE | zod body | unknown | `menu__id.ts` |
| GET | `api/menu/:id/prices` | MENU_MANAGE | — | unknown | `menu__id_prices.ts` |
| GET | `api/menu/categories` | MENU_MANAGE | zod body | unknown | `menu_categories.ts` |
| POST | `api/menu/categories` | MENU_MANAGE | zod body | unknown | `menu_categories.ts` |
| PATCH | `api/menu/categories/:id` | MENU_MANAGE | zod body | unknown | `menu_categories__id.ts` |
| DELETE | `api/menu/categories/:id` | MENU_MANAGE | zod body | unknown | `menu_categories__id.ts` |
| GET | `api/menu/export` | MENU_MANAGE | — | unknown | `menu_export.ts` |
| GET | `api/menu/sold-out` | MENU_SOLD_OUT | zod body | unknown | `menu_sold-out.ts` |
| PUT | `api/menu/sold-out` | MENU_SOLD_OUT | zod body | unknown | `menu_sold-out.ts` |
| GET | `api/menu/suggest` | MENU_MANAGE | zod body | unknown | `menu_suggest.ts` |
| POST | `api/offline/replay` | TICKETS_OFFLINE_REPLAY | zod body | unknown | `offline_replay.ts` |
| GET | `api/outlets` | OUTLETS_MANAGE | zod body | unknown | `outlets.ts` |
| POST | `api/outlets` | OUTLETS_MANAGE | zod body | unknown | `outlets.ts` |
| PATCH | `api/outlets/:id` | — | zod body | unknown | `outlets__id.ts` |
| DELETE | `api/outlets/:id` | — | zod body | unknown | `outlets__id.ts` |
| POST | `api/outlets/select` | OUTLET_BIND | zod body | unknown | `outlets_select.ts` |
| GET | `api/payment-methods` | — | — | unknown | `payment-methods.ts` |
| GET | `api/platform/billing-snapshot` | — | — | unknown | `platform_billing-snapshot.ts` |
| GET | `api/pms/guest-entitlements` | PMS_ENTITLEMENTS | — | unknown | `pms_guest-entitlements.ts` |
| GET | `api/public/menu/:slug` | — | — | unknown | `public_menu__slug.ts` |
| POST | `api/public/menu/:slug` | — | — | unknown | `public_menu__slug.ts` |
| GET | `api/reports/handover` | SCREEN_SALES | zod body | unknown | `reports_handover.ts` |
| GET | `api/reports/journal` | SCREEN_SALES | zod body | unknown | `reports_journal.ts` |
| GET | `api/reports/x` | SCREEN_SALES | zod body | unknown | `reports_x.ts` |
| GET | `api/reservations` | RESERVATIONS_OPEN_TICKET | zod body | unknown | `reservations.ts` |
| POST | `api/reservations` | RESERVATIONS_OPEN_TICKET | zod body | unknown | `reservations.ts` |
| POST | `api/reservations/:id/open-ticket` | RESERVATIONS_OPEN_TICKET | — | unknown | `reservations__id_open-ticket.ts` |
| GET | `api/sales` | SCREEN_SALES | — | unknown | `sales.ts` |
| GET | `api/settings/buffet-cost` | ADMIN_BUFFET | zod body | unknown | `settings_buffet-cost.ts` |
| PATCH | `api/settings/buffet-cost` | ADMIN_BUFFET | zod body | unknown | `settings_buffet-cost.ts` |
| GET | `api/settings/business-day` | SCREEN_ADMIN_SETTINGS | zod body | unknown | `settings_business-day.ts` |
| PATCH | `api/settings/business-day` | SCREEN_ADMIN_SETTINGS | zod body | unknown | `settings_business-day.ts` |
| GET | `api/settings/integrations` | ADMIN_INTEGRATION | zod body | unknown | `settings_integrations.ts` |
| PATCH | `api/settings/integrations` | ADMIN_INTEGRATION | zod body | unknown | `settings_integrations.ts` |
| GET | `api/settings/presets` | SCREEN_ADMIN_SETTINGS | zod body | unknown | `settings_presets.ts` |
| PATCH | `api/settings/presets` | SCREEN_ADMIN_SETTINGS | zod body | unknown | `settings_presets.ts` |
| POST | `api/shifts/close` | SHIFTS_CLOSE | zod body | unknown | `shifts_close.ts` |
| POST | `api/shifts/drop` | SHIFTS_CLOSE | zod body | unknown | `shifts_drop.ts` |
| GET | `api/shifts/open` | SHIFTS_OPEN | zod body | unknown | `shifts_open.ts` |
| POST | `api/shifts/open` | SHIFTS_OPEN | zod body | unknown | `shifts_open.ts` |
| GET | `api/tables` | TABLES_MANAGE | zod body | unknown | `tables.ts` |
| POST | `api/tables` | TABLES_MANAGE | zod body | unknown | `tables.ts` |
| PATCH | `api/tables/:id` | TABLES_MANAGE | zod body | unknown | `tables__id.ts` |
| DELETE | `api/tables/:id` | TABLES_MANAGE | zod body | unknown | `tables__id.ts` |
| GET | `api/tickets` | TICKETS_OPEN | zod body | unknown | `tickets.ts` |
| POST | `api/tickets` | TICKETS_OPEN | zod body | unknown | `tickets.ts` |
| GET | `api/tickets/:id` | — | zod body | unknown | `tickets__id.ts` |
| PATCH | `api/tickets/:id` | — | zod body | unknown | `tickets__id.ts` |
| POST | `api/tickets/:id/defer-to-hub` | DEFER_HUB | — | unknown | `tickets__id_defer-to-hub.ts` |
| POST | `api/tickets/:id/discount` | TICKETS_DISCOUNT | zod body | unknown | `tickets__id_discount.ts` |
| POST | `api/tickets/:id/fire-course` | TICKETS_FIRE | zod body | unknown | `tickets__id_fire-course.ts` |
| POST | `api/tickets/:id/fire` | TICKETS_FIRE | — | unknown | `tickets__id_fire.ts` |
| POST | `api/tickets/:id/lines` | TICKETS_LINES | zod body | unknown | `tickets__id_lines.ts` |
| PATCH | `api/tickets/:id/lines/:lineId` | TICKETS_LINES | zod body | unknown | `tickets__id_lines__lineId.ts` |
| POST | `api/tickets/:id/lines/:lineId/void` | TICKETS_VOID | zod body | unknown | `tickets__id_lines__lineId_void.ts` |
| POST | `api/tickets/:id/move` | TICKETS_MOVE | zod body | unknown | `tickets__id_move.ts` |
| POST | `api/tickets/:id/pay` | TICKETS_PAY | zod body | unknown | `tickets__id_pay.ts` |
| POST | `api/tickets/:id/room-charge` | ROOM_CHARGE | — | unknown | `tickets__id_room-charge.ts` |
| POST | `api/tickets/:id/split` | TICKETS_SPLIT | zod body | unknown | `tickets__id_split.ts` |
| POST | `api/tickets/:id/void` | — | — | unknown | `tickets__id_void.ts` |
| POST | `api/tickets/room-service` | ROOM_SERVICE | zod body | unknown | `tickets_room-service.ts` |
| POST | `api/tickets/void-empty` | TICKETS_OPEN | — | unknown | `tickets_void-empty.ts` |
| POST | `api/webhooks/pms/reservation-lifecycle` | — | zod body | unknown | `webhooks_pms_reservation-lifecycle.ts` |

**Total routes:** 171
