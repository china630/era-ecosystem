import type { Locale } from "@era/i18n-common";
import type { PublicPricingResponse } from "../public-pricing-types";
import { quoteMonthly } from "../pricing/quote-calculator";
import { applyCatalogPreset, catalogFromSnapshot } from "../pricing/quote-selection";
import type { PublicSiteIndustry, PublicSiteIndustryPreset, SiteCatalogResponse } from "./site-catalog-types";

function fmtAmount(n: number, locale: Locale): string {
  const raw = n.toFixed(n % 1 === 0 ? 0 : 2);
  if (locale === "en") return raw;
  return raw.replace(".", ",");
}

export function defaultPresetForIndustry(
  catalog: SiteCatalogResponse,
  industrySlug: string,
): PublicSiteIndustryPreset | null {
  return (
    catalog.industryPresets.find((p) => p.industrySlug === industrySlug && p.isDefault) ??
    catalog.industryPresets.find((p) => p.industrySlug === industrySlug) ??
    null
  );
}

export function quoteForIndustryPreset(
  pricing: PublicPricingResponse,
  preset: PublicSiteIndustryPreset,
  defaultSatelliteKey?: string,
) {
  if (pricing.unavailable) return null;
  const qc = catalogFromSnapshot(pricing);
  let state = applyCatalogPreset(preset.calcPrefill, qc);
  const scale = preset.scalePresets[0];
  if (scale?.capacity && Object.keys(scale.capacity).length > 0) {
    state = { ...state, capacity: { ...state.capacity, ...scale.capacity } };
  } else if (defaultSatelliteKey) {
    const group = pricing.industryGroups?.find((g) => g.satelliteKey === defaultSatelliteKey);
    const cap = group?.capacity;
    if (cap) {
      state = {
        ...state,
        capacity: { ...state.capacity, [defaultSatelliteKey]: cap.includedInGate + 15 },
      };
    }
  }
  return { quote: quoteMonthly(qc, state), preset };
}

export function industryAccessFromLabel(
  pricing: PublicPricingResponse,
  industry: PublicSiteIndustry,
  catalog: SiteCatalogResponse,
  locale: Locale,
  unitLabel: string,
): string | null {
  if (industry.maturity === "in_development" || pricing.unavailable) return null;
  const preset = defaultPresetForIndustry(catalog, industry.slug);
  const coreKey =
    industry.items.find((it) => it.role === "C")?.satelliteKey ??
    industry.items[0]?.satelliteKey;
  if (preset) {
    const bundle = quoteForIndustryPreset(pricing, preset, coreKey ?? undefined);
    if (bundle) {
      return fmtAmount(bundle.quote.monthlyTotalAzn, locale);
    }
  }
  const foundation = pricing.foundationMonthlyAzn ?? 29;
  let min = foundation;
  if (coreKey) {
    const gate = pricing.industryGroups?.find((g) => g.satelliteKey === coreKey)?.gate;
    if (gate) min += gate.pricePerMonth;
  }
  return fmtAmount(min, locale);
}