import { addBakuDays } from "@/lib/baku-day";

/** Max stay plus one day before check-in and one after checkout. */
export const STAY_DAY_SLOTS = 23;

const MONTH_NAMES: Record<"az" | "en" | "ru", string[]> = {
  az: [
    "Yanvar",
    "Fevral",
    "Mart",
    "Aprel",
    "May",
    "İyun",
    "İyul",
    "Avqust",
    "Sentyabr",
    "Oktyabr",
    "Noyabr",
    "Dekabr",
  ],
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
  ru: [
    "Январь",
    "Февраль",
    "Март",
    "Апрель",
    "Май",
    "Июнь",
    "Июль",
    "Август",
    "Сентябрь",
    "Октябрь",
    "Ноябрь",
    "Декабрь",
  ],
};

export function stayMonthTitle(ymd: string, locale: string): string {
  const month = Number(ymd.slice(5, 7));
  if (!Number.isFinite(month) || month < 1 || month > 12) return ymd.slice(0, 7);
  const lang = locale.startsWith("ru") ? "ru" : locale.startsWith("en") ? "en" : "az";
  return MONTH_NAMES[lang][month - 1]!;
}

/** Short weekday under stay day numbers (Asia/Baku civil calendar). */
const WEEKDAY_SHORT: Record<"az" | "en" | "ru", string[]> = {
  // Sun … Sat — index matches Intl en-US short weekday below.
  az: ["B.", "B.e", "Ç.a", "Ç.", "C.a", "C.", "Ş."],
  en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  ru: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"],
};

const EN_WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function bakuNoonUtc(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1, 8));
}

export function isBakuSundayYmd(ymd: string): boolean {
  return (
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Baku", weekday: "short" }).format(
      bakuNoonUtc(ymd),
    ) === "Sun"
  );
}

export function stayWeekdayShort(ymd: string, locale: string): string {
  const lang = locale.startsWith("ru") ? "ru" : locale.startsWith("en") ? "en" : "az";
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Baku",
    weekday: "short",
  }).format(bakuNoonUtc(ymd));
  const idx = EN_WEEKDAY_INDEX[short];
  if (idx == null) return short;
  return WEEKDAY_SHORT[lang][idx]!;
}

/** Check-in−1 … checkout+1 (shared with procedure-load heat). */
export function stayWindowDays(plan: {
  days: string[];
  checkoutYmd?: string | null;
}): string[] {
  if (plan.days.length === 0) return [];
  const checkIn = plan.days[0]!;
  const checkout = plan.checkoutYmd ?? plan.days[plan.days.length - 1]!;
  const days: string[] = [];
  for (
    let ymd = addBakuDays(checkIn, -1);
    ymd <= addBakuDays(checkout, 1) && days.length < 62;
    ymd = addBakuDays(ymd, 1)
  ) {
    days.push(ymd);
  }
  return days;
}

export function stayMonthSpans(days: string[]): Array<{ ymd: string; span: number }> {
  const monthSpans: Array<{ ymd: string; span: number }> = [];
  for (const ymd of days) {
    const prev = monthSpans[monthSpans.length - 1];
    if (prev && prev.ymd.slice(0, 7) === ymd.slice(0, 7)) prev.span += 1;
    else monthSpans.push({ ymd, span: 1 });
  }
  return monthSpans;
}
