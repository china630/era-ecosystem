import type {
  SatelliteHotelGuestCheckedInEvent,
  SatelliteHotelGuestCheckedOutEvent,
  SatelliteHotelGuestDepartedEvent,
  SatelliteHotelGuestMovedEvent,
  SatelliteHotelRoomChangedEvent,
  SatelliteHotelSanatoriumBookingCreatedEvent,
  SatelliteHotelStayProductChangedEvent,
} from "@era/contracts";
import { shouldAutoInstantiateProgramOnCheckin } from "@/domain/settings/scheduling-settings";
import {
  openEpisodeFromStay,
  renamePatientFromGuestName,
  resolveHotelPatientRefCode,
  resolveHotelStayId,
} from "@/lib/services/sanatorium.service";
import { instantiateProgramFromTemplate } from "@/lib/sanatorium-scheduler.service";
import { releaseProcedureOccupancy } from "@/domain/procedure/procedure-allocation.service";
import {
  markProcedureNoShow,
  SYSTEM_ATTENDANCE_ACTOR,
} from "@/domain/procedure/procedure-attendance.service";
import { bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";
import { prisma } from "@/lib/prisma";
import { enterRequestTenant } from "@/lib/request-organization";

/**
 * Stay close / hotel checkout: past + today (Baku) unattended FIXED SCHEDULED →
 * NO_SHOW (matrix bar kept). OPEN day-buckets never auto-NO_SHOW (quota). Future
 * SCHEDULED and drafts/unpaid → CANCELLED (occupancy cleared).
 */
export function splitStayCloseProcedureOrders(
  orders: Array<{
    id: string;
    status: string;
    scheduledAt: Date | null;
    schedulingMode?: string | null;
  }>,
  todayEndExclusive: Date,
): { noShowIds: string[]; cancelIds: string[] } {
  const noShowIds: string[] = [];
  const cancelIds: string[] = [];
  for (const row of orders) {
    const openDayBucket = row.schedulingMode === "OPEN";
    if (
      row.status === "SCHEDULED" &&
      !openDayBucket &&
      row.scheduledAt &&
      row.scheduledAt.getTime() < todayEndExclusive.getTime()
    ) {
      noShowIds.push(row.id);
    } else {
      cancelIds.push(row.id);
    }
  }
  return { noShowIds, cancelIds };
}

async function ensureEpisodeAndProgram(
  event: {
    organizationId: string;
    globalPersonId?: string;
    payload: {
      reservationId: string;
      programCode?: string;
      guestName?: string;
      globalPersonId?: string;
      checkInDate?: string;
      roomNumber?: string;
      paxKey?: string;
      sex?: string;
      birthDate?: string;
      nationality?: string;
      phone?: string;
    };
  },
) {
  enterRequestTenant(event.organizationId);
  const p = event.payload;
  const episode = await openEpisodeFromStay({
    reservationId: p.reservationId,
    guestName: p.guestName ?? "Guest",
    passportNumber: p.reservationId,
    phone: p.phone?.trim() || undefined,
    organizationId: event.organizationId,
    globalPersonId: p.globalPersonId ?? event.globalPersonId,
    hotelStayId: p.reservationId,
    programCode: p.programCode,
    roomNumber: p.roomNumber,
    paxKey: p.paxKey,
    sex: p.sex,
    birthDate: p.birthDate,
    nationality: p.nationality,
  });
  const existingProgram = await prisma.programInstance.findUnique({
    where: { episodeId: episode.id },
  });
  const autoInstantiate = await shouldAutoInstantiateProgramOnCheckin();
  if (p.programCode && !existingProgram && autoInstantiate) {
    await instantiateProgramFromTemplate({
      episodeId: episode.id,
      programCode: p.programCode,
      reservationId: p.reservationId,
      startsOn: p.checkInDate ? new Date(p.checkInDate) : new Date(),
      skipAutoStudies: true,
    });
  }
  // CHECKIN blocks (paid infect biochem) run when the guest arrives.
  // AFTER_CHECKUP still waits to open the rest of the package.
  if (p.programCode) {
    const { applyPackageAutoBlocks } = await import(
      "@/domain/sanatorium/package-auto-apply.service"
    );
    await applyPackageAutoBlocks(episode.id, { trigger: "CARE_TEAM", step: "CHECKIN" }).catch(
      (err) => console.error("[check-in] auto step", episode.id, err),
    );
  }
  return episode;
}

export async function handleSanatoriumBookingCreated(
  event: SatelliteHotelSanatoriumBookingCreatedEvent,
) {
  return ensureEpisodeAndProgram(event);
}

export async function handleGuestCheckedIn(
  event: SatelliteHotelGuestCheckedInEvent,
) {
  return ensureEpisodeAndProgram(event);
}

/** Close OPEN episodes for a stay that the hotel has already checked out. */
export async function closeOpenEpisodesForReservation(reservationId: string) {
  const id = reservationId.trim();
  if (!id) return { closed: 0, cancelled: 0, cancelledOrderIds: [] as string[] };
  const episodes = await prisma.clinicalEpisode.findMany({
    where: { reservationId: id, status: "OPEN" },
    select: { id: true },
  });
  return closeEpisodes(episodes.map((row) => row.id), "hotel_checkout", [id]);
}

export async function closeEpisodes(
  episodeIds: string[],
  reason: string,
  reservationIds: string[] = [],
) {
  const ids = [...new Set(episodeIds.map((id) => id.trim()).filter(Boolean))];
  const stayIds = [...new Set(reservationIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0 && stayIds.length === 0) return { closed: 0, cancelled: 0, cancelledOrderIds: [] as string[] };
  const episodeMatch = {
    OR: [
      ...(ids.length > 0 ? [{ id: { in: ids } }] : []),
      ...(stayIds.length > 0 ? [{ reservationId: { in: stayIds }, status: "OPEN" as const }] : []),
    ],
  };
  // Keep roomNumber: matrix NO_SHOW/COMPLETED bars after checkout still show the room.
  // Live sanatorium list is OPEN-only, so a closed course with a room does not reappear there.
  await prisma.clinicalEpisode.updateMany({
    where: { ...episodeMatch, status: "OPEN" },
    data: { status: "CLOSED", closedAt: new Date() },
  });
  const orderMatch = {
    OR: [
      ...(ids.length > 0 ? [{ clinicalEpisodeId: { in: ids } }] : []),
      ...(stayIds.length > 0 ? [{ reservationId: { in: stayIds } }] : []),
    ],
  };
  const live = await prisma.procedureOrder.findMany({
    where: {
      status: { in: ["SCHEDULED", "PROPOSED", "PENDING_PAY"] },
      ...orderMatch,
    },
    select: { id: true, status: true, scheduledAt: true, schedulingMode: true },
  });
  const { end: todayEndExclusive } = bakuDayBounds(todayBakuYmd());
  const { noShowIds, cancelIds } = splitStayCloseProcedureOrders(live, todayEndExclusive);

  let noShowMarked = 0;
  for (const orderId of noShowIds) {
    try {
      await markProcedureNoShow(orderId, SYSTEM_ATTENDANCE_ACTOR);
      noShowMarked += 1;
    } catch {
      // Already transitioned or missing — leave for cancel fallback below.
      cancelIds.push(orderId);
    }
  }

  if (cancelIds.length > 0) {
    await releaseProcedureOccupancy(cancelIds);
    await prisma.procedureOrder.updateMany({
      where: {
        id: { in: cancelIds },
        status: { in: ["SCHEDULED", "PROPOSED", "PENDING_PAY"] },
      },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason },
    });
  }
  const {
    closeUnpaidExtras,
    hardDeleteAbandonedExtraProposals,
  } = await import("@/domain/sanatorium/extras-assign.service");
  const now = new Date();
  for (const episodeId of ids) {
    await hardDeleteAbandonedExtraProposals({
      episodeId,
      createdBefore: now,
    });
  }
  await closeUnpaidExtras(
    {
      OR: [
        ...(ids.length > 0 ? [{ clinicalEpisodeId: { in: ids } }] : []),
        ...(stayIds.length > 0 ? [{ reservationId: { in: stayIds } }] : []),
      ],
    },
    "unpaid_checkout",
  );
  await prisma.labOrder.updateMany({
    where: { status: "ORDERED", ...orderMatch },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason },
  });
  await prisma.visit.updateMany({
    where: {
      status: "IN_PROGRESS",
      OR: [
        ...(ids.length > 0 ? [{ clinicalEpisodeId: { in: ids } }] : []),
        ...(stayIds.length > 0 ? [{ reservationId: { in: stayIds } }] : []),
      ],
    },
    data: { status: "CANCELLED" },
  });

  // LIS v0.4.1 §3.H: archive OPEN unmatched rows for checked-out patients (tenant toggle).
  try {
    const closedEps = await prisma.clinicalEpisode.findMany({
      where: {
        OR: [
          ...(ids.length > 0 ? [{ id: { in: ids } }] : []),
          ...(stayIds.length > 0 ? [{ reservationId: { in: stayIds } }] : []),
        ],
      },
      select: { organizationId: true, patientRefId: true },
    });
    const byOrg = new Map<string, string[]>();
    for (const ep of closedEps) {
      if (!ep.patientRefId) continue;
      const list = byOrg.get(ep.organizationId) ?? [];
      list.push(ep.patientRefId);
      byOrg.set(ep.organizationId, list);
    }
    if (byOrg.size > 0) {
      const { scheduleLisPatientDeparted } = await import(
        "@/domain/lis/lis-unmatched.service"
      );
      for (const [organizationId, patientRefIds] of byOrg) {
        await scheduleLisPatientDeparted(
          organizationId,
          patientRefIds,
          "stay_checkout",
        );
      }
    }
  } catch {
    // Fail-soft: stay close must not fail because of LIS unmatched archive.
  }

  return {
    closed: ids.length,
    cancelled: cancelIds.length,
    cancelledOrderIds: cancelIds,
    noShowMarked,
  };
}

