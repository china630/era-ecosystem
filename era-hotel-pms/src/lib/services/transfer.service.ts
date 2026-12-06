import type { Prisma, TransferDirection, TransferVehicleType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { decimalToNumber } from '@/lib/decimal';
import { findRevenueCodeByRole, requireRevenueCodeByRole } from '@/lib/revenue-code-token';
import { postCharge } from '@/lib/services/folio.service';
import { assertVehicleSlotFree, TRANSFER_OCCUPANCY_MS } from '@/lib/services/tour.service';

const OPEN_TRANSFER = new Set(['BOOKED', 'CONFIRMED']);

function transferOccupancyWindow(pickupAt: Date) {
  return {
    from: pickupAt,
    to: new Date(pickupAt.getTime() + TRANSFER_OCCUPANCY_MS),
  };
}

const transferOrderInclude = {
  vehicle: true,
  reservation: { include: { guest: true, room: true } },
  payerReservation: { include: { guest: true, room: true } },
  passengers: {
    where: { cancelledAt: null },
    include: {
      reservation: { include: { guest: true, room: true } },
      reservationGuest: {
        include: { guest: { select: { id: true, fullName: true } } },
      },
    },
    orderBy: [{ reservationId: 'asc' as const }, { createdAt: 'asc' as const }],
  },
} satisfies Prisma.TransferOrderInclude;

type TransferPassengerInput = {
  reservationId: string;
  reservationGuestId?: string;
  guestId?: string;
  guestName?: string;
};

function trimOrNull(value: string | null | undefined): string | null {
  const next = value?.trim() ?? '';
  return next ? next : null;
}

function passengerName(row: {
  guestName?: string | null;
  reservationGuest?: {
    firstName?: string | null;
    lastName?: string | null;
    guest?: { fullName?: string | null } | null;
  } | null;
  reservation?: { guest?: { fullName?: string | null } | null } | null;
}): string {
  const fromReservationGuest = [
    row.reservationGuest?.firstName,
    row.reservationGuest?.lastName,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
  return (
    fromReservationGuest ||
    row.reservationGuest?.guest?.fullName?.trim() ||
    row.guestName?.trim() ||
    row.reservation?.guest?.fullName?.trim() ||
    'Guest'
  );
}

async function loadReservationPartyForTransfer(reservationId: string) {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      guest: { select: { id: true, fullName: true } },
      room: { select: { roomNumber: true } },
      paxGuests: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          guestId: true,
          firstName: true,
          lastName: true,
          departedAt: true,
          guestState: true,
          isPrimary: true,
          guest: { select: { id: true, fullName: true } },
        },
      },
    },
  });
  if (!reservation || !['OPTION', 'CONFIRMED', 'IN_HOUSE'].includes(reservation.status)) {
    throw new Error('Reservation must be OPTION, CONFIRMED or IN_HOUSE');
  }
  return reservation;
}

async function resolvePassengerManifest(
  rootReservationId: string,
  passengers?: TransferPassengerInput[],
) {
  if (!passengers?.length) {
    const reservation = await loadReservationPartyForTransfer(rootReservationId);
    const named = (reservation.paxGuests ?? [])
      .filter((row) => !row.departedAt)
      .map((row) => ({
        reservationId: reservation.id,
        reservationGuestId: row.id,
        guestId: row.guestId ?? row.guest?.id ?? undefined,
        guestName: passengerName({ reservationGuest: row }),
      }))
      .filter((row) => Boolean(row.guestName));
    if (named.length > 0) return named;
    return [
      {
        reservationId: reservation.id,
        guestId: reservation.guestId ?? undefined,
        guestName: reservation.guest?.fullName ?? 'Guest',
      },
    ];
  }

  const deduped = new Map<string, TransferPassengerInput>();
  const reservations = new Map<string, Awaited<ReturnType<typeof loadReservationPartyForTransfer>>>();
  for (const raw of passengers) {
    const reservationId = raw.reservationId?.trim();
    if (!reservationId) throw new Error('Transfer passenger reservationId required');
    const reservation =
      reservations.get(reservationId) ?? (await loadReservationPartyForTransfer(reservationId));
    reservations.set(reservationId, reservation);
    const reservationGuestId = raw.reservationGuestId?.trim() || undefined;
    const guestId = raw.guestId?.trim() || undefined;
    const guest =
      reservationGuestId
        ? reservation.paxGuests.find((row) => row.id === reservationGuestId)
        : guestId
          ? reservation.paxGuests.find((row) => row.guestId === guestId || row.guest?.id === guestId)
          : null;
    const resolvedGuestId = guest?.guestId ?? guest?.guest?.id ?? guestId;
    const resolvedName =
      passengerName({
        reservationGuest: guest
          ? {
              firstName: guest.firstName,
              lastName: guest.lastName,
              guest: guest.guest,
            }
          : null,
        guestName: raw.guestName,
        reservation,
      }) || reservation.guest?.fullName || 'Guest';
    const key = `${reservationId}:${reservationGuestId ?? ''}:${resolvedGuestId ?? ''}:${resolvedName}`;
    if (!deduped.has(key)) {
      deduped.set(key, {
        reservationId,
        reservationGuestId,
        guestId: resolvedGuestId,
        guestName: resolvedName,
      });
    }
  }
  const list = [...deduped.values()];
  if (list.length === 0) throw new Error('Transfer must include at least one passenger');
  return list;
}

