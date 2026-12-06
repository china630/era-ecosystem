import { prisma } from '@/lib/prisma';
import { decimalToNumber, toDecimal } from '@/lib/decimal';
import { todayBakuYmd } from '@era/satellite-kit/time';
import { doorClashWindow, hotelDateKey } from '@/lib/hotel-calendar';
import { countsFromPax } from '@/components/reservation-card/party-pax';
import { isDepartedPartyRow, partyDepartedAt, primaryIndexForParty } from '@/lib/party-departed-stamp';
import { partyGuestLabel, partyGuestSegments, paxHasRealName } from '@/lib/reservation-names';
import { RESERVATION_NOTE_TYPES } from '@/lib/reservation-note-types';
import { ensurePartyGuestFolios, reconcilePartyFolios } from '@/lib/services/booking-folio.service';
import { isReservationQueue, reservationQueueWhere } from '@/lib/reservation-queue';
import { getCurrentBusinessDate } from '@/lib/services/business-date.service';
import { STAY_NIGHT_ROLES } from '@/lib/revenue-code-match';
import { normalizeListPagination } from '@era/satellite-kit';
import type { PartyBillingMode, Prisma, ReservationStatus } from '@prisma/client';

const fullInclude = {
  room: { include: { roomType: true } },
  roomType: true,
  givenRoomType: true,
  guest: {
    include: {
      documents: {
        select: { docType: true, docNumber: true, isPrimary: true },
        orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
        take: 8,
      },
    },
  },
  attachments: { orderBy: { createdAt: 'desc' as const } },
  ratePlan: true,
  mealPlan: true,
  agency: true,
  company: true,
  source: true,
  group: true,
  paxGuests: {
    orderBy: { sortOrder: 'asc' as const },
    include: {
      guest: {
        select: {
          id: true,
          fullName: true,
          firstName: true,
          middleName: true,
          lastName: true,
          sex: true,
          nationality: true,
          birthDate: true,
          phone: true,
          documents: {
            select: {
              docType: true,
              docNumber: true,
              isPrimary: true,
            },
            orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
            take: 8,
          },
        },
      },
    },
  },
  notes: true,
  dailyRates: { orderBy: { stayDate: 'asc' as const } },
  staySlices: {
    orderBy: { fromDate: 'asc' as const },
    include: {
      roomType: { select: { code: true } },
      room: { select: { roomNumber: true } },
    },
  },
  tariffChanges: {
    orderBy: { effectiveAt: 'asc' as const },
  },
  roomChanges: {
    where: { status: { not: 'CANCELLED' } },
    orderBy: { effectiveAt: 'asc' as const },
    include: { fromRoom: true, toRoom: true },
  },
  folios: {
    include: {
      charges: { include: { revenueCode: true, paymentAllocations: true } },
      payments: { include: { revenueCode: true } },
    },
  },
  fiscalDocuments: true,
} satisfies Prisma.ReservationInclude;

export async function getReservationFull(id: string) {
  const statusRow = await prisma.reservation.findUnique({
    where: { id },
    select: { status: true },
  });
  if (!statusRow) throw new Error('Reservation not found');
  if (['OPTION', 'CONFIRMED', 'IN_HOUSE'].includes(statusRow.status)) {
    const { ensurePrimaryAndGuestFolios } = await import('@/lib/services/booking-folio.service');
    const { moveHeldDepositsOntoFolio } = await import('@/lib/services/folio-deposit.service');
    await ensurePrimaryAndGuestFolios(id);
    await moveHeldDepositsOntoFolio(id);
  }
  const reservation = await prisma.reservation.findUnique({
    where: { id },
    include: fullInclude,
  });
  if (!reservation) throw new Error('Reservation not found');

  const notesMap = Object.fromEntries(
    reservation.notes.map((n) => [n.noteType, n.text]),
  ) as Partial<Record<string, string>>;

  for (const nt of RESERVATION_NOTE_TYPES) {
    if (notesMap[nt] === undefined) notesMap[nt] = '';
  }

  let shareNeighbors: Array<{
    id: string;
    guestName: string;
    checkInDate: Date;
    checkOutDate: Date;
  }> = [];
  if (reservation.roomId && reservation.shareEligible) {
    const { listShareNeighborsOnDoor } = await import('@/lib/services/share-assignment.service');
    const neighbors = await listShareNeighborsOnDoor({
      roomId: reservation.roomId,
      checkIn: reservation.checkInDate,
      checkOut: reservation.checkOutDate,
      excludeReservationId: id,
    });
    shareNeighbors = neighbors.map((n) => ({
      id: n.id,
      guestName: n.guest.fullName,
      checkInDate: n.checkInDate,
      checkOutDate: n.checkOutDate,
    }));
  }

  const actorIds = [
    ...new Set(
      reservation.roomChanges
        .map((row) => row.createdByUserId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const actors =
    actorIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, fullName: true },
        })
      : [];
  const actorName = new Map(actors.map((user) => [user.id, user.fullName]));

  const result = {
    ...reservation,
    roomChanges: reservation.roomChanges.map((row) => ({
      ...row,
      createdByName: row.createdByUserId ? (actorName.get(row.createdByUserId) ?? null) : null,
    })),
    totalAmount: decimalToNumber(reservation.totalAmount),
    discountPercent: reservation.discountPercent
      ? decimalToNumber(reservation.discountPercent)
      : null,
    manualDailyRate: reservation.manualDailyRate
      ? decimalToNumber(reservation.manualDailyRate)
      : null,
    creditLimitAzn: reservation.creditLimitAzn
      ? decimalToNumber(reservation.creditLimitAzn)
      : null,
    isLocked: reservation.isLocked,
    dailyRates: reservation.dailyRates.map((d) => ({
      id: d.id,
      stayDate: d.stayDate,
      amount: decimalToNumber(d.amount),
      tariffAmount: d.tariffAmount != null ? decimalToNumber(d.tariffAmount) : null,
      currencyCode: d.currencyCode,
      fixPrice: d.fixPrice,
      discountPct: d.discountPct ? decimalToNumber(d.discountPct) : null,
      manualFlag: d.manualFlag,
    })),
    packageCompose: null as null | {
      total: number;
      lines: Array<{ role: string; code: string; amount: number; note: string }>;
    },
    attachments: reservation.attachments,
    notesMap,
    shareNeighbors,
    pricingBusinessDate: hotelDateKey(await getCurrentBusinessDate()),
  };

  try {
    const { usesMedicalPackageCompose } = await import(
      '@/lib/services/medical-package-resolve.service'
    );
    if (usesMedicalPackageCompose(reservation.ratePlan)) {
      const { previewComposedPackageSell } = await import(
        '@/lib/services/nafta-package-compose-apply.service'
      );
      result.packageCompose = await previewComposedPackageSell(reservation.id);
    } else {
      result.packageCompose = null;
    }
  } catch {
    result.packageCompose = null;
  }

  return result;
}

