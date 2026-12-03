# F&B Stage1 v4 — open gaps (engineering)

## Done in this wave (API + ops UI)

- Product toggles → `FnbSetting` only (no product `.env`).
- Multi-tender `TicketPaymentsPanel` on Floor (DIRECT payments+close; VIA_HOTEL_HUB adisyon + Resepşnə).
- Split modes Tam / Bərabər N / Qonaq / Məhsul / Məbləğ + «Ödənişi saxla» / «Böl və ödə».
- Touch: buttons ≥56px, «Geri al» 5s, long-press line move (≥450ms).
- Closed-check actions on Sales journal modal (change tender / transfer / refund / print).
- Fiscal status Retry + Manual mark; header badge with pending counts.
- Modifier CRUD + CSV import + POS picker; MenuItemPortion admin + picker snapshot price.
- Day-close card settlement + room list; KDS timers; Garson board (`/garson` via PrintJob KITCHEN_READY); PrintJob list/retry API.
- Adisyon 80mm; offline queue + PWA Service Worker + IndexedDB catalog snapshot; outlet SSE on floor.
- CRM guest phone search shell (`/api/crm/guests` + TODO(verify) live CRM); delivery/takeaway pay hint on tender panel.
- Password login soft `CLOCK_IN` via `/api/labor/clock-session`; PIN path unchanged.
- X report print slices + e-Qaimə honesty stub; hotel pending PAID tab + closed-check UI shell.
- LineOpReason demo seed; recipe/revenue warn; SignaturePad.

## Still open (not SHOW — acceptance)

- UAT-FNB-STAGE1 unsigned — AC-FNB-STAGE1 stays 🟡 / SCREEN not SHOW.
- Create-only migrations may still be unapplied on some envs.
- Hotel paid-pending closed-actions: PIN+audit + tender label rewrite landed; full kit fiscal refund/sale chain still `todoVerify`.
- e-Qaimə / signed PDF live S2S — Stage2/Finance, not Stage1 claim.
- Live CRM guest link persistence when ERA_CRM_INTERNAL_URL is wired (`TODO(verify)`).
- Station ESC/POS / ECR / Wails agent — **Stage 2**.
