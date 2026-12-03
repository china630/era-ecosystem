import type { Locale } from "@era/i18n-common";
import type { CalcState } from "../pricing/quote-calculator";
import { serializeCalcState } from "../pricing/quote-selection";
import { calcWizardHref } from "./calc-wizard-href";
import type { CalcPrefillJson, PublicSiteIndustry } from "./site-catalog-types";

function calcQueryFromPrefill(prefill: CalcPrefillJson | null): string | null {
  if (!prefill || typeof prefill !== "object") return null;
  const moduleKeys = Array.isArray(prefill.moduleKeys) ? prefill.moduleKeys.filter(Boolean) : [];
  if (moduleKeys.length === 0) return null;
  const payload: Record<string, unknown> = { moduleKeys };
  if (prefill.capacity && typeof prefill.capacity === "object") {
    payload.capacity = prefill.capacity;
  }
  if (typeof prefill.foundation === "boolean") {
    payload.foundation = prefill.foundation;
  }
  return serializeCalcState(payload as CalcState);
}

/** Locale calculator build mode (`/calc` legacy URL redirects server-side). */
export function calcPublicHref(query?: string | null, locale: Locale = "az"): string {
  return calcWizardHref(locale, { mode: "build", ...(query ? { q: query } : {}) });
}

/** Marketing entry: wizard pick mode for industry (+ optional `?q=` from calcPrefill). */
export function calcHrefForIndustry(
  locale: Locale,
  industry: Pick<PublicSiteIndustry, "slug" | "calcPrefill">,
): string {
  const q = calcQueryFromPrefill(industry.calcPrefill);
  return calcWizardHref(locale, {
    mode: "pick",
    industry: industry.slug,
    ...(q ? { q } : {}),
  });
}