export async function listTransferOrders(filters?: {
  from?: Date;
  to?: Date;
  reservationId?: string;
  guestId?: string;
  status?: string;
  direction?: string;
  /** When true, only rows with a non-empty flight number (airport board). */
  hasFlight?: boolean;
}) {
  const where: Record<string, unknown> = {};
  if (filters?.reservationId) {
    where.passengers = { some: { reservationId: filters.reservationId, cancelledAt: null } };
  }
  if (filters?.guestId) {
    where.passengers = {
      some: {
        cancelledAt: null,
        OR: [{ guestId: filters.guestId }, { reservation: { guestId: filters.guestId } }],
      },
    };
  }
  if (filters?.status) where.status = filters.status;
  if (filters?.direction) where.direction = filters.direction;
  if (filters?.hasFlight) {
    where.AND = [
      { flightNo: { not: null } },
      { flightNo: { not: '' } },
    ];
  }
  if (filters?.from || filters?.to) {
    where.pickupAt = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lte: filters.to } : {}),
    };
  }

  return prisma.transferOrder.findMany({
    where,
    include: transferOrderInclude,
    orderBy: { pickupAt: 'asc' },
  });
}

export async function listVehicles(activeOnly = true) {
  return prisma.transferVehicle.findMany({
    where: activeOnly ? { active: true } : undefined,
    orderBy: { code: 'asc' },
  });
}

export async function createTransferOrder(input: {
  reservationId: string;
  direction: TransferDirection;
  flightNo?: string;
  pickupAt: Date;
  vehicleId?: string;
  vehicleType?: TransferVehicleType;
  payerReservationId?: string;
  passengers?: TransferPassengerInput[];
  price: number;
  notes?: string;
}) {
  const manifest = await resolvePassengerManifest(input.reservationId, input.passengers);
  const payerReservationId = input.payerReservationId?.trim() || manifest[0]?.reservationId || input.reservationId;
  await loadReservationPartyForTransfer(payerReservationId);

  if (input.vehicleId) {
    const vehicle = await prisma.transferVehicle.findUnique({ where: { id: input.vehicleId } });
    if (!vehicle || !vehicle.active) throw new Error('Vehicle not found or inactive');
    const slot = transferOccupancyWindow(input.pickupAt);
    await assertVehicleSlotFree({ vehicleId: input.vehicleId, ...slot });
  }

  return prisma.transferOrder.create({
    data: {
      reservationId: payerReservationId,
      payerReservationId,
      direction: input.direction,
      flightNo: input.flightNo,
      pickupAt: input.pickupAt,
      vehicleId: input.vehicleId,
      vehicleType: input.vehicleType,
      price: input.price,
      notes: input.notes,
      status: input.vehicleId ? 'CONFIRMED' : 'BOOKED',
      passengers: {
        create: manifest.map((row) => ({
          reservationId: row.reservationId,
          reservationGuestId: row.reservationGuestId,
          guestId: row.guestId,
          guestName: row.guestName?.trim() || 'Guest',
        })),
      },
    },
    include: transferOrderInclude,
  });
}

