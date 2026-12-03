import { todayBakuYmd } from '@era/satellite-kit/time';

export type ClinicCapacitySummary = {
  bookingAllowed: boolean;
  riskLevel: 'ok' | 'warning' | 'critical' | string;
  guestEquivalent: number;
  remainingPct?: number;
  remainingSlots?: number;
  totalSlots?: number;
  occupiedSlots?: number;
  warnPct?: number;
  criticalPct?: number;
  guestEqMode?: 'off' | 'warn' | 'block' | string;
  riskDriver?: 'slots' | 'guestEq' | 'both' | 'none' | string;
  from?: string;
  to?: string;
  message?: string;
};

export async function fetchClinicCapacitySummary(
  organizationId: string,
  refDate = new Date(),
): Promise<ClinicCapacitySummary | null> {
  const base = (process.env.CLINIC_URL ?? process.env.ERA_CLINIC_URL ?? '').replace(
    /\/$/,
    '',
  );
  const secret = process.env.CLINIC_BRIDGE_SECRET;
  if (!base || !secret) return null;
  try {
    const qs = `date=${encodeURIComponent(todayBakuYmd(refDate))}`;
    const res = await fetch(`${base}/api/capacity/summary?${qs}`, {
      headers: {
        'x-clinic-bridge-secret': secret,
        'x-era-organization-id': organizationId,
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as ClinicCapacitySummary;
    return raw;
  } catch {
    return null;
  }
}

export async function assertSanatoriumBookingAllowed(
  organizationId: string,
  refDate = new Date(),
): Promise<void> {
  const cap = await fetchClinicCapacitySummary(organizationId, refDate);
  if (cap && !cap.bookingAllowed) {
    const detail =
      cap.message ??
      (cap.riskDriver === 'guestEq'
        ? `Clinic capacity critical (~${cap.guestEquivalent} guest-equiv/week; slots ${cap.remainingPct ?? '?'}% remaining)`
        : `Clinic capacity critical (${cap.remainingPct ?? '?'}% slots left)`);
    throw new Error(detail);
  }
}
