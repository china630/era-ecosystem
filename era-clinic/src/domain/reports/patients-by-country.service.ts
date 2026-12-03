import { prisma } from "@/lib/prisma";
import {
  addBakuDays,
  bakuDateKey,
  bakuDayBounds,
  parseBakuDateTime,
  todayBakuYmd,
} from "@era/satellite-kit/time";
import { lookupHotelStayWindow } from "@/lib/hotel-stay-person";
import { defaultReportRangeBaku } from "@/lib/baku-day";

const PAID_EXTRA_STATUSES = ["SCHEDULED", "CHECKED_IN", "COMPLETED", "NO_SHOW"] as const;
const HOTEL_LOOKUP_CONCURRENCY = 8;

export type CountryReportRow = {
  code: string;
  guests: number;
  nights: number;
  extras: number;
};

function lastDayYmd(periodKey: string): string {
  const [ys, ms] = periodKey.split("-");
  const y = Number(ys);
  const m = Number(ms);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ys}-${String(m).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

/**
 * Nights slept inside an inclusive Baku YMD window [`rangeFrom`, `rangeTo`].
 * Checkout day and "today" on an open stay are exclusive (same as month helper).
 */
export function nightsInsideRange(
  openedAt: Date,
  closedAt: Date | null,
  rangeFrom: string,
  rangeToInclusive: string,
): number {
  const rangeEndExclusive = addBakuDays(rangeToInclusive, 1);
  const stayStart = bakuDateKey(openedAt);
  const stayEnd = closedAt ? bakuDateKey(closedAt) : todayBakuYmd();
  const from = stayStart > rangeFrom ? stayStart : rangeFrom;
  const to = stayEnd < rangeEndExclusive ? stayEnd : rangeEndExclusive;
  let nights = 0;
  let day = from;
  while (day < to) {
    nights += 1;
    day = addBakuDays(day, 1);
  }
  return nights;
}

/** Nights slept inside the Baku month. Checkout day and "today" on an open stay are exclusive. */
export function nightsInsideMonth(
  openedAt: Date,
  closedAt: Date | null,
  periodKey: string,
): number {
  return nightsInsideRange(openedAt, closedAt, `${periodKey}-01`, lastDayYmd(periodKey));
}

/**
 * Hotel internal stays return ISO timestamps (`toISOString()`).
 * Night math needs a Baku calendar YMD — accept YMD or ISO, never throw.
 */
export function hotelDateToYmd(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = String(raw).trim();
  if (!t) return null;
  // Plain calendar day from hotel UI / older callers.
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  // Hotel internal API uses Date.toISOString() — convert via Asia/Baku.
  const instant = new Date(t);
  if (Number.isNaN(instant.getTime())) return null;
  return bakuDateKey(instant);
}

/** Prefer hotel check-in/out YMD when present; fail-soft callers pass episode dates instead. */
export function nightsFromStayWindow(
  checkInYmd: string,
  checkOutYmd: string | null,
  periodKeyOrFrom: string,
  rangeToInclusive?: string,
): number {
  const inYmd = hotelDateToYmd(checkInYmd);
  if (!inYmd) {
    throw new Error("Invalid date; use YYYY-MM-DD");
  }
  const outYmd = checkOutYmd ? hotelDateToYmd(checkOutYmd) : null;
  const opened = parseBakuDateTime(inYmd, "12:00");
  const closed = outYmd ? parseBakuDateTime(outYmd, "12:00") : null;
  if (rangeToInclusive) {
    return nightsInsideRange(opened, closed, periodKeyOrFrom, rangeToInclusive);
  }
  return nightsInsideMonth(opened, closed, periodKeyOrFrom);
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results: R[] = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await worker(items[i]!);
    }
  }
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => run());
  await Promise.all(runners);
  return results;
}