export async function updateTransferOrder(
  id: string,
  input: {
    reservationId: string;
    payerReservationId?: string;
    direction: TransferDirection;
    flightNo?: string;
    pickupAt: Date;
    vehicleType?: TransferVehicleType;
    passengers?: TransferPassengerInput[];
    price: number;
    notes?: string;
  },
) {
  const order = await prisma.transferOrder.findUnique({ where: { id } });
  if (!order) throw new Error('Transfer order not found');
  if (['DONE', 'CANCELLED'].includes(order.status)) {
    throw new Error('Cannot edit a completed or cancelled transfer');
  }

  const manifest = await resolvePassengerManifest(input.reservationId, input.passengers);
  const payerReservationId = input.payerReservationId?.trim() || manifest[0]?.reservationId || input.reservationId;
  await loadReservationPartyForTransfer(payerReservationId);

  let vehicleId = order.vehicleId;
  let status = order.status;
  if (vehicleId && order.pickupAt.getTime() !== input.pickupAt.getTime()) {
    try {
      const slot = transferOccupancyWindow(input.pickupAt);
      await assertVehicleSlotFree({ vehicleId, ...slot, exceptTransferId: id });
    } catch {
      vehicleId = null;
      status = 'BOOKED';
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.transferOrderPassenger.updateMany({
      where: { transferOrderId: id, cancelledAt: null },
      data: {
        cancelledAt: new Date(),
        cancelReason: 'Manifest replaced',
      },
    });
    await tx.transferOrder.update({
      where: { id },
      data: {
        reservationId: payerReservationId,
        payerReservationId,
        direction: input.direction,
        flightNo: trimOrNull(input.flightNo),
        pickupAt: input.pickupAt,
        vehicleType: input.vehicleType,
        vehicleId,
        status,
        price: input.price,
        notes: trimOrNull(input.notes),
      },
    });
    await tx.transferOrderPassenger.createMany({
      data: manifest.map((row) => ({
        organizationId: order.organizationId,
        transferOrderId: id,
        reservationId: row.reservationId,
        reservationGuestId: row.reservationGuestId,
        guestId: row.guestId,
        guestName: row.guestName?.trim() || 'Guest',
      })),
    });
  });

  return prisma.transferOrder.findUniqueOrThrow({
    where: { id },
    include: transferOrderInclude,
  });
}

export async function assignVehicle(id: string, vehicleId: string) {
  const order = await prisma.transferOrder.findUnique({ where: { id } });
  if (!order) throw new Error('Transfer order not found');
  if (['DONE', 'CANCELLED'].includes(order.status)) {
    throw new Error('Cannot assign vehicle to a completed or cancelled transfer');
  }

  const vehicle = await prisma.transferVehicle.findUnique({ where: { id: vehicleId } });
  if (!vehicle || !vehicle.active) throw new Error('Vehicle not found or inactive');
  const slot = transferOccupancyWindow(order.pickupAt);
  await assertVehicleSlotFree({ vehicleId, ...slot, exceptTransferId: id });

  return prisma.transferOrder.update({
    where: { id },
    data: { vehicleId, status: 'CONFIRMED' },
    include: transferOrderInclude,
  });
}

export async function completeTransfer(id: string) {
  const order = await prisma.transferOrder.findUnique({
    where: { id },
    include: {
      reservation: true,
      payerReservation: true,
      passengers: { where: { cancelledAt: null }, select: { id: true } },
    },
  });
  if (!order) throw new Error('Transfer order not found');
  if (order.status === 'DONE') throw new Error('Transfer already completed');
  if (order.status === 'CANCELLED') throw new Error('Cannot complete a cancelled transfer');
  if (order.passengers.length === 0) throw new Error('Transfer has no active passengers');

  const payerReservationId = order.payerReservationId ?? order.reservationId;

  let folioCharged = order.folioCharged;
  if (!folioCharged) {
    const transferCode = await requireRevenueCodeByRole('TRANSFER');
    const directionLabel = order.direction === 'IN' ? 'Airport pickup' : 'Airport drop-off';
    // postCharge resolves stay override → property FolioRoutingRule → default
    await postCharge({
      reservationId: payerReservationId,
      revenueCodeId: transferCode.id,
      amount: decimalToNumber(order.price),
      description: `${directionLabel}${order.flightNo ? ` (${order.flightNo})` : ''}`,
      businessDate: new Date(),
    });
    folioCharged = true;
  }

  return prisma.transferOrder.update({
    where: { id },
    data: { status: 'DONE', folioCharged },
    include: transferOrderInclude,
  });
}

