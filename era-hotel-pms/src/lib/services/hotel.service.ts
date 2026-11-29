import { prisma } from '@/lib/prisma';
import { requestOrganizationId } from '@/lib/request-organization';

export interface HotelProfileInput {
  name: string;
  currency?: string;
  timezone?: string;
  propertyCode?: string;
  roomCapacity?: number;
  bedCapacity?: number | null;
  printName?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
}

export async function getHotelProfile() {
  const organizationId = requestOrganizationId();
  return prisma.hotelProfile.findFirst({
    where: { organizationId },
    orderBy: { createdAt: 'asc' },
  });
}

/** Policies, letterhead, and the report pack all hang off this row. Create it when missing. */
export async function ensureHotelProfile() {
  const organizationId = requestOrganizationId();
  const existing = await prisma.hotelProfile.findFirst({
    where: { organizationId },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return existing;
  // SHARED-safe: never stamp Nafta deployment HOTEL_PROPERTY_* onto a new org.
  const roomCapacity = await prisma.room.count({
    where: { organizationId, deleted: false, disabled: false },
  });
  return prisma.hotelProfile.create({
    data: {
      name: 'Hotel',
      propertyCode: 'ERA-HOTEL-001',
      organizationId,
      roomCapacity,
    },
  });
}

export async function upsertHotelProfile(input: HotelProfileInput) {
  const organizationId = requestOrganizationId();
  const existing = await prisma.hotelProfile.findFirst({
    where: { organizationId },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) {
    return prisma.hotelProfile.update({
      where: { id: existing.id },
      data: {
        ...input,
        ...(existing.organizationId === 'unbound' || existing.organizationId === 'nafta-sanatorium-org'
          ? { organizationId }
          : {}),
      },
    });
  }
  // Without a profile, reports use this org's active room count; keep both on first save.
  const roomCapacity =
    input.roomCapacity ??
    (await prisma.room.count({
      where: { organizationId, deleted: false, disabled: false },
    }));
  return prisma.hotelProfile.create({
    data: {
      ...input,
      propertyCode: input.propertyCode ?? 'ERA-HOTEL-001',
      roomCapacity,
      organizationId,
    },
  });
}

export async function getPropertyCode(): Promise<string> {
  const profile = await getHotelProfile();
  return profile?.propertyCode ?? process.env.HOTEL_PROPERTY_CODE ?? 'ERA-HOTEL-001';
}