export async function patchReservationFull(
  id: string,
  input: {
    roomTypeId?: string;
    ratePlanId?: string;
    mealPlanId?: string | null;
    agencyId?: string | null;
    walkInProfileCode?: string | null;
    companyId?: string | null;
    salesContractId?: string | null;
    roomPayer?: 'GUEST' | 'AGENCY' | 'COMPANY';
    commissionBasis?: 'GROSS' | 'NET';
    commercialAmendMode?: 'NEXT_NIGHTS' | 'MOVE_POSTED';
    commercialAmendReason?: string;
    sourceId?: string | null;
    roomId?: string | null;
    moveReasonCode?: 'GUEST_REFUSED' | 'DID_NOT_OCCUPY' | 'HOTEL';
    settlement?: 'HOTEL' | 'GUEST_PAY' | 'HOTEL_REFUND' | 'GUEST_CHEAPER';
    guestId?: string;
    checkInDate?: Date;
    checkOutDate?: Date;
    paymentMethod?: import('@prisma/client').PaymentMethod | null;
    voucherNo?: string | null;
    roomCount?: number;
    adults?: number;
    linenEveryNights?: number | null;
    deepEveryNights?: number | null;
    children11_6?: number;
    children5_2?: number;
    children1_0?: number;
    market?: string | null;
    segment?: string | null;
    rateType?: string | null;
    booker?: string | null;
    guestRep?: string | null;
    paidBy?: string | null;
    vipType?: string | null;
    accomType?: string | null;
    billingMode?: 'NORMAL' | 'COMP' | 'HOUSE';
    recordType?: string | null;
    specialStates?: string | null;
    tripReason?: string | null;
    resGroup?: string | null;
    colorCode?: string | null;
    resNo?: string | null;
    shareNo?: string | null;
    shareEligible?: boolean;
    optionDate?: Date | null;
    optionState?: string | null;
    salesProject?: string | null;
    useManualRate?: boolean;
    manualDailyRate?: number | null;
    discountPercent?: number | null;
    discountActive?: boolean;
    creditLimitAzn?: number | null;
    isLocked?: boolean;
    preferredLocation?: string | null;
    preferredBed?: string | null;
    givenRoomTypeId?: string | null;
    contractRef?: string | null;
    partyBillingMode?: PartyBillingMode;
    notes?: Partial<Record<string, string>>;
    /** When check-in/out change: SHIFT | KEEP | CANCEL for each open transfer. */
    transferDecisions?: Array<{
      orderId: string;
      action: 'SHIFT' | 'KEEP' | 'CANCEL' | 'LEAVE';
      pickupAt?: string;
    }>;
    paxGuests?: Array<{
      id?: string;
      guestId?: string | null;
      title?: string | null;
      gender?: string | null;
      sex?: string | null;
      middleName?: string | null;
      firstName?: string | null;
      lastName?: string | null;
      nationality?: string | null;
      birthDate?: string | null;
      age?: number | null;
      idCardNo?: string | null;
      passportNo?: string | null;
      memberNo?: string | null;
      payStatus?: string | null;
      externalResId?: string | null;
      guestState?: string | null;
      departedAt?: string | null;
      isPrimary?: boolean;
      ownsFolio?: boolean;
      /** FO Guests tab medical SKU (PKG-* or empty). */
      medicalPackageCode?: string | null;
    }>;
    dailyRates?: Array<{
      stayDate: string;
      amount: number;
      tariffAmount?: number | null;
      manualFlag?: boolean;
      currencyCode?: string;
      fixPrice?: boolean;
      discountPct?: number | null;
    }>;
    audit?: { userId?: string | null; request?: Request };
  },
) {
  const { loadReservationAuditSnapshot, recordReservationDiff } = await import(
    '@/lib/reservation-audit'
  );
  const before = await loadReservationAuditSnapshot(id);
  const existing = await prisma.reservation.findUnique({
    where: { id },
    include: { guest: true, paxGuests: { orderBy: { sortOrder: 'asc' } } },
  });
  if (!existing) throw new Error('Reservation not found');

  const {
    notes,
    paxGuests: incomingPax,
    manualDailyRate,
    creditLimitAzn,
    dailyRates,
    shareEligible,
    moveReasonCode,
    settlement,
    audit,
    commercialAmendMode,
    commercialAmendReason,
    ...data
  } = input;

  let paxGuests = incomingPax;
  if (existing.status === 'IN_HOUSE' && paxGuests) {
    const kept = paxGuests.filter((row) => Boolean(row.guestId) || paxHasRealName(row));
    if (kept.length !== paxGuests.length) {
      paxGuests = kept;
      const counts = countsFromPax(
        kept.map((row) => ({
          birthDate: row.birthDate ?? '',
          age: row.age == null ? '' : String(row.age),
          departedAt: row.departedAt ?? null,
        })),
      );
      data.adults = counts.adults;
      data.children11_6 = counts.children11_6;
      data.children5_2 = counts.children5_2;
      data.children1_0 = counts.children1_0;
    }
  }

  let nextShareEligible = shareEligible ?? existing.shareEligible;
  let nextShareGender = existing.shareGender;
  if (shareEligible !== undefined) {
    if (!nextShareEligible) {
      if (existing.shareEligible && existing.roomId) {
        const { listShareNeighborsOnDoor } = await import(
          '@/lib/services/share-assignment.service'
        );
        const neighbors = await listShareNeighborsOnDoor({
          roomId: existing.roomId,
          checkIn: existing.checkInDate,
          checkOut: existing.checkOutDate,
          excludeReservationId: id,
        });
        if (neighbors.length > 0) {
          throw new Error(
            `Cannot break share while roommate remains (${neighbors[0]!.guest.fullName}) — relocate first`,
          );
        }
      }
      nextShareGender = null;
    } else {
      const guestForGender =
        data.guestId != null
          ? await prisma.guest.findUnique({ where: { id: data.guestId } })
          : existing.guest;
      const { syncShareGenderFromGuest, validateShareCandidate, reservationIsOta } = await import(
        '@/lib/services/share-assignment.service'
      );
      nextShareGender = syncShareGenderFromGuest(true, guestForGender?.sex);
      validateShareCandidate({
        shareEligible: true,
        shareGender: nextShareGender,
        adults: data.adults ?? existing.adults,
        isOta: await reservationIsOta(id),
      });
    }
  }

  const checkIn = data.checkInDate ?? existing.checkInDate;
  const checkOut = data.checkOutDate ?? existing.checkOutDate;
  const ratePlanChanged =
    typeof data.ratePlanId === 'string' && data.ratePlanId !== existing.ratePlanId;
  const mealPlanChanged =
    data.mealPlanId !== undefined && data.mealPlanId !== existing.mealPlanId;
  const billingModeChanged =
    input.billingMode !== undefined && input.billingMode !== existing.billingMode;

  if (
    existing.status === 'IN_HOUSE' &&
    data.roomId !== undefined &&
    (data.roomId === null || data.roomId === '')
  ) {
    throw new Error('Cannot clear the room after check-in');
  }

  let assignShareBedIndex: number | null | undefined;
  let doorShareResolved = false;
  const requestedRoomId =
    typeof data.roomId === 'string' && data.roomId !== existing.roomId ? data.roomId : null;
  if (requestedRoomId) {
    const targetDoor = await prisma.room.findUnique({
      where: { id: requestedRoomId },
      select: { roomTypeId: true },
    });
    const { doorTypeNeedsSettlement, isClassSettlement, RoomTypeSettlementRequiredError } =
      await import('@/lib/services/room-move-request.service');
    const chargedForMove =
      typeof data.roomTypeId === 'string' ? data.roomTypeId : existing.roomTypeId;
    if (
      targetDoor &&
      doorTypeNeedsSettlement(chargedForMove, null, targetDoor.roomTypeId) &&
      !isClassSettlement(settlement)
    ) {
      throw new RoomTypeSettlementRequiredError();
    }
    if (existing.roomId) data.roomId = existing.roomId;
    else delete data.roomId;
  }
  const effectiveRoomId =
    data.roomId !== undefined ? data.roomId : existing.roomId;
  /** Explicit FO clear must not re-enter join/autoShare via door assign. */
  const clearingShare = shareEligible === false;
  const doorAssignRequested =
    !clearingShare &&
    ((data.roomId !== undefined && data.roomId !== null && data.roomId !== '') ||
      (Boolean(effectiveRoomId) &&
        effectiveRoomId !== null &&
        (data.checkInDate !== undefined || data.checkOutDate !== undefined)));

  if (clearingShare) {
    assignShareBedIndex = null;
    nextShareEligible = false;
    nextShareGender = null;
  }

  if (doorAssignRequested && effectiveRoomId) {
    const { reservationNamesIncomplete } = await import('@/lib/reservation-names');
    const paxForGate = paxGuests ?? existing.paxGuests;
    const adultsForGate = data.adults ?? existing.adults;
    if (
      reservationNamesIncomplete({
        guestFullName: existing.guest.fullName,
        adults: adultsForGate,
        pax: paxForGate,
      })
    ) {
      throw new Error('Guest names incomplete — fill real names before assign');
    }

    const { assertRoomShareAssignable, roomStatusAllowedForBooking, roomStatusAllowedForShareAssign, reservationIsOta } =
      await import('@/lib/services/share-assignment.service');
    const room = await prisma.room.findUnique({ where: { id: effectiveRoomId } });
    if (!room) throw new Error('Room not found');
    const typeId = data.roomTypeId ?? existing.roomTypeId;
    if (room.roomTypeId !== typeId) {
      const { physicalTypeAllowedForDoor } = await import('@/lib/services/door-type.policy');
      const allowed = physicalTypeAllowedForDoor({
        chargedRoomTypeId: typeId,
        givenRoomTypeId: data.givenRoomTypeId !== undefined ? data.givenRoomTypeId : existing.givenRoomTypeId,
        doorRoomTypeId: room.roomTypeId,
        compUpgrade: (await import('@/lib/room-move-settlement')).isClassSettlement(settlement),
      });
      if (!allowed.ok) throw new Error(allowed.error);
    }
    const candidate = {
      shareEligible: nextShareEligible,
      shareGender: nextShareGender,
      adults: data.adults ?? existing.adults,
      isOta: await reservationIsOta(id),
      guestGender: existing.guest.sex,
    };
    const clash = doorClashWindow(existing.status, checkIn, checkOut);
    const { shareBedIndex, joiningPool, shareEligible: resolvedShare, shareGender: resolvedGender, autoShare } =
      clash
        ? await assertRoomShareAssignable({
            roomId: effectiveRoomId,
            checkIn: clash.from,
            checkOut: clash.to,
            excludeReservationId: id,
            candidate,
          })
        : {
            shareBedIndex: existing.shareBedIndex,
            joiningPool: false,
            shareEligible: nextShareEligible,
            shareGender: nextShareGender,
            autoShare: false,
          };
    assignShareBedIndex = shareBedIndex;
    doorShareResolved = true;
    if (autoShare) {
      nextShareEligible = true;
      nextShareGender = resolvedGender;
    } else if (resolvedShare) {
      nextShareEligible = true;
      nextShareGender = resolvedGender ?? nextShareGender;
    }
    const doorOk =
      existing.status === 'IN_HOUSE'
        ? roomStatusAllowedForShareAssign(room, joiningPool)
        : roomStatusAllowedForBooking(room, joiningPool);
    if (!doorOk) {
      throw new Error(
        existing.status === 'IN_HOUSE'
          ? `Room ${room.roomNumber} is ${room.status}; must be AVAILABLE, CLEAN, or INSPECTED to assign`
          : `Room ${room.roomNumber} is ${room.status}; out of service and cannot be reserved`,
      );
    }
  } else if (data.roomId === null) {
    assignShareBedIndex = null;
    nextShareEligible = false;
    nextShareGender = null;
  }

  const nextRoomTypeId = data.roomTypeId ?? existing.roomTypeId;
  const typeChanged = nextRoomTypeId !== existing.roomTypeId;
  const windowGrows =
    hotelDateKey(checkIn) < hotelDateKey(existing.checkInDate) ||
    hotelDateKey(checkOut) > hotelDateKey(existing.checkOutDate);
  // An already oversold charged type must not freeze the card. Quota is checked
  // only when this save takes a new type or a longer stay. The new type is the
  // one being written, not the type still stored on the row.
  if (typeChanged || windowGrows) {
    const { assertShareInventory } = await import('@/lib/services/share-assignment.service');
    const quota = doorClashWindow(existing.status, checkIn, checkOut);
    if (quota) await assertShareInventory(nextRoomTypeId, quota.from, quota.to, {
      id,
      shareEligible: nextShareEligible,
      shareGender: nextShareGender,
      adults: data.adults ?? existing.adults,
      roomId: data.roomId !== undefined ? data.roomId : existing.roomId,
    });
  }

  const shareFieldsDirty =
    shareEligible !== undefined || doorShareResolved || assignShareBedIndex !== undefined;

  if (data.companyId === null && existing.companyId) {
    const companyFolio = await prisma.folio.findFirst({
      where: { reservationId: id, type: 'COMPANY' },
      include: { charges: { select: { id: true } }, payments: { select: { id: true, voidedAt: true } } },
    });
    const companyLines =
      (companyFolio?.charges.length ?? 0) > 0 ||
      (companyFolio?.payments.some((row) => !row.voidedAt) ?? false);
    if (companyLines) throw new Error('COMPANY_FOLIO_HAS_LINES');
  }
  if (data.agencyId === null && existing.agencyId) {
    const agencyFolio = await prisma.folio.findFirst({
      where: { reservationId: id, type: 'AGENCY' },
      include: { charges: { select: { id: true } }, payments: { select: { id: true, voidedAt: true } } },
    });
    const agencyLines =
      (agencyFolio?.charges.length ?? 0) > 0 ||
      (agencyFolio?.payments.some((row) => !row.voidedAt) ?? false);
    if (agencyLines) throw new Error('AGENCY_FOLIO_HAS_LINES');
  }

  const nextRoomPayer = data.roomPayer ?? existing.roomPayer;
  const nextContractId =
    data.salesContractId !== undefined ? data.salesContractId : existing.salesContractId;
  let lockedBasis: 'GROSS' | 'NET' | null = null;
  if (nextContractId) {
    const contract = await prisma.salesContract.findUnique({
      where: { id: nextContractId },
      select: { commissionBasis: true },
    });
    if (contract?.commissionBasis === 'GROSS' || contract?.commissionBasis === 'NET') {
      lockedBasis = contract.commissionBasis;
      data.commissionBasis = lockedBasis;
    }
  }
  const nextBasis = lockedBasis ?? data.commissionBasis ?? existing.commissionBasis;
  const commercialChanged =
    (data.roomPayer !== undefined && data.roomPayer !== existing.roomPayer) ||
    (data.commissionBasis !== undefined && data.commissionBasis !== existing.commissionBasis) ||
    (data.agencyId !== undefined && data.agencyId !== existing.agencyId) ||
    (data.companyId !== undefined && data.companyId !== existing.companyId);
  const postedRoom = await prisma.folioCharge.count({
    where: {
      folio: { reservationId: id },
      revenueCode: { systemRole: { in: ['ROOM', 'CITY_TAX', 'PKG', 'RATE_ADJ'] } },
    },
  });
  if (commercialChanged && postedRoom > 0 && !commercialAmendMode) {
    throw new Error('COMMERCIAL_AMEND_REQUIRED');
  }
  const nextAgencyId = data.agencyId !== undefined ? data.agencyId : existing.agencyId;
  const nextCompanyId = data.companyId !== undefined ? data.companyId : existing.companyId;
  if (nextRoomPayer === 'AGENCY' && !nextAgencyId) {
    throw new Error('AGENCY_REQUIRED_FOR_PAYER');
  }
  if (nextRoomPayer === 'COMPANY' && !nextCompanyId) {
    throw new Error('COMPANY_REQUIRED_FOR_PAYER');
  }
  if (
    (nextRoomPayer === 'AGENCY' || nextRoomPayer === 'COMPANY') &&
    (data.salesContractId !== undefined ? !data.salesContractId : !existing.salesContractId)
  ) {
    throw new Error('CONTRACT_REQUIRED_FOR_PAYER');
  }
  if (commercialChanged && commercialAmendMode) {
    const { applyCommercialAmend } = await import(
      '@/lib/services/reservation-commercial.service'
    );
    const wasPayer = existing.roomPayer;
    const wasBasis = existing.commissionBasis;
    const note = [
      `From ${todayBakuYmd()} room payer ${nextRoomPayer} ${nextBasis}`,
      `(was: ${wasPayer} ${wasBasis}).`,
      commercialAmendMode === 'MOVE_POSTED'
        ? 'Posted room nights were moved to the new payer.'
        : 'Nights already posted were not recalculated.',
    ].join(' ');
    await applyCommercialAmend({
      reservationId: id,
      roomPayer: nextRoomPayer,
      commissionBasis: nextBasis,
      agencyId: nextAgencyId,
      companyId: nextCompanyId,
      salesContractId:
        data.salesContractId !== undefined ? data.salesContractId : existing.salesContractId,
      mode: commercialAmendMode,
      reason: commercialAmendReason,
      actorUserId: audit?.userId ?? null,
      note,
    });
    // roomPayer / commissionBasis already written inside applyCommercialAmend
    delete data.roomPayer;
    delete data.commissionBasis;
  }

  await prisma.reservation.update({
    where: { id },
    data: {
      ...data,
      ...(shareFieldsDirty
        ? {
            shareEligible: nextShareEligible,
            shareGender: nextShareGender,
            ...(nextShareEligible ? {} : { shareBedIndex: null }),
          }
        : {}),
      ...(assignShareBedIndex !== undefined ? { shareBedIndex: assignShareBedIndex } : {}),
      manualDailyRate:
        manualDailyRate === undefined
          ? undefined
          : manualDailyRate === null
            ? null
            : toDecimal(manualDailyRate),
      creditLimitAzn:
        creditLimitAzn === undefined
          ? undefined
          : creditLimitAzn === null
            ? null
            : toDecimal(creditLimitAzn),
      ...(input.discountPercent !== undefined
        ? {
            discountPercent:
              input.discountPercent === null ? null : toDecimal(input.discountPercent),
          }
        : {}),
    },
  });

  if (data.roomId === null && existing.roomId && existing.status !== 'IN_HOUSE') {
    const { moveStayDoor } = await import('@/lib/services/stay-slice.service');
    await moveStayDoor({
      reservationId: id,
      fromRoomId: existing.roomId,
      toRoomId: null,
      status: existing.status,
      checkIn,
    });
  }

  if (
    data.roomId !== undefined &&
    data.roomId &&
    data.roomId !== existing.roomId
  ) {
    const { recordRoomMove } = await import('@/lib/services/room-occupancy-log.service');
    const reasonCode = moveReasonCode ?? 'CARD_ASSIGN';
    await recordRoomMove({
      reservationId: id,
      fromRoomId: existing.roomId,
      toRoomId: data.roomId,
      notes: reasonCode,
      reasonCode,
      createdByUserId: input.audit?.userId ?? undefined,
      kind: 'OCCURRED',
      status: 'APPLIED',
    });
    const { settleVacatedDoorAfterMove } = await import('@/lib/services/room-move-door.service');
    await settleVacatedDoorAfterMove({
      reservationId: id,
      fromRoomId: existing.roomId,
      toRoomId: data.roomId,
      status: existing.status,
      reasonCode,
    });
    if (existing.roomId) {
      const { moveStayDoor } = await import('@/lib/services/stay-slice.service');
      await moveStayDoor({
        reservationId: id,
        fromRoomId: existing.roomId,
        toRoomId: data.roomId,
        status: existing.status,
        checkIn: checkIn,
      });
    }
  }

  const chargedPlanId =
    typeof data.ratePlanId === 'string' ? data.ratePlanId : existing.ratePlanId;
  const chargedPlan = await prisma.ratePlan.findUnique({
    where: { id: chargedPlanId },
    select: { code: true, medicalFlag: true },
  });
  const { ratePlanRequiresGuestPackage, stayProductFamily } = await import(
    '@/lib/services/medical-package-resolve.service'
  );
  const guestPackageOnStay = chargedPlan ? ratePlanRequiresGuestPackage(chargedPlan) : false;

  if (paxGuests) {
    const seenGuestIds = new Set<string>();
    for (const p of paxGuests) {
      if (!p.guestId) continue;
      if (seenGuestIds.has(p.guestId)) {
        throw new Error('Same guest cannot appear twice in the party for one room stay');
      }
      seenGuestIds.add(p.guestId);
    }
    const previousGuests = await prisma.reservationGuest.findMany({
      where: { reservationId: id },
      include: {
        folio: {
          include: {
            charges: { select: { id: true } },
            payments: { select: { id: true, voidedAt: true } },
            deposits: { select: { id: true, status: true } },
          },
        },
      },
    });
    const staying = new Set<string>();
    for (const p of paxGuests) {
      if (p.guestId) staying.add(`id:${p.guestId}`);
      const name = `${(p.firstName ?? '').trim().toLowerCase()}|${(p.lastName ?? '').trim().toLowerCase()}`;
      if (name !== '|') staying.add(`name:${name}`);
    }
    const droppedClinic: typeof previousGuests = [];
    for (const prev of previousGuests) {
      const name = `${(prev.firstName ?? '').trim().toLowerCase()}|${(prev.lastName ?? '').trim().toLowerCase()}`;
      const stillHere =
        (prev.guestId && staying.has(`id:${prev.guestId}`)) ||
        (name !== '|' && staying.has(`name:${name}`));
      if (stillHere) continue;
      if (prev.clinicAdmittedAt) droppedClinic.push(prev);
      const heldOnGuest = await prisma.folioDeposit.count({
        where: { reservationId: id, reservationGuestId: prev.id, status: 'HELD' },
      });
      const livePayments = (prev.folio?.payments ?? []).filter((row) => !row.voidedAt);
      const heldOnFolio = (prev.folio?.deposits ?? []).filter((row) => row.status === 'HELD');
      const hasMoney = livePayments.length > 0 || heldOnFolio.length > 0 || heldOnGuest > 0;
      if (hasMoney) {
        const name = [prev.firstName, prev.lastName].filter(Boolean).join(' ') || prev.guestId;
        throw Object.assign(
          new Error(`Cannot remove ${name}: this guest has a payment or a deposit`),
          { status: 409, code: 'PAYER_HAS_MONEY' },
        );
      }
    }
    if (droppedClinic.length > 0) {
      const { dispatchGuestDeparted } = await import('@/lib/integration/guest-lifecycle-events');
      for (const prev of droppedClinic) {
        await dispatchGuestDeparted({
          reservationId: id,
          paxKey: prev.id,
          guestName: [prev.firstName, prev.lastName].filter(Boolean).join(' ') || 'Guest',
          programCode: prev.medicalPackageCode ?? undefined,
        }).catch((e) => console.error('Clinic admit close on party drop failed', prev.id, e));
      }
    }
    await prisma.reservationGuest.deleteMany({ where: { reservationId: id } });
    const primaryIdx = primaryIndexForParty(paxGuests);
    await prisma.reservation.update({
      where: { id },
      data: { partyBillingMode: 'PRIMARY' },
    });
    await prisma.reservationGuest.createMany({
      data: paxGuests.map((p, i) => {
        const departedAt = partyDepartedAt(p.departedAt);
        const departed = isDepartedPartyRow(p);
        const isPrimary = i === primaryIdx && !departed;
        const ownsFolio = !departed;
        const prev = previousGuests.find(
          (row) => (p.id && row.id === p.id) || (p.guestId && row.guestId === p.guestId),
        );
        return {
          ...(p.id ? { id: p.id } : {}),
          organizationId: existing.organizationId,
          reservationId: id,
          clinicAdmittedAt: prev?.clinicAdmittedAt ?? null,
          guestId: p.guestId ?? null,
          title: p.title ?? null,
          sex: p.sex ?? p.gender ?? null,
          middleName: p.middleName ?? null,
          firstName: p.firstName ?? null,
          lastName: p.lastName ?? null,
          nationality: p.nationality ?? null,
          birthDate: p.birthDate ? new Date(p.birthDate) : null,
          age: p.age ?? null,
          idCardNo: p.idCardNo ?? null,
          passportNo: p.passportNo ?? null,
          memberNo: p.memberNo ?? null,
          payStatus: p.payStatus ?? null,
          externalResId: p.externalResId ?? null,
          guestState: p.guestState ?? (departed ? 'DEPARTED' : null),
          departedAt,
          /** Contact / PRIMARY-mode folio owner. A departed guest does not own a new folio. */
          isPrimary,
          ownsFolio,
          medicalPackageCode:
            guestPackageOnStay && p.medicalPackageCode?.trim()
              ? p.medicalPackageCode.trim().toUpperCase()
              : null,
          sortOrder: i,
        };
      }),
    });
    const nextGuests = await prisma.reservationGuest.findMany({
      where: { reservationId: id },
      select: { id: true, guestId: true, firstName: true, lastName: true, ownsFolio: true },
    });
    await reconcilePartyFolios({
      reservationId: id,
      previous: previousGuests,
      next: nextGuests,
    });
    await ensurePartyGuestFolios(id);
  }

  if (!guestPackageOnStay && stayProductFamily(chargedPlan ?? { code: null }) !== 'infotur') {
    await prisma.reservationGuest.updateMany({
      where: { reservationId: id, medicalPackageCode: { not: null } },
      data: { medicalPackageCode: null },
    });
  }
  if (ratePlanChanged && chargedPlan) {
    const previousPlan = await prisma.ratePlan.findUnique({
      where: { id: existing.ratePlanId },
      select: { code: true },
    });
    await prisma.stayTariffChange.create({
      data: {
        organizationId: existing.organizationId,
        reservationId: id,
        effectiveAt: new Date(),
        fromRatePlanId: existing.ratePlanId,
        toRatePlanId: chargedPlanId,
        fromCode: previousPlan?.code ?? null,
        toCode: chargedPlan.code,
      },
    });
  }

  if (paxGuests || data.guestId !== undefined || (data.roomId !== undefined && data.roomId)) {
    const { assertNamedGuestsFreeOnStay } = await import('@/lib/services/reservation.service');
    await assertNamedGuestsFreeOnStay(id);
  }

  const datesChanged =
    (data.checkInDate && data.checkInDate.getTime() !== existing.checkInDate.getTime()) ||
    (data.checkOutDate && data.checkOutDate.getTime() !== existing.checkOutDate.getTime());
  const roomChanged = data.roomId !== undefined && data.roomId !== existing.roomId;

  if (datesChanged) {
    const {
      assertTransferDateDecisionsOrThrow,
      applyTransferDecisions,
      proposeTransferShiftsForStay,
      cancelReservedToursOutsideStay,
    } = await import('@/lib/services/stay-mobility-sync.service');
    await assertTransferDateDecisionsOrThrow(id, data.transferDecisions);
    const nextIn = data.checkInDate ?? existing.checkInDate;
    const nextOut = data.checkOutDate ?? existing.checkOutDate;
    const proposed = await proposeTransferShiftsForStay(id, {
      checkInDate: nextIn,
      checkOutDate: nextOut,
    });
    const proposedById = new Map(proposed.map((p) => [p.id, p]));
    const decisions = (data.transferDecisions ?? []).map((d) => {
      if (d.action !== 'SHIFT') return d;
      const row = proposedById.get(d.orderId);
      return {
        ...d,
        pickupAt: d.pickupAt ?? row?.proposedPickupAt.toISOString(),
      };
    });
    if (decisions.length) await applyTransferDecisions(id, decisions);
    await cancelReservedToursOutsideStay(
      id,
      hotelDateKey(nextOut),
      'Stay dates shortened',
    );
  }

  const clientDailyRates = datesChanged ? undefined : dailyRates;
  if (datesChanged) {
    const checkIn = data.checkInDate ?? existing.checkInDate;
    const checkOut = data.checkOutDate ?? existing.checkOutDate;
    await prisma.reservationDailyRate.deleteMany({
      where: {
        reservationId: id,
        OR: [{ stayDate: { lt: checkIn } }, { stayDate: { gte: checkOut } }],
      },
    });
  }
  if (datesChanged || roomChanged) {
    const { alignReservationStaySlices } = await import('@/lib/services/stay-slice.service');
    await alignReservationStaySlices(id);
  }

  if (clientDailyRates?.length) {
    const postedCharges = await prisma.folioCharge.findMany({
      where: {
        folio: { reservationId: id },
        revenueCode: { systemRole: { in: [...STAY_NIGHT_ROLES] } },
      },
      select: { businessDate: true },
    });
    const postedNights = new Set(postedCharges.map((charge) => hotelDateKey(charge.businessDate)));
    for (const d of clientDailyRates) {
      const stayDate = new Date(d.stayDate);
      if (postedNights.has(hotelDateKey(stayDate))) continue;
      await prisma.reservationDailyRate.upsert({
        where: {
          reservationId_stayDate: { reservationId: id, stayDate },
        },
        create: {
          reservationId: id,
          stayDate,
          amount: toDecimal(d.amount),
          tariffAmount:
            d.tariffAmount == null ? toDecimal(d.amount) : toDecimal(d.tariffAmount),
          manualFlag: Boolean(d.manualFlag),
          currencyCode: d.currencyCode ?? 'AZN',
          fixPrice: d.fixPrice ?? false,
          discountPct:
            d.discountPct === undefined || d.discountPct === null
              ? null
              : toDecimal(d.discountPct),
        },
        update: {
          amount: toDecimal(d.amount),
          tariffAmount:
            d.tariffAmount == null ? undefined : toDecimal(d.tariffAmount),
          manualFlag: Boolean(d.manualFlag),
          currencyCode: d.currencyCode ?? 'AZN',
          fixPrice: d.fixPrice ?? false,
          discountPct:
            d.discountPct === undefined || d.discountPct === null
              ? null
              : toDecimal(d.discountPct),
        },
      });
    }
  }

  const prevPaxCodes = existing.paxGuests
    .map((g) => (g.medicalPackageCode ?? '').toUpperCase())
    .join('|');
  const nextPaxCodes = (paxGuests ?? [])
    .map((p) => (p.medicalPackageCode ?? '').trim().toUpperCase())
    .join('|');
  const paxSkuChanged = Boolean(paxGuests) && prevPaxCodes !== nextPaxCodes;
  const foSkuOverride =
    paxGuests?.some((p) => Boolean(p.medicalPackageCode?.trim())) ?? false;
  const paxMissingSku =
    Boolean(paxGuests?.length) &&
    paxGuests!.every((p) => !p.medicalPackageCode?.trim());

  const foCodes = paxGuests
    ? paxGuests.map((p) => {
        const own = (p.medicalPackageCode ?? '').trim();
        return own ? own : null;
      })
    : undefined;

  const stayPlanId =
    typeof data.ratePlanId === 'string' ? data.ratePlanId : existing.ratePlanId;
  const stayPlan = await prisma.ratePlan.findUnique({
    where: { id: stayPlanId },
    select: { code: true, medicalFlag: true },
  });
  const { acceptGuestPackageCode } = await import('@/lib/integration/clinic-program-codes');
  if (stayPlan && ratePlanRequiresGuestPackage(stayPlan)) {
    const rows = paxGuests ?? existing.paxGuests;
    const named = rows.filter(
      (p) => p.guestId || ('firstName' in p && p.firstName?.trim()) || ('lastName' in p && p.lastName?.trim()),
    );
    const accepted = await Promise.all(named.map((p) => acceptGuestPackageCode(p.medicalPackageCode)));
    if (named.some((_, i) => !accepted[i])) {
      throw new Error('Select a medical package for each guest');
    }
    const packageCodes = accepted.filter((code): code is string => Boolean(code));
    const roomTypeId =
      (typeof data.roomTypeId === 'string' ? data.roomTypeId : null) ?? existing.roomTypeId;
    const mealPlanId =
      (typeof data.mealPlanId === 'string' ? data.mealPlanId : null) ?? existing.mealPlanId;
    if (packageCodes.length && roomTypeId) {
      const { assertPackageGridCoversStay } = await import(
        '@/lib/services/nafta-package-compose-apply.service'
      );
      const [roomType, meal] = await Promise.all([
        prisma.roomType.findUnique({ where: { id: roomTypeId }, select: { code: true } }),
        mealPlanId
          ? prisma.mealPlan.findUnique({ where: { id: mealPlanId }, select: { code: true } })
          : Promise.resolve(null),
      ]);
      await assertPackageGridCoversStay({
        reservationId: id,
        checkIn,
        checkOut,
        roomTypeId,
        mealPlanId,
        packageCodes,
        roomTypeCode: roomType?.code,
        mealCode: meal?.code,
        ratePlanCode: stayPlan.code,
      });
    }
  }

  if (datesChanged || paxSkuChanged || foSkuOverride || paxMissingSku || ratePlanChanged) {
    const { stampMedicalPackagesForReservation } = await import(
      '@/lib/services/medical-package-stamp.service'
    );
    await stampMedicalPackagesForReservation(prisma, id, {
      ...(foCodes ? { foPerGuestCodes: foCodes } : {}),
      inheritRatePlanPackage: false,
    });
  }

  if (ratePlanChanged) {
    const { retariffStaySlices } = await import('@/lib/services/stay-slice.service');
    await retariffStaySlices({
      reservationId: id,
      previousRatePlanId: existing.ratePlanId,
      nextRatePlanId: chargedPlanId,
    });
  }

  // Medical nights always come from the package compose, including a grid the
  // card already sent. A fixed night stays. Other tariffs rebuild only when
  // the window, meal, billing, or plan changed.
  const rebuildNights =
    datesChanged ||
    !clientDailyRates?.length ||
    ratePlanChanged ||
    paxSkuChanged ||
    mealPlanChanged ||
    billingModeChanged;
  const { usesMedicalPackageCompose } = await import(
    '@/lib/services/medical-package-resolve.service'
  );
  if (stayPlan && usesMedicalPackageCompose(stayPlan)) {
    const { syncComposedDailyRates } = await import(
      '@/lib/services/nafta-package-compose-apply.service'
    );
    const composed = await syncComposedDailyRates(id);
    if (composed.missing) {
      throw new Error('Package sell price is not set for this stay date');
    }
  } else if (rebuildNights) {
    const { recalcReservationDailyRates } = await import(
      '@/lib/services/reservation-pricing.service'
    );
    await recalcReservationDailyRates(id);
  }

  const summed = await prisma.reservationDailyRate.aggregate({
    where: { reservationId: id },
    _sum: { amount: true },
  });
  if (summed._sum.amount != null) {
    await prisma.reservation.update({
      where: { id },
      data: { totalAmount: summed._sum.amount },
    });
  }

  if (datesChanged || paxSkuChanged || foSkuOverride || paxMissingSku || ratePlanChanged) {
    const { fanOutClinicMedicalPackages } = await import(
      '@/lib/integration/guest-lifecycle-events'
    );
    const updated = await prisma.reservation.findUnique({
      where: { id },
      include: {
        guest: true,
        room: true,
        paxGuests: { orderBy: { sortOrder: 'asc' }, include: { guest: true } },
      },
    });
    if (updated) {
      const previousProgram =
        existing.medicalPackageCode ??
        existing.paxGuests.find((g) => g.medicalPackageCode)?.medicalPackageCode ??
        undefined;
      await fanOutClinicMedicalPackages({
        status: existing.status,
        reservationId: id,
        roomNumber: updated.room?.roomNumber ?? undefined,
        checkInDate: updated.checkInDate.toISOString(),
        checkOutDate: updated.checkOutDate.toISOString(),
        previousProgramCode: previousProgram ?? undefined,
        datesChanged: Boolean(datesChanged),
        pax: updated.paxGuests,
      }).catch((e) => console.error('clinic package fan-out failed', e));
    }
  }

  let movePending = false;
  if (requestedRoomId) {
    const { reservationNamesIncomplete } = await import('@/lib/reservation-names');
    const paxForGate = paxGuests ?? existing.paxGuests;
    if (
      reservationNamesIncomplete({
        guestFullName: existing.guest.fullName,
        adults: data.adults ?? existing.adults,
        pax: paxForGate,
      })
    ) {
      throw new Error('Guest names incomplete — fill real names before assign');
    }
    const { requestRoomMove } = await import('@/lib/services/room-move-request.service');
    const { isClassSettlement } = await import('@/lib/room-move-settlement');
    const moved = await requestRoomMove(id, requestedRoomId, {
      reasonCode: moveReasonCode,
      settlement: isClassSettlement(settlement) ? settlement : null,
      actorUserId: audit?.userId,
      request: audit?.request,
    });
    movePending = moved.pending;
  }
  if (notes) {
    for (const [noteType, text] of Object.entries(notes) as [string, string][]) {
      await prisma.reservationNote.upsert({
        where: {
          reservationId_noteType: { reservationId: id, noteType },
        },
        create: { reservationId: id, noteType, text: text ?? '' },
        update: { text: text ?? '' },
      });
    }
  }
  const after = await loadReservationAuditSnapshot(id);
  await recordReservationDiff(id, 'UPDATE', before, after, audit);
  const full = await getReservationFull(id);
  return movePending ? { ...full, movePending: true } : full;
}

