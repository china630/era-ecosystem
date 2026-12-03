/**
 * Clinic re-export of Asia/Baku helpers.
 * Implementation lives in `@era/satellite-kit/time` — ADR docs/adr/asia-baku-clock.md.
 */
export {
  ERA_TIME_ZONE,
  BAKU_TZ,
  bakuDateKey,
  todayBakuYmd,
  bakuDayBounds,
  bakuCivilUtcDate,
  parseBakuDateTime,
  bakuTimeLabel,
  bakuHourMinute,
  addBakuDays,
  bakuDateDisplay,
  bakuDateShort,
  bakuDateTimeLabel,
  bakuDateTimeDisplay,
} from "@era/satellite-kit/time";

import { todayBakuYmd } from "@era/satellite-kit/time";

/** First civil day of the current Asia/Baku month (`YYYY-MM-01`). */
export function monthStartBakuYmd(asOf = new Date()): string {
  return `${todayBakuYmd(asOf).slice(0, 8)}01`;
}

/** Default ops/report period: month start → today (inclusive), Asia/Baku. */
export function defaultReportRangeBaku(asOf = new Date()): { from: string; to: string } {
  return { from: monthStartBakuYmd(asOf), to: todayBakuYmd(asOf) };
}
