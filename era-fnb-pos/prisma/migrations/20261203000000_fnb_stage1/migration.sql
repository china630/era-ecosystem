-- F&B Stage 1 data model (create-only). Do not drop legacy columns.

-- Enums
CREATE TYPE "TicketLineOp" AS ENUM ('NONE', 'VOID', 'IKRAM', 'ZAY');
CREATE TYPE "TicketPaymentMethod" AS ENUM ('CASH', 'CARD', 'TRANSFER', 'ROOM', 'LIMIT', 'IKRAM', 'CARI');
CREATE TYPE "TicketPaymentStatus" AS ENUM ('APPROVED', 'CANCELLED', 'REVERSED', 'REFUNDED');
CREATE TYPE "TicketPaymentEntryMode" AS ENUM ('NONE', 'EXTERNAL', 'INTEGRATED');
CREATE TYPE "TicketFiscalStatus" AS ENUM ('NONE', 'PENDING', 'DONE', 'FAILED', 'NOT_REQUIRED', 'NOT_CONFIGURED', 'SKIPPED_PARENT', 'DELEGATED_HOTEL');
CREATE TYPE "TicketCheckType" AS ENUM ('SOLD', 'GIFT', 'UNPAID');
CREATE TYPE "PosTableShape" AS ENUM ('RECT', 'ROUND');
CREATE TYPE "PrinterKind" AS ENUM ('BROWSER', 'AGENT');
CREATE TYPE "PrintJobStatus" AS ENUM ('QUEUED', 'PRINTED', 'FAILED');
CREATE TYPE "ShiftDayCloseStatus" AS ENUM ('DRAFT', 'SIGNED');

-- Outlet
ALTER TABLE "outlets" ADD COLUMN IF NOT EXISTS "service_charge_pct" DECIMAL(5,2) NOT NULL DEFAULT 0;
ALTER TABLE "outlets" ADD COLUMN IF NOT EXISTS "require_covers" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "outlets" ADD COLUMN IF NOT EXISTS "after_fire_go_to" TEXT NOT NULL DEFAULT 'floor';
ALTER TABLE "outlets" ADD COLUMN IF NOT EXISTS "show_dish_photos" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "outlets" ADD COLUMN IF NOT EXISTS "auto_lock_sec" INTEGER NOT NULL DEFAULT 0;

-- Floor plan geometry
ALTER TABLE "pos_tables" ADD COLUMN IF NOT EXISTS "pos_x" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "pos_tables" ADD COLUMN IF NOT EXISTS "pos_y" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "pos_tables" ADD COLUMN IF NOT EXISTS "width" INTEGER NOT NULL DEFAULT 96;
ALTER TABLE "pos_tables" ADD COLUMN IF NOT EXISTS "height" INTEGER NOT NULL DEFAULT 96;
ALTER TABLE "pos_tables" ADD COLUMN IF NOT EXISTS "shape" "PosTableShape" NOT NULL DEFAULT 'RECT';
ALTER TABLE "pos_tables" ADD COLUMN IF NOT EXISTS "rotation" INTEGER NOT NULL DEFAULT 0;

-- Menu item POS fields
ALTER TABLE "menu_items" ADD COLUMN IF NOT EXISTS "station" TEXT NOT NULL DEFAULT 'MAIN';
ALTER TABLE "menu_items" ADD COLUMN IF NOT EXISTS "is_favorite" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "menu_items" ADD COLUMN IF NOT EXISTS "favorite_rank" INTEGER;

-- Ticket totals, fiscal snapshot, merge, offline
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "service_azn" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "service_pct" DECIMAL(5,2) NOT NULL DEFAULT 0;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "tip_azn" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "discount_azn" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "discount_reason_id" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "crm_customer_id" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "offline_no" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "device_id" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "merged_into_ticket_id" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "fiscal_route" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "fiscal_status" "TicketFiscalStatus" NOT NULL DEFAULT 'NONE';
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "fiscal_receipt_id" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "fiscal_receipt_no" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "fiscal_qr" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "fiscal_error" TEXT;
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "check_type" "TicketCheckType" NOT NULL DEFAULT 'SOLD';
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "fiscal_receipt_scan_url" TEXT;