export type ListReservationsForGridQuery = {
  q?: string;
  /** Substring match on reservation note text (any note type). */
  noteQ?: string;
  /** LIVE (default) | ALL | specific ReservationStatus */
  status?: string;
  hasNotes?: boolean;
  guestId?: string;
  page?: number;
  pageSize?: number;
  dateFrom?: string;
  dateTo?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
  /** Front-desk chip. When set, it replaces the status dropdown. */
  queue?: string;
  /** Open bookings whose arrival is already before today. Night-audit link. */
  overdue?: boolean;
};

const LIVE_STATUSES = ['OPTION', 'CONFIRMED', 'IN_HOUSE'] as const;

export async function listReservationsForGrid(
  input: ListReservationsForGridQuery | string = {},
) {
  // Legacy: bare guestId string.
  const opts: ListReservationsForGridQuery =
    typeof input === 'string' ? { guestId: input } : (input ?? {});
  const { alignAllOpenStayNames } = await import('@/lib/services/guest-name-sync.service');
  await alignAllOpenStayNames().catch((error) => console.error('guest name align', error));
  const { page, pageSize, skip } = normalizeListPagination(
    opts.page,
    opts.pageSize,
  );

  const where: Prisma.ReservationWhereInput = {
    groupId: null,
  };
  if (opts.guestId) where.guestId = opts.guestId;

  const queue = isReservationQueue(opts.queue) ? opts.queue : undefined;
  if (queue) {
    const queued = reservationQueueWhere({
      queue,
      today: hotelDateKey(await getCurrentBusinessDate()),
      overdue: opts.overdue,
      dateFrom: opts.dateFrom,
      dateTo: opts.dateTo,
    });
    const { AND: queuedAnd, ...queuedRest } = queued;
    Object.assign(where, queuedRest);
    if (queuedAnd) {
      const extra = Array.isArray(queuedAnd) ? queuedAnd : [queuedAnd];
      const current = where.AND;
      const prior = current == null ? [] : Array.isArray(current) ? current : [current];
      where.AND = [...prior, ...extra];
    }
  } else {
    const statusRaw = (
      opts.status ?? (opts.guestId ? 'ALL' : 'LIVE')
    ).trim();
    if (statusRaw === 'LIVE' || statusRaw === '') {
      where.status = { in: [...LIVE_STATUSES] };
    } else if (statusRaw !== 'ALL') {
      where.status = statusRaw as ReservationStatus;
    }
  }

  const noteQ = opts.noteQ?.trim();
  if (opts.hasNotes || noteQ) {
    // Match UI trim(): whitespace-only ≠ has notes (Prisma — no raw SQL for tenant gate).
    const noteRows = await prisma.reservationNote.findMany({
      select: { reservationId: true, text: true },
    });
    const needle = noteQ?.toLowerCase();
    const withNotesIds = [
      ...new Set(
        noteRows
          .filter((n) => {
            const text = n.text.trim();
            if (text.length === 0) return false;
            if (needle && !text.toLowerCase().includes(needle)) return false;
            return true;
          })
          .map((n) => n.reservationId),
      ),
    ];
    if (withNotesIds.length === 0) {
      return { items: [], total: 0, page, pageSize };
    }
    where.id = { in: withNotesIds };
  }

  if (!queue && (opts.dateFrom || opts.dateTo)) {
    where.checkInDate = {};
    if (opts.dateFrom) {
      where.checkInDate.gte = new Date(`${opts.dateFrom}T00:00:00.000Z`);
    }
    if (opts.dateTo) {
      where.checkInDate.lte = new Date(`${opts.dateTo}T23:59:59.999Z`);
    }
  }

  const q = opts.q?.trim();
  if (q) {
    where.OR = [
      { id: { contains: q, mode: 'insensitive' } },
      { guest: { fullName: { contains: q, mode: 'insensitive' } } },
      { paxGuests: { some: { firstName: { contains: q, mode: 'insensitive' } } } },
      { paxGuests: { some: { lastName: { contains: q, mode: 'insensitive' } } } },
      { room: { roomNumber: { contains: q, mode: 'insensitive' } } },
      { agency: { code: { contains: q, mode: 'insensitive' } } },
      { agency: { name: { contains: q, mode: 'insensitive' } } },
      { company: { code: { contains: q, mode: 'insensitive' } } },
      { company: { name: { contains: q, mode: 'insensitive' } } },
      { notes: { some: { text: { contains: q, mode: 'insensitive' } } } },
    ];
  }

  const today = hotelDateKey(await getCurrentBusinessDate());
  const ranked = await prisma.reservation.findMany({
    where,
    select: {
      id: true,
      checkInDate: true,
      checkOutDate: true,
      status: true,
      adults: true,
      children11_6: true,
      children5_2: true,
      children1_0: true,
      guest: { select: { fullName: true } },
      room: { select: { roomNumber: true, status: true, hkCondition: true } },
      roomType: { select: { code: true } },
      agency: { select: { code: true, name: true } },
      company: { select: { code: true, name: true } },
      source: { select: { code: true, name: true } },
      notes: { select: { text: true } },
      stay: {
        select: { checkInBusinessDate: true, checkOutBusinessDate: true },
      },
      paxGuests: {
        select: {
          id: true,
          guestId: true,
          firstName: true,
          lastName: true,
          birthDate: true,
          sortOrder: true,
          departedAt: true,
          guestState: true,
        },
        orderBy: { sortOrder: 'asc' },
      },
    },
  });
  const requestedSort = opts.sort?.trim() ?? '';
  // Painted in the list after fetch; never a rank key.
  const sortKey = requestedSort === 'rowNo' ? '' : requestedSort;
  const sortDir = opts.dir === 'desc' ? -1 : 1;
  const textOf = (row: (typeof ranked)[number]) => {
    switch (sortKey) {
      case 'room':
        return row.room?.roomNumber ?? '';
      case 'hk':
        return row.room?.hkCondition ?? row.room?.status ?? '';
      case 'guest':
        return partyGuestLabel(row.guest.fullName, row.paxGuests);
      case 'arrival':
        return hotelDateKey(row.stay?.checkInBusinessDate ?? row.checkInDate);
      case 'departure':
        return hotelDateKey(row.stay?.checkOutBusinessDate ?? row.checkOutDate);
      case 'type':
        return row.roomType.code ?? '';
      case 'adult':
        return String(row.adults).padStart(4, '0');
      case 'children':
      case 'child':
        return String(
          (row.children11_6 ?? 0) + (row.children5_2 ?? 0) + (row.children1_0 ?? 0),
        ).padStart(4, '0');
      case 'state':
        return row.status;
      case 'agency':
        return row.agency?.name || row.agency?.code || row.company?.name || row.source?.name || '';
      case 'notes':
        return row.notes
          .map((note) => note.text.trim())
          .filter(Boolean)
          .join(' / ');
      case 'id':
        return row.id;
      default:
        return '';
    }
  };
  const effectiveSort = sortKey || 'room';
  ranked.sort((a, b) => {
    const left = effectiveSort === 'room' ? (a.room?.roomNumber ?? '') : textOf(a);
    const right = effectiveSort === 'room' ? (b.room?.roomNumber ?? '') : textOf(b);
    const cmp = left.localeCompare(right, undefined, { numeric: true });
    if (cmp !== 0) return cmp * (sortKey ? sortDir : 1);
    if (sortKey) return a.id < b.id ? -1 : 1;
    const aKey = hotelDateKey(a.stay?.checkInBusinessDate ?? a.checkInDate);
    const bKey = hotelDateKey(b.stay?.checkInBusinessDate ?? b.checkInDate);
    const aFuture = aKey >= today ? 0 : 1;
    const bFuture = bKey >= today ? 0 : 1;
    if (aFuture !== bFuture) return aFuture - bFuture;
    if (aKey !== bKey) return aFuture === 0 ? (aKey < bKey ? -1 : 1) : aKey < bKey ? 1 : -1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const pageIds = ranked.slice(skip, skip + pageSize).map((row) => row.id);
  const total = ranked.length;
  const loaded =
    pageIds.length === 0
      ? []
      : await prisma.reservation.findMany({
          where: { id: { in: pageIds } },
          include: {
            room: true,
            roomType: true,
            guest: true,
            agency: true,
            company: true,
            source: true,
            notes: true,
            stay: {
              select: { checkInBusinessDate: true, checkOutBusinessDate: true },
            },
            paxGuests: {
              select: {
                id: true,
                guestId: true,
                firstName: true,
                lastName: true,
                birthDate: true,
                sortOrder: true,
                departedAt: true,
                guestState: true,
              },
              orderBy: { sortOrder: 'asc' },
            },
          },
        });
  const order = new Map(pageIds.map((id, index) => [id, index]));
  const rows = loaded.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

  const [transferRows, laundryRows] =
    pageIds.length === 0
      ? [[], []]
      : await Promise.all([
          prisma.transferOrder.findMany({
            where: {
              reservationId: { in: pageIds },
              status: { in: ['BOOKED', 'CONFIRMED'] },
            },
            select: { reservationId: true, direction: true, pickupAt: true, status: true },
          }),
          prisma.laundryTicket.findMany({
            where: { reservationId: { in: pageIds }, status: 'IN_PLANT' },
            select: { reservationId: true },
          }),
        ]);
  const transferPassengers =
    pageIds.length === 0
      ? []
      : await (await import('@/lib/services/transfer.service')).listActiveTransferPassengersForStays(pageIds);
  const { stayTransferHints } = await import('@/lib/stay-alert-icons');
  const transfersByStay = new Map<string, Array<{ direction: string; pickupAt: Date; status: string }>>();
  for (const order of transferRows) {
    const list = transfersByStay.get(order.reservationId) ?? [];
    list.push(order);
    transfersByStay.set(order.reservationId, list);
  }
  const laundryStays = new Set(
    laundryRows.map((row) => row.reservationId).filter((id): id is string => Boolean(id)),
  );
  const guestTransfersByStay = new Map<
    string,
    Array<{
      reservationGuestId: string | null;
      guestId: string | null;
      direction: 'IN' | 'OUT';
      pickupOn: string;
    }>
  >();
  for (const row of transferPassengers) {
    const list = guestTransfersByStay.get(row.reservationId) ?? [];
    list.push({
      reservationGuestId: row.reservationGuestId ?? null,
      guestId: row.guestId ?? row.reservationGuest?.guestId ?? null,
      direction: row.transferOrder.direction === 'OUT' ? 'OUT' : 'IN',
      pickupOn: hotelDateKey(row.transferOrder.pickupAt),
    });
    guestTransfersByStay.set(row.reservationId, list);
  }

  const items = rows.map((r) => {
    const filled = r.notes.filter((n) => (n.text ?? '').trim().length > 0);
    const preview = filled[0]?.text?.trim().slice(0, 80) ?? null;
    const children =
      (r.children11_6 ?? 0) + (r.children5_2 ?? 0) + (r.children1_0 ?? 0);
    const checkInBusinessDate = r.stay?.checkInBusinessDate?.toISOString() ?? null;
    const checkOutBusinessDate = r.stay?.checkOutBusinessDate?.toISOString() ?? null;
    return {
      ...r,
      children,
      checkInBusinessDate,
      checkOutBusinessDate,
      guestLabel: partyGuestLabel(r.guest.fullName, r.paxGuests),
      guestSegments: partyGuestSegments(r.guest.fullName, r.guest.id ?? null, r.guest.birthDate, r.paxGuests),
      guestTransfers: guestTransfersByStay.get(r.id) ?? [],
      hasNotes: filled.length > 0,
      notePreview: preview,
      noteText: filled.map((n) => n.text.trim()).join(' / '),
      noteTypes: filled.map((n) => n.noteType),
      transfers: stayTransferHints(transfersByStay.get(r.id) ?? [], todayBakuYmd()),
      laundryOpen: laundryStays.has(r.id),
    };
  });

  return { items, total, page, pageSize };
}

export async function listGroupReservations() {
  return prisma.reservationGroup.findMany({
    include: {
      agency: true,
      reservations: {
        include: { guest: true, room: true, roomType: true },
        orderBy: { checkInDate: 'asc' },
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: 200,
  });
}