export async function handleGuestCheckedOut(
  event: SatelliteHotelGuestCheckedOutEvent,
) {
  enterRequestTenant(event.organizationId);
  await closeOpenEpisodesForReservation(event.payload.reservationId);
}

/** Stay key check-in writes, plus the legacy HOTEL- ref from before P-codes. */
function episodeMatchForPax(input: {
  reservationId: string;
  paxKey: string;
  globalPersonId?: string;
}) {
  const gpid = input.globalPersonId?.trim() || undefined;
  const resPrefix = input.reservationId.slice(0, 8);
  const expectedRef = `HOTEL-${resPrefix}-${input.paxKey.replace(/\s+/g, "-").slice(0, 16)}`;
  const hotelStayId = resolveHotelStayId({
    reservationId: input.reservationId,
    globalPersonId: gpid,
    paxKey: input.paxKey,
  });
  return {
    hotelStayId,
    or: [
      { hotelStayId },
      ...(gpid
        ? [
            { globalPersonId: gpid },
            { patientRef: { globalPersonId: gpid } },
          ]
        : []),
      { patientRef: { refCode: expectedRef } },
    ],
  };
}

/** Person-level Depart guest — close only that pax episode (ADR hotel-reservation-card-and-party-ops D4/D6). */
export async function handleGuestDeparted(event: SatelliteHotelGuestDepartedEvent) {
  enterRequestTenant(event.organizationId);
  const p = event.payload;
  const gpid = p.globalPersonId ?? event.globalPersonId;
  const match = episodeMatchForPax({
    reservationId: p.reservationId,
    paxKey: p.paxKey,
    globalPersonId: gpid,
  });

  const episodes = await prisma.clinicalEpisode.findMany({
    where: {
      reservationId: p.reservationId,
      status: "OPEN",
      OR: match.or,
    },
    select: { id: true },
  });

  const targetIds = episodes.map((e) => e.id);
  if (targetIds.length === 0) return;
  await closeEpisodes(targetIds, "hotel_guest_departed");
}