CREATE INDEX IF NOT EXISTS "tickets_fiscal_status_idx" ON "tickets"("fiscal_status");
CREATE INDEX IF NOT EXISTS "tickets_merged_into_ticket_id_idx" ON "tickets"("merged_into_ticket_id");

ALTER TABLE "tickets" ADD CONSTRAINT "tickets_merged_into_ticket_id_fkey"
  FOREIGN KEY ("merged_into_ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Ticket line ops and guest seat
ALTER TABLE "ticket_lines" ADD COLUMN IF NOT EXISTS "seat_no" INTEGER;
ALTER TABLE "ticket_lines" ADD COLUMN IF NOT EXISTS "line_op" "TicketLineOp" NOT NULL DEFAULT 'NONE';
ALTER TABLE "ticket_lines" ADD COLUMN IF NOT EXISTS "line_op_reason_id" TEXT;
ALTER TABLE "ticket_lines" ADD COLUMN IF NOT EXISTS "line_op_by" TEXT;
ALTER TABLE "ticket_lines" ADD COLUMN IF NOT EXISTS "line_op_at" TIMESTAMP(3);
ALTER TABLE "ticket_lines" ADD COLUMN IF NOT EXISTS "price_override_by" TEXT;
ALTER TABLE "ticket_lines" ADD COLUMN IF NOT EXISTS "moved_from_ticket_id" TEXT;
ALTER TABLE "ticket_lines" ADD COLUMN IF NOT EXISTS "client_op_id" TEXT;

CREATE INDEX IF NOT EXISTS "ticket_lines_line_op_reason_id_idx" ON "ticket_lines"("line_op_reason_id");
CREATE INDEX IF NOT EXISTS "ticket_lines_moved_from_ticket_id_idx" ON "ticket_lines"("moved_from_ticket_id");

-- Modifier catalog
CREATE TABLE IF NOT EXISTS "modifier_groups" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "outlet_id" TEXT,
    "name" TEXT NOT NULL,
    "min_select" INTEGER NOT NULL DEFAULT 0,
    "max_select" INTEGER NOT NULL DEFAULT 1,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "modifier_groups_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "modifiers" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price_delta_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "modifiers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "menu_item_modifier_groups" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "menu_item_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "menu_item_modifier_groups_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "menu_item_portions" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "menu_item_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price_azn" DECIMAL(12,2) NOT NULL,
    "recipe_factor" DECIMAL(8,4) NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "menu_item_portions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ticket_line_modifiers" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "line_id" TEXT NOT NULL,
    "modifier_id" TEXT,
    "name" TEXT NOT NULL,
    "price_delta_azn" DECIMAL(12,2) NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "ticket_line_modifiers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "line_op_reasons" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "outlet_id" TEXT,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "label_az" TEXT NOT NULL,
    "label_ru" TEXT NOT NULL,
    "label_en" TEXT NOT NULL,
    "requires_manager" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "line_op_reasons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "menu_item_modifier_groups_menu_item_id_group_id_key" ON "menu_item_modifier_groups"("menu_item_id", "group_id");

CREATE INDEX IF NOT EXISTS "modifier_groups_organization_id_idx" ON "modifier_groups"("organization_id");
CREATE INDEX IF NOT EXISTS "modifier_groups_outlet_id_idx" ON "modifier_groups"("outlet_id");
CREATE INDEX IF NOT EXISTS "modifiers_group_id_sort_order_idx" ON "modifiers"("group_id", "sort_order");
CREATE INDEX IF NOT EXISTS "modifiers_organization_id_idx" ON "modifiers"("organization_id");
CREATE INDEX IF NOT EXISTS "menu_item_modifier_groups_organization_id_idx" ON "menu_item_modifier_groups"("organization_id");
CREATE INDEX IF NOT EXISTS "menu_item_portions_menu_item_id_sort_order_idx" ON "menu_item_portions"("menu_item_id", "sort_order");
CREATE INDEX IF NOT EXISTS "menu_item_portions_organization_id_idx" ON "menu_item_portions"("organization_id");
CREATE INDEX IF NOT EXISTS "ticket_line_modifiers_line_id_idx" ON "ticket_line_modifiers"("line_id");
CREATE INDEX IF NOT EXISTS "ticket_line_modifiers_organization_id_idx" ON "ticket_line_modifiers"("organization_id");
CREATE INDEX IF NOT EXISTS "line_op_reasons_organization_id_code_idx" ON "line_op_reasons"("organization_id", "code");
CREATE INDEX IF NOT EXISTS "line_op_reasons_organization_id_outlet_id_idx" ON "line_op_reasons"("organization_id", "outlet_id");

CREATE UNIQUE INDEX IF NOT EXISTS "line_op_reasons_org_outlet_code_uidx"
  ON "line_op_reasons" ("organization_id", "outlet_id", "code")
  WHERE "outlet_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "line_op_reasons_org_code_uidx"
  ON "line_op_reasons" ("organization_id", "code")
  WHERE "outlet_id" IS NULL;

ALTER TABLE "modifier_groups" ADD CONSTRAINT "modifier_groups_outlet_id_fkey"
  FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "modifiers" ADD CONSTRAINT "modifiers_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "modifier_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_item_modifier_groups" ADD CONSTRAINT "menu_item_modifier_groups_menu_item_id_fkey"
  FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_item_modifier_groups" ADD CONSTRAINT "menu_item_modifier_groups_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "modifier_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_item_portions" ADD CONSTRAINT "menu_item_portions_menu_item_id_fkey"
  FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_line_modifiers" ADD CONSTRAINT "ticket_line_modifiers_line_id_fkey"
  FOREIGN KEY ("line_id") REFERENCES "ticket_lines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_line_modifiers" ADD CONSTRAINT "ticket_line_modifiers_modifier_id_fkey"
  FOREIGN KEY ("modifier_id") REFERENCES "modifiers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ticket_lines" ADD CONSTRAINT "ticket_lines_line_op_reason_id_fkey"
  FOREIGN KEY ("line_op_reason_id") REFERENCES "line_op_reasons"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ticket_lines" ADD CONSTRAINT "ticket_lines_moved_from_ticket_id_fkey"
  FOREIGN KEY ("moved_from_ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "line_op_reasons" ADD CONSTRAINT "line_op_reasons_outlet_id_fkey"
  FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Payments (no card PAN / last4 fields)
CREATE TABLE IF NOT EXISTS "ticket_payments" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "method" "TicketPaymentMethod" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'AZN',
    "fx_rate" DECIMAL(12,6) NOT NULL DEFAULT 1,
    "amount_azn" DECIMAL(12,2) NOT NULL,
    "tip_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "TicketPaymentStatus" NOT NULL DEFAULT 'APPROVED',
    "entry_mode" "TicketPaymentEntryMode" NOT NULL DEFAULT 'NONE',
    "kit_bank_device_id" TEXT,
    "terminal_label" TEXT,
    "tid" TEXT,
    "mid" TEXT,
    "rrn" TEXT,
    "auth_code" TEXT,
    "room_reservation_id" TEXT,
    "limit_holder_id" TEXT,
    "signature_url" TEXT,
    "fiscal_receipt_id" TEXT,
    "linked_payment_id" TEXT,
    "receipt_scan_url" TEXT,
    "created_by" TEXT,
    "client_op_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ticket_payments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ticket_payments_ticket_id_idx" ON "ticket_payments"("ticket_id");
CREATE INDEX IF NOT EXISTS "ticket_payments_organization_id_created_at_idx" ON "ticket_payments"("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "ticket_payments_linked_payment_id_idx" ON "ticket_payments"("linked_payment_id");

ALTER TABLE "ticket_payments" ADD CONSTRAINT "ticket_payments_ticket_id_fkey"
  FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_payments" ADD CONSTRAINT "ticket_payments_linked_payment_id_fkey"
  FOREIGN KEY ("linked_payment_id") REFERENCES "ticket_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Print queue
CREATE TABLE IF NOT EXISTS "printers" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "outlet_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PrinterKind" NOT NULL DEFAULT 'BROWSER',
    "address" TEXT,
    "stations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "paper_width" INTEGER NOT NULL DEFAULT 80,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "printers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "print_jobs" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "ticket_id" TEXT,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "printer_id" TEXT,
    "status" "PrintJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "client_op_id" TEXT,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "print_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "printers_outlet_id_idx" ON "printers"("outlet_id");
CREATE INDEX IF NOT EXISTS "printers_organization_id_idx" ON "printers"("organization_id");
CREATE INDEX IF NOT EXISTS "print_jobs_printer_id_status_idx" ON "print_jobs"("printer_id", "status");
CREATE INDEX IF NOT EXISTS "print_jobs_organization_id_created_at_idx" ON "print_jobs"("organization_id", "created_at");

ALTER TABLE "printers" ADD CONSTRAINT "printers_outlet_id_fkey"
  FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "print_jobs" ADD CONSTRAINT "print_jobs_ticket_id_fkey"
  FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "print_jobs" ADD CONSTRAINT "print_jobs_printer_id_fkey"
  FOREIGN KEY ("printer_id") REFERENCES "printers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Shift gün sonu
CREATE TABLE IF NOT EXISTS "shift_card_settlements" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "shift_id" TEXT NOT NULL,
    "kit_bank_device_id" TEXT,
    "terminal_label" TEXT,
    "our_total_azn" DECIMAL(12,2) NOT NULL,
    "terminal_total_azn" DECIMAL(12,2) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "variance_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "slip_photo_url" TEXT,
    "entered_by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shift_card_settlements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "shift_day_closes" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "shift_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "cashier_name" TEXT NOT NULL,
    "cash_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "ikram_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cari_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "card_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "room_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "refund_azn" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "shift_open_witness" TEXT,
    "count_witness" TEXT,
    "chief_cashier_name" TEXT,
    "accountant_name" TEXT,
    "status" "ShiftDayCloseStatus" NOT NULL DEFAULT 'DRAFT',
    "signed_at" TIMESTAMP(3),
    "signed_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "shift_day_closes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "shift_card_settlements_shift_id_idx" ON "shift_card_settlements"("shift_id");
CREATE INDEX IF NOT EXISTS "shift_card_settlements_organization_id_idx" ON "shift_card_settlements"("organization_id");
CREATE UNIQUE INDEX IF NOT EXISTS "shift_day_closes_shift_id_business_date_key" ON "shift_day_closes"("shift_id", "business_date");
CREATE INDEX IF NOT EXISTS "shift_day_closes_organization_id_business_date_idx" ON "shift_day_closes"("organization_id", "business_date");

ALTER TABLE "shift_card_settlements" ADD CONSTRAINT "shift_card_settlements_shift_id_fkey"
  FOREIGN KEY ("shift_id") REFERENCES "pos_shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "shift_day_closes" ADD CONSTRAINT "shift_day_closes_shift_id_fkey"
  FOREIGN KEY ("shift_id") REFERENCES "pos_shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tenant settings and idempotent client ops
CREATE TABLE IF NOT EXISTS "fnb_settings" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "outlet_id" TEXT,
    "key" TEXT NOT NULL,
    "value_json" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" TEXT,
    CONSTRAINT "fnb_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "fnb_client_ops" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "client_op_id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "response_json" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fnb_client_ops_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "fnb_settings_organization_id_key_idx" ON "fnb_settings"("organization_id", "key");
CREATE INDEX IF NOT EXISTS "fnb_settings_organization_id_outlet_id_idx" ON "fnb_settings"("organization_id", "outlet_id");

CREATE UNIQUE INDEX IF NOT EXISTS "fnb_settings_org_outlet_key_uidx"
  ON "fnb_settings" ("organization_id", "outlet_id", "key")
  WHERE "outlet_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "fnb_settings_org_key_uidx"
  ON "fnb_settings" ("organization_id", "key")
  WHERE "outlet_id" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "fnb_client_ops_organization_id_client_op_id_key" ON "fnb_client_ops"("organization_id", "client_op_id");
CREATE INDEX IF NOT EXISTS "fnb_client_ops_organization_id_created_at_idx" ON "fnb_client_ops"("organization_id", "created_at");

ALTER TABLE "fnb_settings" ADD CONSTRAINT "fnb_settings_outlet_id_fkey"
  FOREIGN KEY ("outlet_id") REFERENCES "outlets"("id") ON DELETE CASCADE ON UPDATE CASCADE;