"use client";

import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@era/i18n-common";
import { PublicLegalFooter } from "@era/satellite-kit/ui";
import { getLandingMarketingCopy } from "../../lib/i18n/landing-marketing-copy";
import { calcNavLabel } from "../../lib/i18n/calc-copy";
import { fetchPublicPricingSnapshot } from "../../lib/pricing/fetch-public-pricing";
import type { PublicPricingResponse } from "../../lib/public-pricing-types";
import { LandingFaq } from "./landing-faq";
import { LandingHero } from "./landing-hero";
import { LandingPageShell } from "./landing-page-shell";
import type { SiteCatalogResponse } from "../../lib/site/site-catalog-types";
import { LandingBottomCta } from "./landing-bottom-cta";
import { LandingIndustryTiles } from "./landing-industry-tiles";
import { LandingHowItWorks } from "./landing-how-it-works";
import { LandingCoreBenefits } from "./landing-core-benefits";
import { LandingProofPlaceholder } from "./landing-proof-placeholder";
import { LandingPricingValue } from "./landing-pricing-value";

const FAQ_LABELS = {
  az: { navAria: "Hüquqi keçidlər", faq: "FAQ", terms: "Şərtlər", privacy: "Məxfilik", status: "Status" },
  ru: { navAria: "Юридические ссылки", faq: "FAQ", terms: "Условия", privacy: "Конфиденциальность", status: "Статус" },
  en: { navAria: "Legal links", faq: "FAQ", terms: "Terms", privacy: "Privacy", status: "Status" },
} as const;

function gatePriceForHotel(pricing: PublicPricingResponse | null): number | undefined {
  if (!pricing || pricing.unavailable) return undefined;
  const mod = pricing.pricingModules?.find((m) => m.key === "industry_hotel_pms");
  return mod?.pricePerMonth;
}

export function LandingPageView({
  initialLocale,
  hideChrome,
  catalog,
}: {
  initialLocale: Locale;
  hideChrome?: boolean;
  catalog?: SiteCatalogResponse;
}) {
  const [locale] = useState(initialLocale);
  const [pricing, setPricing] = useState<PublicPricingResponse | null>(null);
  const copy = useMemo(() => getLandingMarketingCopy(locale), [locale]);
  const legalLabels = FAQ_LABELS[locale] ?? FAQ_LABELS.az;

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    void fetchPublicPricingSnapshot().then(setPricing);
  }, []);

  const foundationAzn =
    pricing && !pricing.unavailable ? pricing.foundationMonthlyAzn : undefined;
  const hotelGateAzn = gatePriceForHotel(pricing);

  const main = (
    <main id="landing-main" className="bg-[#F7F9FA]">
      {catalog ? (
        <>
          <LandingHero locale={locale} catalog={catalog} />
          <LandingIndustryTiles locale={locale} industries={catalog.industries} />
          <LandingHowItWorks locale={locale} catalog={catalog} />
          <LandingCoreBenefits locale={locale} />
          <LandingProofPlaceholder locale={locale} />
          <LandingPricingValue
            locale={locale}
            foundationAzn={foundationAzn}
            industryGateAzn={hotelGateAzn}
          />
        </>
      ) : (
        <LandingHero locale={locale} />
      )}
      <div className="mx-auto max-w-6xl px-4 py-8 md:py-12">
        <LandingFaq faq={copy.faq} />
      </div>
      <LandingBottomCta copy={copy.bottomCta} calcLabel={calcNavLabel(locale)} locale={locale} />
    </main>
  );

  if (hideChrome) return main;

  return (
    <LandingPageShell>
      {main}
      <footer className="border-t border-[#D5DADF]/80 px-4 py-8">
        <p className="text-center text-[12px] text-[#5A6A75]">
          © {new Date().getFullYear()} {copy.footer}
        </p>
        <PublicLegalFooter
          locale={locale}
          faqHref="/#faq"
          appPrefix="ERA365"
          labels={legalLabels}
        />
      </footer>
    </LandingPageShell>
  );
}