export async function handleGuestMoved(event: SatelliteHotelGuestMovedEvent) {
  enterRequestTenant(event.organizationId);
  const p = event.payload;
  const gpid = p.globalPersonId ?? event.globalPersonId;
  const fromMatch = episodeMatchForPax({
    reservationId: p.fromReservationId,
    paxKey: p.paxKey,
    globalPersonId: gpid,
  });
  const toStayId = resolveHotelStayId({
    reservationId: p.toReservationId,
    globalPersonId: gpid,
    paxKey: p.paxKey,
  });

  const nextRoom = p.newRoomNumber?.trim() || undefined;
  await prisma.clinicalEpisode.updateMany({
    where: {
      status: "OPEN",
      reservationId: p.fromReservationId,
      OR: fromMatch.or,
    },
    data: {
      reservationId: p.toReservationId,
      hotelStayId: toStayId,
      // Never clear room on empty payload — only stamp a real new number.
      ...(nextRoom ? { roomNumber: nextRoom } : {}),
    },
  });

  // Also retarget OPEN episodes that already match MDM person on from stay
  if (gpid) {
    await prisma.visit.updateMany({
      where: {
        reservationId: p.fromReservationId,
        status: "IN_PROGRESS",
        patientRef: { globalPersonId: gpid },
      },
      data: {
        reservationId: p.toReservationId,
        ...(nextRoom ? { roomNumber: nextRoom } : {}),
      },
    });
  }
}

