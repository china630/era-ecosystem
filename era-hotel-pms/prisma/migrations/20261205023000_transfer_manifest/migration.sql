-- Transfer manifest: trip header stays on TransferOrder; passengers become explicit rows.

CREATE TYPE "TransferVehicleType" AS ENUM ('SEDAN', 'SUV', 'MINIVAN', 'MINIBUS', 'BUS', 'OTHER');

ALTER TABLE "TransferOrder" ADD COLUMN "payerReservationId" TEXT;
ALTER TABLE "TransferOrder" ADD COLUMN "vehicleType" "TransferVehicleType";

UPDATE "TransferOrder"
SET "payerReservationId" = "reservationId"
WHERE "payerReservationId" IS NULL;

CREATE INDEX "TransferOrder_payerReservationId_idx" ON "TransferOrder"("payerReservationId");

ALTER TABLE "TransferOrder"
ADD CONSTRAINT "TransferOrder_payerReservationId_fkey"
FOREIGN KEY ("payerReservationId") REFERENCES "Reservation"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "TransferOrderPassenger" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "transferOrderId" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "reservationGuestId" TEXT,
    "guestId" TEXT,
    "guestName" TEXT NOT NULL,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TransferOrderPassenger_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TransferOrderPassenger_transferOrderId_idx" ON "TransferOrderPassenger"("transferOrderId");
CREATE INDEX "TransferOrderPassenger_reservationId_idx" ON "TransferOrderPassenger"("reservationId");
CREATE INDEX "TransferOrderPassenger_reservationGuestId_idx" ON "TransferOrderPassenger"("reservationGuestId");
CREATE INDEX "TransferOrderPassenger_guestId_idx" ON "TransferOrderPassenger"("guestId");
CREATE INDEX "TransferOrderPassenger_organizationId_idx" ON "TransferOrderPassenger"("organizationId");

ALTER TABLE "TransferOrderPassenger"
ADD CONSTRAINT "TransferOrderPassenger_transferOrderId_fkey"
FOREIGN KEY ("transferOrderId") REFERENCES "TransferOrder"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TransferOrderPassenger"
ADD CONSTRAINT "TransferOrderPassenger_reservationId_fkey"
FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TransferOrderPassenger"
ADD CONSTRAINT "TransferOrderPassenger_reservationGuestId_fkey"
FOREIGN KEY ("reservationGuestId") REFERENCES "ReservationGuest"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TransferOrderPassenger"
ADD CONSTRAINT "TransferOrderPassenger_guestId_fkey"
FOREIGN KEY ("guestId") REFERENCES "Guest"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "TransferOrderPassenger" (
    "id",
    "organizationId",
    "transferOrderId",
    "reservationId",
    "reservationGuestId",
    "guestId",
    "guestName",
    "createdAt",
    "updatedAt"
)
SELECT
    "TransferOrder"."id" || ':' || "ReservationGuest"."id",
    "TransferOrder"."organizationId",
    "TransferOrder"."id",
    "TransferOrder"."reservationId",
    "ReservationGuest"."id",
    "ReservationGuest"."guestId",
    TRIM(COALESCE("ReservationGuest"."firstName", '') || ' ' || COALESCE("ReservationGuest"."lastName", '')),
    CURRENT_TIMESTAMP,
    "TransferOrder"."updatedAt"
FROM "TransferOrder"
JOIN "ReservationGuest" ON "ReservationGuest"."reservationId" = "TransferOrder"."reservationId"
WHERE TRIM(COALESCE("ReservationGuest"."firstName", '') || ' ' || COALESCE("ReservationGuest"."lastName", '')) <> '';

INSERT INTO "TransferOrderPassenger" (
    "id",
    "organizationId",
    "transferOrderId",
    "reservationId",
    "reservationGuestId",
    "guestId",
    "guestName",
    "createdAt",
    "updatedAt"
)
SELECT
    "TransferOrder"."id" || ':primary',
    "TransferOrder"."organizationId",
    "TransferOrder"."id",
    "TransferOrder"."reservationId",
    NULL,
    "Reservation"."guestId",
    COALESCE("Guest"."fullName", 'Guest'),
    CURRENT_TIMESTAMP,
    "TransferOrder"."updatedAt"
FROM "TransferOrder"
JOIN "Reservation" ON "Reservation"."id" = "TransferOrder"."reservationId"
LEFT JOIN "Guest" ON "Guest"."id" = "Reservation"."guestId"
WHERE NOT EXISTS (
    SELECT 1
    FROM "TransferOrderPassenger"
    WHERE "TransferOrderPassenger"."transferOrderId" = "TransferOrder"."id"
);