export async function patientsByCountryReport(input: {
  organizationId: string;
  origin: "IN_HOUSE" | "WALK_IN";
  /** Inclusive Baku YMD. When both set, wins over periodKey. */
  fromYmd?: string;
  toYmd?: string;
  /** Legacy month key `YYYY-MM` when from/to omitted. */
  periodKey?: string;
}): Promise<{ items: CountryReportRow[]; periodKey: string; from: string; to: string }> {
  const defaults = defaultReportRangeBaku();
  let rangeFrom = input.fromYmd?.trim() || "";
  let rangeTo = input.toYmd?.trim() || "";
  let periodKey = input.periodKey?.trim() || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rangeFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(rangeTo)) {
    if (!/^\d{4}-\d{2}$/.test(periodKey)) {
      periodKey = defaults.from.slice(0, 7);
    }
    rangeFrom = `${periodKey}-01`;
    rangeTo = lastDayYmd(periodKey);
    // Current month: cap at today (ops default), not end-of-month future.
    if (periodKey === defaults.from.slice(0, 7) && rangeTo > defaults.to) {
      rangeTo = defaults.to;
    }
  } else {
    periodKey = rangeFrom.slice(0, 7);
  }
  if (rangeFrom > rangeTo) {
    const swap = rangeFrom;
    rangeFrom = rangeTo;
    rangeTo = swap;
  }

  const from = bakuDayBounds(rangeFrom).start;
  const to = bakuDayBounds(rangeTo).end;
  const episodes = await prisma.clinicalEpisode.findMany({
    where: {
      organizationId: input.organizationId,
      patientOrigin: input.origin,
      openedAt: { lte: to },
      OR: [{ closedAt: null }, { closedAt: { gte: from } }],
      patientRefId: { not: null },
    },
    select: {
      patientRefId: true,
      openedAt: true,
      closedAt: true,
      reservationId: true,
      patientRef: { select: { nationality: true } },
    },
  });

  const hotelWindows = new Map<string, { checkInDate: string; checkOutDate: string } | null>();
  if (input.origin === "IN_HOUSE") {
    const reservationIds = [
      ...new Set(
        episodes
          .map((e) => e.reservationId?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const lookedUp = await mapPool(reservationIds, HOTEL_LOOKUP_CONCURRENCY, async (id) => {
      const window = await lookupHotelStayWindow(id);
      return { id, window };
    });
    for (const row of lookedUp) {
      hotelWindows.set(row.id, row.window);
    }
  }

  const byPatient = new Map<string, { code: string; nights: number }>();
  for (const episode of episodes) {
    const patientId = episode.patientRefId;
    if (!patientId) continue;
    let nights = 0;
    if (input.origin === "IN_HOUSE") {
      const reservationId = episode.reservationId?.trim();
      const hotel = reservationId ? hotelWindows.get(reservationId) : null;
      const hotelIn = hotelDateToYmd(hotel?.checkInDate);
      if (hotelIn) {
        nights = nightsFromStayWindow(
          hotelIn,
          hotelDateToYmd(hotel?.checkOutDate),
          rangeFrom,
          rangeTo,
        );
      } else {
        nights = nightsInsideRange(episode.openedAt, episode.closedAt, rangeFrom, rangeTo);
      }
    }
    const code = episode.patientRef?.nationality?.trim().toUpperCase() || "";
    const prev = byPatient.get(patientId);
    if (!prev) byPatient.set(patientId, { code, nights });
    else prev.nights += nights;
  }

  const patientIds = [...byPatient.keys()];
  const extras = patientIds.length
    ? await prisma.procedureOrder.findMany({
        where: {
          organizationId: input.organizationId,
          patientRefId: { in: patientIds },
          inPackage: false,
          status: { in: [...PAID_EXTRA_STATUSES] },
          scheduledAt: { gte: from, lte: to },
        },
        select: { patientRefId: true, amountNet: true },
      })
    : [];

  const spend = new Map<string, number>();
  for (const row of extras) {
    spend.set(row.patientRefId, (spend.get(row.patientRefId) ?? 0) + Number(row.amountNet));
  }

  const grouped = new Map<string, CountryReportRow>();
  for (const [patientId, info] of byPatient) {
    const row = grouped.get(info.code) ?? {
      code: info.code,
      guests: 0,
      nights: 0,
      extras: 0,
    };
    row.guests += 1;
    row.nights += info.nights;
    row.extras += spend.get(patientId) ?? 0;
    grouped.set(info.code, row);
  }

  const items = [...grouped.values()].sort(
    (a, b) => b.guests - a.guests || a.code.localeCompare(b.code),
  );
  return { items, periodKey, from: rangeFrom, to: rangeTo };
}
