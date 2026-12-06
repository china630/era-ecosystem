/**
 * FO gate: guest names not ready for assign / check-in (TBA / incomplete party).
 */

import { isDepartedPartyRow } from '@/lib/party-departed-stamp';

const TBA_NAME_RE =
  /^(tba|t\.?\s*b\.?\s*a\.?|to be announced|group\s*holder|qrup|группа|имя\s*позже|ad\s*sonra)/i;

export function isTbaDisplayName(name: string | null | undefined): boolean {
  const n = (name ?? '').trim();
  if (!n) return true;
  return TBA_NAME_RE.test(n);
}

export type PartyGuestSegment = {
  name: string;
  departed: boolean;
  birthDate?: string | null;
  reservationGuestId?: string | null;
  guestId?: string | null;
};

function birthDateKey(input: string | Date | null | undefined): string | null {
  if (!input) return null;
  if (input instanceof Date) return input.toISOString().slice(0, 10);
  return String(input).slice(0, 10) || null;
}

/** Named party members for FO lists (departed kept, marked). */
export function partyGuestSegments(
  guestFullName: string | null | undefined,
  guestId: string | null | undefined,
  guestBirthDate: string | Date | null | undefined,
  pax: Array<{
    id?: string | null;
    guestId?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    birthDate?: string | Date | null;
    departedAt?: string | Date | null;
    guestState?: string | null;
  }>,
): PartyGuestSegment[] {
  if (pax.length === 0) {
    const name = (guestFullName ?? '').trim();
    return name
      ? [
          {
            name,
            departed: false,
            birthDate: birthDateKey(guestBirthDate),
            reservationGuestId: null,
            guestId: guestId ?? null,
          },
        ]
      : [];
  }
  return pax
    .map((row) => ({
      name: [row.firstName, row.lastName].filter(Boolean).join(' ').trim(),
      departed: isDepartedPartyRow(row),
      birthDate: birthDateKey(row.birthDate),
      reservationGuestId: row.id ?? null,
      guestId: row.guestId ?? null,
    }))
    .filter((row) => Boolean(row.name));
}

export function partyGuestLabel(
  guestFullName: string | null | undefined,
  pax: Array<{
    firstName?: string | null;
    lastName?: string | null;
    birthDate?: string | Date | null;
    departedAt?: string | Date | null;
    guestState?: string | null;
  }>,
): string {
  const parts = partyGuestSegments(guestFullName, null, null, pax);
  if (parts.length === 0) return (guestFullName ?? '').trim();
  return parts.map((row) => row.name).join(' / ');
}

export function paxHasRealName(row: {
  firstName?: string | null;
  lastName?: string | null;
}): boolean {
  return Boolean((row.firstName ?? '').trim() || (row.lastName ?? '').trim());
}

export function missingAdultNameCount(input: {
  adults: number;
  pax: Array<{ firstName?: string | null; lastName?: string | null }>;
}): number {
  const named = input.pax.filter(paxHasRealName).length;
  const adults = Math.max(1, input.adults || 1);
  return Math.max(0, adults - named);
}
export function reservationNamesIncomplete(input: {
  guestFullName?: string | null;
  adults: number;
  pax: Array<{ firstName?: string | null; lastName?: string | null; isPrimary?: boolean }>;
}): boolean {
  if (isTbaDisplayName(input.guestFullName)) return true;
  const named = input.pax.filter(paxHasRealName).length;
  const adults = Math.max(1, input.adults || 1);
  return named < adults;
}