export async function handleRoomChanged(event: SatelliteHotelRoomChangedEvent) {
  enterRequestTenant(event.organizationId);
  const p = event.payload;
  const nextRoom = p.newRoomNumber?.trim();
  // Never wipe episode/visit room with empty ROOM_CHANGED; only replace with a real number.
  if (!nextRoom) return;
  await prisma.visit.updateMany({
    where: { reservationId: p.reservationId, status: "IN_PROGRESS" },
    data: { roomNumber: nextRoom },
  });
  // Fan-out room to all OPEN episodes on this reservation (matrix reads episode.roomNumber).
  await prisma.clinicalEpisode.updateMany({
    where: { reservationId: p.reservationId, status: "OPEN" },
    data: { roomNumber: nextRoom },
  });
}

export async function handleStayProductChanged(
  event: SatelliteHotelStayProductChangedEvent,
) {
  enterRequestTenant(event.organizationId);
  const p = event.payload;
  const effective = p.effectiveDate ? new Date(p.effectiveDate) : new Date();
  const roomNumber = p.roomNumber?.trim();
  if (roomNumber) {
    await prisma.clinicalEpisode.updateMany({
      where: { reservationId: p.reservationId, status: "OPEN" },
      data: { roomNumber },
    });
    await prisma.visit.updateMany({
      where: { reservationId: p.reservationId, status: "IN_PROGRESS" },
      data: { roomNumber },
    });
  }
  const gpid = p.globalPersonId ?? event.globalPersonId;
  const personScoped = Boolean(p.paxKey || gpid);
  const hotelStayId = resolveHotelStayId({
    reservationId: p.reservationId,
    globalPersonId: gpid,
    paxKey: p.paxKey,
  });
  const refCode = resolveHotelPatientRefCode({
    reservationId: p.reservationId,
    globalPersonId: gpid,
    paxKey: p.paxKey,
  });

  // Pax-scoped when the hotel names the guest. A date-only amend (no pax) still
  // touches every OPEN episode on the stay.
  const episodeWhere = {
    reservationId: p.reservationId,
    status: "OPEN" as const,
    ...(personScoped
      ? {
          OR: [
            { hotelStayId },
            ...(gpid
              ? [
                  { globalPersonId: gpid },
                  { patientRef: { globalPersonId: gpid } },
                ]
              : []),
            { patientRef: { refCode } },
          ],
        }
      : {}),
  };

  const patientIds = new Set<string>();
  const linked = await prisma.clinicalEpisode.findMany({
    where: episodeWhere,
    select: { patientRefId: true },
  });
  for (const row of linked) {
    if (row.patientRefId) patientIds.add(row.patientRefId);
  }
  if (gpid) {
    const people = await prisma.patientRef.findMany({
      where: { organizationId: event.organizationId, globalPersonId: gpid },
      select: { id: true },
    });
    for (const row of people) patientIds.add(row.id);
  }

  if (p.guestName?.trim()) {
    for (const patientId of patientIds) {
      await renamePatientFromGuestName(patientId, p.guestName);
    }
  }

  if (p.nationality || p.sex || p.birthDate) {
    const { applyStayDemographicsCache } = await import(
      "@/domain/patient/mdm-demographics-cache"
    );
    for (const patientId of patientIds) {
      await applyStayDemographicsCache(patientId, {
        nationality: p.nationality,
        sex: p.sex,
        birthDate: p.birthDate,
      });
    }
  }

  if (p.programCode) {
    await prisma.clinicalEpisode.updateMany({
      where: episodeWhere,
      data: { programCode: p.programCode },
    });
  }

  // Wave B: do NOT cancel SCHEDULED / CHECKED_IN / COMPLETED on package or date change.

  if (!p.programCode && !p.checkInDate && !p.checkOutDate) return;

  let episodes = await prisma.clinicalEpisode.findMany({
    where: episodeWhere,
    include: { programInstance: true },
  });
  if (episodes.length === 0 && p.programCode && personScoped) {
    await openEpisodeFromStay({
      reservationId: p.reservationId,
      guestName: p.guestName ?? "Guest",
      passportNumber: p.reservationId,
      organizationId: event.organizationId,
      globalPersonId: gpid,
      programCode: p.programCode,
      roomNumber: p.roomNumber,
      paxKey: p.paxKey,
      sex: p.sex,
      birthDate: p.birthDate,
    });
    episodes = await prisma.clinicalEpisode.findMany({
      where: episodeWhere,
      include: { programInstance: true },
    });
  }
  if (episodes.length === 0) return;

  const { nightsBetween } = await import("@/lib/program-quota");
  const { recalcProgramQuotas } = await import("@/lib/sanatorium-scheduler.service");

  for (const episode of episodes) {
    const existing = episode.programInstance;
    const programCode = p.programCode ?? episode.programCode;
    const checkIn = p.checkInDate
      ? new Date(p.checkInDate)
      : existing?.startsOn ?? effective;
    const checkOut = p.checkOutDate
      ? new Date(p.checkOutDate)
      : existing?.endsOn ?? effective;
    const nights = nightsBetween(checkIn, checkOut) || 1;

    try {
      if (existing) {
        await recalcProgramQuotas(existing.id, {
          nights,
          programCode: programCode ?? existing.programCode,
          startsOn: checkIn,
          endsOn: checkOut,
          reservationId: p.reservationId,
        });
      } else if (programCode && (await shouldAutoInstantiateProgramOnCheckin())) {
        await instantiateProgramFromTemplate({
          episodeId: episode.id,
          programCode,
          reservationId: p.reservationId,
          startsOn: checkIn,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          nights,
          skipAutoStudies: true,
        });
      }
      if (programCode) {
        const { applyPackageAutoBlocks } = await import(
          "@/domain/sanatorium/package-auto-apply.service"
        );
        await applyPackageAutoBlocks(episode.id, { trigger: "CARE_TEAM", step: "CHECKIN" });
      }
    } catch (e) {
      console.error("stay-product recalc failed", episode.id, e);
    }
  }
}