/** Cancel before complete. If already charged, voids the matching TRANSFER charge when possible. */
export async function cancelTransfer(id: string, reason?: string) {
  const order = await prisma.transferOrder.findUnique({ where: { id } });
  if (!order) throw new Error('Transfer order not found');
  if (order.status === 'CANCELLED') return order;
  if (order.status === 'DONE' && order.folioCharged) {
    const transferCode = await findRevenueCodeByRole('TRANSFER');
    if (transferCode) {
      const charge = await prisma.folioCharge.findFirst({
        where: {
          revenueCodeId: transferCode.id,
          folio: { reservationId: order.payerReservationId ?? order.reservationId },
          description: { contains: order.flightNo ?? (order.direction === 'IN' ? 'pickup' : 'drop-off') },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (charge) {
        const { voidCharge } = await import('@/lib/services/folio.service');
        await voidCharge(charge.id, reason?.trim() || 'Transfer cancelled');
      }
    }
  }

  return prisma.transferOrder.update({
    where: { id },
    data: {
      status: 'CANCELLED',
      notes: reason
        ? `${order.notes ? `${order.notes} | ` : ''}CANCEL: ${reason}`
        : order.notes,
    },
    include: transferOrderInclude,
  });
}

export async function listActiveTransferOrdersForStay(reservationId: string) {
  return prisma.transferOrder.findMany({
    where: {
      status: { in: ['BOOKED', 'CONFIRMED'] },
      passengers: { some: { reservationId, cancelledAt: null } },
    },
    include: transferOrderInclude,
    orderBy: { pickupAt: 'asc' },
  });
}

export async function listActiveTransferPassengersForStays(reservationIds: string[]) {
  if (reservationIds.length === 0) return [];
  return prisma.transferOrderPassenger.findMany({
    where: {
      reservationId: { in: reservationIds },
      cancelledAt: null,
      transferOrder: { status: { in: ['BOOKED', 'CONFIRMED'] } },
    },
    include: {
      transferOrder: {
        include: { vehicle: true },
      },
      reservationGuest: {
        select: {
          id: true,
          guestId: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
}

async function reassignTransferPayerIfNeeded(orderId: string) {
  const order = await prisma.transferOrder.findUnique({
    where: { id: orderId },
    include: {
      passengers: {
        where: { cancelledAt: null },
        select: { reservationId: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!order || order.passengers.length === 0) return false;
  const activeReservationIds = [...new Set(order.passengers.map((row) => row.reservationId))];
  if (order.payerReservationId && activeReservationIds.includes(order.payerReservationId)) return true;
  const nextPayerReservationId = activeReservationIds[0] ?? null;
  await prisma.transferOrder.update({
    where: { id: orderId },
    data: {
      reservationId: nextPayerReservationId ?? order.reservationId,
      payerReservationId: nextPayerReservationId,
    },
  });
  return true;
}

export async function detachStayFromTransfer(orderId: string, reservationId: string, reason: string) {
  const removed = await prisma.transferOrderPassenger.updateMany({
    where: {
      transferOrderId: orderId,
      reservationId,
      cancelledAt: null,
    },
    data: {
      cancelledAt: new Date(),
      cancelReason: reason,
    },
  });
  if (removed.count === 0) return { orderId, removedCount: 0, cancelledOrder: false };
  const active = await prisma.transferOrderPassenger.count({
    where: { transferOrderId: orderId, cancelledAt: null },
  });
  if (active === 0) {
    await cancelTransfer(orderId, reason);
    return { orderId, removedCount: removed.count, cancelledOrder: true };
  }
  await reassignTransferPayerIfNeeded(orderId);
  return { orderId, removedCount: removed.count, cancelledOrder: false };
}
