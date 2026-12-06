import {
  agencyAuthCookieName,
  enterSatelliteTenant,
  verifyAgencySession,
  type AgencySessionPayload,
} from '@era/satellite-kit';
import { cookies, headers } from 'next/headers';
import { nestHttpFrame } from '@/lib/nest-http-context';
import { requireHotelModule } from '@/lib/hotel-module-gate';

export type AgencyRequestReaders = {
  cookies: { get(name: string): { value: string } | undefined };
  headers: { get(name: string): string | null };
};

/** Express cookie header + header getter. Nest handlers pass this; pages omit it. */
export function agencyReadersFromHeaderMap(input: {
  cookieHeader: string | null | undefined;
  getHeader: (name: string) => string | null;
}): AgencyRequestReaders {
  return {
    cookies: {
      get(name: string) {
        const raw = input.cookieHeader ?? '';
        for (const part of raw.split(';')) {
          const eq = part.indexOf('=');
          if (eq <= 0) continue;
          if (part.slice(0, eq).trim() === name) {
            return { value: decodeURIComponent(part.slice(eq + 1).trim()) };
          }
        }
        return undefined;
      },
    },
    headers: { get: (name) => input.getHeader(name) },
  };
}

export async function getAgencySession(explicit?: AgencyRequestReaders): Promise<AgencySessionPayload> {
  let jar: { get(name: string): { value: string } | undefined };
  let hdrs: { get(name: string): string | null };
  if (explicit) {
    jar = explicit.cookies;
    hdrs = explicit.headers;
  } else {
    try {
      jar = await cookies();
      hdrs = await headers();
    } catch {
      const frame = nestHttpFrame();
      if (!frame) throw Object.assign(new Error('Agency session required'), { status: 401 });
      jar = frame.cookies;
      hdrs = frame.headers;
    }
  }
  const cookieToken = jar.get(agencyAuthCookieName())?.value;
  const auth = hdrs.get('authorization');
  const bearer =
    auth?.startsWith('Bearer ') ? auth.slice(7).trim() : undefined;
  const token = bearer || cookieToken;
  if (!token) {
    throw Object.assign(new Error('Agency session required'), { status: 401 });
  }
  try {
    return await verifyAgencySession(token);
  } catch {
    throw Object.assign(new Error('Invalid agency session'), { status: 401 });
  }
}

/** Agency session with its org entered and `hotel_agency_portal` checked for that org. */
export async function requireAgencyPortalSession(
  explicit?: AgencyRequestReaders,
): Promise<AgencySessionPayload> {
  const session = await getAgencySession(explicit);
  enterSatelliteTenant({ organizationId: session.organizationId });
  await requireHotelModule('hotel_agency_portal', session.organizationId);
  return session;
}
