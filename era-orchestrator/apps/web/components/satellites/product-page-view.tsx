"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { ArchitectureMap } from "../site/architecture-map/ArchitectureMap";
import { LandingFaq } from "../landing/landing-faq";
import { LandingBottomCta } from "../landing/landing-bottom-cta";
import { getLandingMarketingCopy } from "../../lib/i18n/landing-marketing-copy";
import { getProductPageCopy } from "../../lib/i18n/product-page-copy";
import { calcNavLabel } from "../../lib/i18n/calc-copy";
import { quoteMonthly } from "../../lib/pricing/quote-calculator";
import { applyPreset, catalogFromSnapshot } from "../../lib/pricing/quote-selection";
import type { PublicPricingResponse } from "../../lib/public-pricing-types";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";
import { siteLocalePath } from "../../lib/site/locale-path";
import { appUrl } from "../../lib/site/site-origins";
import type {
  PublicSiteArchitectureEdge,
  PublicSiteSatellite,
  SiteCatalogResponse,
} from "../../lib/site/site-catalog-types";
import { getSiteNavCopy } from "../../lib/i18n/site-nav-copy";

/** Temporary grouping until `groupKey` exists on module public profiles. */
const HOTEL_MODULE_GROUPS: { title: Record<Locale, string>; keys: string[] }[] = [
  {
    title: { ru: "Стойка и проживание", az: "Resepsiya və qalma", en: "Front desk & stay" },
    keys: ["hotel_core", "hotel_housekeeping", "hotel_service"],
  },
  {
    title: { ru: "Каналы и B2B", az: "Kanallar və B2B", en: "Channels & B2B" },
    keys: ["hotel_distribution", "hotel_agency_portal"],
  },
  {
    title: { ru: "Гость и сервис", az: "Qonaq və xidmət", en: "Guest & service" },
    keys: [
      "hotel_guest_experience",
      "hotel_transfers",
      "hotel_banquets",
      "hotel_spa_scheduling",
    ],
  },
  {
    title: { ru: "Медицина и данные", az: "Tibb və məlumat", en: "Medical & data" },
    keys: ["hotel_medical_sanatorium", "hotel_setup_advanced", "hotel_migration_pro", "hotel_passport_scan"],
  },
];

function fmtAzn(n: number): string {
  return n.toFixed(n % 1 === 0 ? 0 : 2);
}

function quoteLineLabel(
  line: { kind: string; name?: string; key?: string; id: string },
  copy: ReturnType<typeof getProductPageCopy>,
  pricing: PublicPricingResponse,
): string {
  if (line.kind === "foundation") return copy.gateLineFoundation;
  if (line.name?.trim()) return line.name.trim();
  if (line.key) {
    const mod = pricing.pricingModules?.find((m) => m.key === line.key);
    if (mod?.name) return mod.name;
  }
  if (line.kind === "capacity") {
    return line.name ?? (line.id.includes("hotel") ? "Номера сверх лимита" : line.id);
  }
  return line.id.replace(/^module:/, "").replace(/^bundle:/, "");
}

function statusLabel(
  status: PublicSiteArchitectureEdge["realizationStatus"],
  copy: ReturnType<typeof getProductPageCopy>,
): string {
  if (status === "live") return copy.statusLive;
  if (status === "partial") return copy.statusPartial;
  return copy.statusPlanned;
}

function statusClass(status: PublicSiteArchitectureEdge["realizationStatus"]): string {
  if (status === "live") return "bg-[#E8F6EE] text-[#1E7A45]";
  if (status === "partial") return "bg-[#FEF6E4] text-[#8A6A12]";
  return "bg-[#EEF0F2] text-[#5A6A75]";
}

