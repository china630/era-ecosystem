import type { Locale } from "@era/i18n-common";
import type { PublicPricingResponse } from "../public-pricing-types";

function fmtAzn(amount: number, locale: Locale): string {
  const formatted = new Intl.NumberFormat(locale === "en" ? "en-US" : locale === "ru" ? "ru-RU" : "az-AZ", {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${formatted} AZN`;
}

const PER_MONTH: Record<Locale, string> = {
  az: "ay",
  ru: "мес",
  en: "mo",
};

/** Marketing one-liner for product/industry index cards (gate access price). */
export function satelliteGateAccessLabel(
  pricing: PublicPricingResponse,
  satelliteKey: string,
  locale: Locale,
): string | null {
  const group = pricing.industryGroups?.find((g) => g.satelliteKey === satelliteKey);
  const gate = group?.gate;
  if (!gate || gate.pricePerMonth <= 0) return null;
  const from =
    locale === "ru" ? "от" : locale === "en" ? "from" : "—";
  return `${from} ${fmtAzn(gate.pricePerMonth, locale)}/${PER_MONTH[locale]}`;
}