function benefitsForProduct(product: PublicSiteSatellite, copy: ReturnType<typeof getProductPageCopy>): string[] {
  const fromBody = (product.tagline || product.description || "")
    .split(/[.;•\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (fromBody.length >= 2) return fromBody;
  return [...copy.benefitsFallback];
}

export function ProductPageView({
  locale,
  catalog,
  product,
  pricing,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
  product: PublicSiteSatellite;
  pricing: PublicPricingResponse;
}) {
  const copy = getProductPageCopy(locale);
  const nav = getSiteNavCopy(locale);
  const landingCopy = getLandingMarketingCopy(locale);
  const pricingLive = pricing && !pricing.unavailable;

  const industryGroup = pricing.industryGroups?.find(
    (g) => g.satelliteKey === product.satelliteKey,
  );

  const gate = industryGroup?.gate;
  const capacity = industryGroup?.capacity;

  const modulesFromPricing = useMemo(() => {
    if (!pricingLive) return [];
    return (industryGroup?.modules ?? []).filter((m) => m.key !== gate?.key);
  }, [industryGroup, gate?.key, pricingLive]);

  const catalogQuote = useMemo(() => {
    if (!pricingLive || product.satelliteKey !== "industry_hotel_pms") return null;
    const qc = catalogFromSnapshot(pricing);
    const state = applyPreset("hotel_city", qc);
    state.capacity = { ...state.capacity, industry_hotel_pms: 20 };
    return quoteMonthly(qc, state);
  }, [pricing, pricingLive, product.satelliteKey]);

  const calcHref = useMemo(() => {
    return calcWizardHref(locale, { mode: "build", product: product.publicSlug });
  }, [locale, product.publicSlug]);

  const edges = useMemo(() => {
    return catalog.edges.filter(
      (e) => e.fromKey === product.satelliteKey || e.toKey === product.satelliteKey,
    );
  }, [catalog.edges, product.satelliteKey]);

  const neighborKey = (e: PublicSiteArchitectureEdge) =>
    e.fromKey === product.satelliteKey ? e.toKey : e.fromKey;

  const benefits = benefitsForProduct(product, copy);

  const hotelCoreMod = modulesFromPricing.find((m) => m.key === "hotel_core");

  const moduleGroups =
    product.satelliteKey === "industry_hotel_pms"
      ? HOTEL_MODULE_GROUPS.map((g) => ({
          title: g.title[locale] ?? g.title.ru,
          modules: g.keys
            .map((key) => modulesFromPricing.find((m) => m.key === key))
            .filter(Boolean) as typeof modulesFromPricing,
        })).filter((g) => g.modules.length > 0)
      : [
          {
            title: copy.modulesTitle,
            modules: modulesFromPricing,
          },
        ];

  return (
    <article className="pb-12">
      <p className="m-0 text-sm text-[#5A6A75]">
        <Link href={siteLocalePath(locale, "/")} className="text-[#2980B9] no-underline">
          ERA 365
        </Link>
        {" / "}
        <Link href={siteLocalePath(locale, "/satellites")} className="text-[#2980B9] no-underline">
          {nav.solutions}
        </Link>
        {" / "}
        <span>{product.name}</span>
      </p>

      <section className="mt-6 grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-start">
        <div>
          <h1 className="m-0 text-3xl font-bold text-[#34495E] md:text-4xl">{product.name}</h1>
          <p className="mt-3 m-0 text-base text-[#5A6A75]">
            {product.tagline || product.description || copy.minCardHint}
          </p>
          <ul className="mt-5 m-0 list-disc space-y-2 pl-5 text-sm text-[#34495E]">
            {benefits.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          {gate && pricingLive ? (
            <p className="mt-4 m-0 text-sm text-[#5A6A75]">
              {copy.gateLineProduct.replace("{name}", product.name)} — {fmtAzn(gate.pricePerMonth)}{" "}
              {copy.perMonth}
              {capacity
                ? ` · ${copy.gateLineProductRooms
                    .replace("{included}", String(capacity.includedInGate))
                    .replace("{unit}", capacity.unit === "rooms" ? (locale === "ru" ? "номеров" : locale === "en" ? "rooms" : "otaq")
                      : capacity.unit)
                    .replace("{price}", String(capacity.unitAzn))}`
                : ""}
            </p>
          ) : null}
          <div className="mt-6 flex w-full flex-col gap-3 sm:flex-row">
            <a
              href={appUrl("/register-org")}
              className={`${PRIMARY_BUTTON_CLASS} w-full justify-center text-center text-sm no-underline sm:w-auto`}
            >
              {copy.ctaTrial}
            </a>
            <Link
              href={calcHref}
              className={`${SECONDARY_BUTTON_CLASS} w-full justify-center border-[#2980B9] text-center text-sm text-[#2980B9] no-underline sm:w-auto`}
            >
              {copy.ctaCalc}
            </Link>
          </div>
          <p className="mt-2 m-0 text-xs text-[#5A6A75]">{copy.ctaCalcMode}</p>
        </div>
        <div className="w-full max-w-full min-w-0">
          <ArchitectureMap
            catalog={catalog}
            locale={locale}
            variant="product"
            highlightKeys={[product.satelliteKey]}
            hidePrices
          />
        </div>
      </section>

      {gate && pricingLive ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.baseAccessTitle}</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
              <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
                {copy.gateLineFoundation}
              </p>
              <p className="mt-2 m-0 text-xl font-bold text-[#34495E]">
                {fmtAzn(pricing.foundationMonthlyAzn)} {copy.perMonth}
              </p>
            </div>
            <div className="rounded-2xl border border-[#2980B9]/35 bg-[#EBF5FB] p-4">
              <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
                {copy.gateLineProduct.replace("{name}", product.name)}
              </p>
              <p className="mt-2 m-0 text-xl font-bold text-[#34495E]">
                {fmtAzn(gate.pricePerMonth)} {copy.perMonth}
              </p>
              {capacity ? (
                <p className="mt-2 m-0 text-sm text-[#5A6A75]">
                  {copy.gateLineProductRooms
                    .replace("{included}", String(capacity.includedInGate))
                    .replace(
                      "{unit}",
                      capacity.unit === "rooms"
                        ? locale === "ru"
                          ? "номеров"
                          : locale === "en"
                            ? "rooms"
                            : "otaq"
                        : capacity.unit,
                    )
                    .replace("{price}", String(capacity.unitAzn))}
                </p>
              ) : null}
            </div>
            {hotelCoreMod ? (
              <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
                <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
                  {copy.gateLineModuleCore}
                </p>
                <p className="mt-2 m-0 text-xl font-bold text-[#34495E]">
                  {fmtAzn(hotelCoreMod.pricePerMonth)} {copy.perMonth}
                </p>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {modulesFromPricing.length > 0 ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.modulesTitle}</h2>
          {moduleGroups.map((group, gi) => (
            <details key={group.title} className="group mt-4 border-b border-[#D5DADF] pb-2" open={gi === 0}>
              <summary className="cursor-pointer list-none py-2 text-base font-semibold text-[#34495E] [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-3">
                  {group.title}
                  <span className="text-sm font-medium text-[#2980B9] group-open:hidden">{copy.expand}</span>
                  <span className="hidden text-sm font-medium text-[#2980B9] group-open:inline">{copy.collapse}</span>
                </span>
              </summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {group.modules.map((mod) => {
                  const prof = product.modules?.find((m) => m.key === mod.key);
                  return (
                    <div
                      key={mod.key}
                      className="rounded-2xl border border-[#D5DADF] bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="m-0 font-semibold text-[#34495E]">
                          {prof?.name || mod.name}
                        </p>
                        <p className="m-0 shrink-0 font-bold text-[#34495E]">
                          {fmtAzn(mod.pricePerMonth)}
                        </p>
                      </div>
                      {prof?.description ? (
                        <p className="mt-1 m-0 text-sm text-[#5A6A75]">{prof.description}</p>
                      ) : null}
                      <p className="mt-2 m-0 text-xs text-[#5A6A75]">
                        {mod.isPremium ? copy.modelPremium : copy.modelFixed} · {copy.perMonth}
                      </p>
                    </div>
                  );
                })}
              </div>
            </details>
          ))}
        </section>
      ) : null}

      {catalogQuote ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.pricingTitle}</h2>
          <p className="mt-2 m-0 text-sm text-[#5A6A75]">{copy.exampleTitle}: {copy.exampleRooms}</p>
          <div className="mt-4 rounded-2xl border border-dashed border-[#D5DADF] bg-white p-5">
            <ul className="m-0 list-none space-y-2 p-0 text-sm text-[#34495E]">
              {catalogQuote.lines.map((line) => (
                <li key={line.id} className="flex justify-between gap-4 border-b border-[#D5DADF]/80 pb-2 last:border-0">
                  <span>{quoteLineLabel(line, copy, pricing)}</span>
                  <span className="font-semibold">{fmtAzn(line.amountAzn)} AZN</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 m-0 flex flex-wrap items-baseline justify-between gap-2 text-base">
              <span className="font-semibold text-[#1E7A45]">
                {copy.pricingToday}: 0 AZN
              </span>
              <span className="font-bold text-[#34495E]">
                {copy.pricingAfterTrial}: {fmtAzn(catalogQuote.monthlyTotalAzn)} AZN
              </span>
            </p>
          </div>
          <Link
            href={calcHref}
            className="mt-4 inline-block text-sm font-semibold text-[#2980B9] no-underline hover:text-[#2471A3]"
          >
            {copy.ctaCalc} →
          </Link>
        </section>
      ) : null}

      {edges.length > 0 ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.integrationsTitle}</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {edges.map((edge) => {
              const key = neighborKey(edge);
              const neighbor = catalog.satellites.find((s) => s.satelliteKey === key);
              if (!neighbor?.publicSlug) return null;
              return (
                <Link
                  key={`${edge.fromKey}-${edge.toKey}-${edge.kind}`}
                  href={siteLocalePath(locale, `/satellites/${neighbor.publicSlug}`)}
                  className="block rounded-2xl border border-[#D5DADF] bg-white p-4 no-underline hover:border-[#2980B9]/45"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#34495E]">{neighbor.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusClass(edge.realizationStatus)}`}
                    >
                      {statusLabel(edge.realizationStatus, copy)}
                    </span>
                  </div>
                  <p className="mt-2 m-0 text-sm text-[#5A6A75]">{edge.label}</p>
                  <p className="mt-2 m-0 text-sm font-semibold text-[#2980B9]">{copy.goToProduct} →</p>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="mt-12">
        <h2 className="m-0 text-xl font-semibold text-[#34495E]">{copy.mapNeighborsTitle}</h2>
        <div className="mt-4 w-full max-w-full">
          <ArchitectureMap
            catalog={catalog}
            locale={locale}
            variant="product"
            highlightKeys={[
              product.satelliteKey,
              ...edges.map(neighborKey),
            ]}
            hidePrices
          />
        </div>
      </section>

      <ProductSectionFaq locale={locale} landingCopy={landingCopy} productName={product.name} />
      <LandingBottomCta copy={landingCopy.bottomCta} calcLabel={calcNavLabel(locale)} />
    </article>
  );
}

function ProductSectionFaq({
  locale,
  landingCopy,
  productName,
}: {
  locale: Locale;
  landingCopy: ReturnType<typeof getLandingMarketingCopy>;
  productName: string;
}) {
  const copy = getProductPageCopy(locale);
  const faq = {
    ...landingCopy.faq,
    title: `${copy.faqTitle} — ${productName}`,
    items: landingCopy.faq.items.slice(0, 4),
  };
  return (
    <div className="mt-12 max-w-3xl">
      <LandingFaq faq={faq} />
    </div>
  );
}