"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { PilotBadge } from "../site/pilot-badge";
import { getProductPageCopy } from "../../lib/i18n/product-page-copy";
import { quoteMonthly } from "../../lib/pricing/quote-calculator";
import { applyCatalogPreset, catalogFromSnapshot } from "../../lib/pricing/quote-selection";
import type { PublicPricingResponse } from "../../lib/public-pricing-types";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";
import { siteLocalePath } from "../../lib/site/locale-path";
import { appUrl } from "../../lib/site/site-origins";
import {
  pickSiteLocale,
  type ModulePriceModel,
  type PublicSiteArchitectureEdge,
  type PublicSiteModule,
  type PublicSiteSatellite,
  type SiteCatalogResponse,
  type SiteFaqItem,
} from "../../lib/site/site-catalog-types";
import { getSiteNavCopy } from "../../lib/i18n/site-nav-copy";

const STATUS_RANK: Record<PublicSiteArchitectureEdge["realizationStatus"], number> = {
  live: 3,
  partial: 2,
  planned: 1,
};

function fmtLocaleAmount(n: number, locale: Locale): string {
  const raw = n.toFixed(n % 1 === 0 ? 0 : 2);
  if (locale === "en") return raw;
  return raw.replace(".", ",");
}

function fmtAzn(n: number, locale: Locale): string {
  return fmtLocaleAmount(n, locale);
}

function clampDescription(text: string, max = 110): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).trimEnd()}…`;
}

function capacityUnitLabel(
  unit: string,
  locale: Locale,
): { plural: string; one: string } {
  if (unit === "rooms") {
    if (locale === "ru") return { plural: "номеров", one: "номер" };
    if (locale === "en") return { plural: "rooms", one: "room" };
    return { plural: "otaq", one: "otaq" };
  }
  return { plural: unit, one: unit };
}

function formatModulePriceLabel(
  locale: Locale,
  copy: ReturnType<typeof getProductPageCopy>,
  prof: PublicSiteModule | undefined,
  pricePerMonth: number,
  isPremium: boolean,
): string | null {
  const model = (prof?.priceModel ?? (isPremium ? "fixed" : "fixed")) as ModulePriceModel;
  const price = fmtLocaleAmount(pricePerMonth, locale);

  if (pricePerMonth === 0 && model !== "included") {
    const note = prof?.priceNote?.trim();
    if (!note) return null;
  }

  if (model === "included") return copy.included;
  if (model === "usage") return copy.payPerUse;
  if (model === "one_shot") return copy.oneOff.replace("{price}", price);
  if (model === "take_rate") {
    return copy.takeRate.replace("{rate}", price);
  }
  if (model === "per_person") {
    return copy.perEmployeeMonth.replace("{price}", price);
  }
  if (model === "per_unit") {
    const unit =
      pickSiteLocale(prof?.priceUnit, locale) ||
      (locale === "ru" ? "единицу" : locale === "en" ? "unit" : "vahid");
    return copy.perUnitMonth.replace("{price}", price).replace("{unit}", unit);
  }
  return `${price} ${copy.perMonthShort}`;
}

function shouldRenderModuleCard(
  prof: PublicSiteModule | undefined,
  pricePerMonth: number,
  moduleKey: string,
): boolean {
  const model = prof?.priceModel ?? "fixed";
  if (pricePerMonth === 0 && model !== "included") {
    const note = prof?.priceNote?.trim();
    if (!note) {
      if (typeof console !== "undefined") {
        console.warn(
          `[product-page] skip module card ${moduleKey}: price 0 without priceNote/priceModel`,
        );
      }
      return false;
    }
  }
  return true;
}

function quoteLineLabel(
  line: { kind: string; name?: string; key?: string; id: string },
  copy: ReturnType<typeof getProductPageCopy>,
  pricing: PublicPricingResponse,
  locale: Locale,
  productSatelliteKey: string,
): string {
  if (line.kind === "foundation") return copy.gateLineFoundation;
  if (line.name?.trim()) return line.name.trim();
  if (line.key) {
    const mod = pricing.pricingModules?.find((m) => m.key === line.key);
    if (mod?.name) return mod.name;
  }
  if (line.kind === "capacity") {
    const cap = pricing.industryGroups?.find((g) => g.satelliteKey === productSatelliteKey)?.capacity;
    const unit = cap ? capacityUnitLabel(cap.unit, locale).plural : "unit";
    return copy.capacityOverage.replace("{unit}", unit);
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

function heroSummary(product: PublicSiteSatellite): string {
  return (
    product.summary?.trim() ||
    product.description?.trim() ||
    product.tagline?.trim() ||
    ""
  );
}

function productFaqItems(
  faq: SiteFaqItem[] | undefined,
  locale: Locale,
): Array<{ id: string; question: string; answer: string }> {
  if (!faq?.length) return [];
  return faq
    .map((item, i) => ({
      id: `faq-${i}`,
      question: pickSiteLocale(item.q, locale),
      answer: pickSiteLocale(item.a, locale),
    }))
    .filter((item) => item.question && item.answer);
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

  const defaultPresetBundle = useMemo(() => {
    if (!pricingLive) return null;
    const industrySlugs = catalog.industries
      .filter((ind) => ind.items.some((it) => it.satelliteKey === product.satelliteKey && it.role === "C"))
      .map((ind) => ind.slug);
    for (const slug of industrySlugs) {
      const preset = catalog.industryPresets.find((p) => p.industrySlug === slug && p.isDefault);
      if (preset) return { preset, industrySlug: slug };
    }
    return null;
  }, [catalog.industries, catalog.industryPresets, pricingLive, product.satelliteKey]);

  const catalogQuote = useMemo(() => {
    if (!defaultPresetBundle || !pricingLive) return null;
    const qc = catalogFromSnapshot(pricing);
    let state = applyCatalogPreset(defaultPresetBundle.preset.calcPrefill, qc);
    const scale = defaultPresetBundle.preset.scalePresets[0];
    if (scale?.capacity && Object.keys(scale.capacity).length > 0) {
      state = { ...state, capacity: { ...state.capacity, ...scale.capacity } };
    } else if (capacity) {
      state = {
        ...state,
        capacity: { ...state.capacity, [product.satelliteKey]: capacity.includedInGate + 15 },
      };
    }
    return {
      quote: quoteMonthly(qc, state),
      preset: defaultPresetBundle.preset,
    };
  }, [capacity, defaultPresetBundle, pricing, pricingLive, product.satelliteKey]);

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

  const integrationCards = useMemo(() => {
    const byNeighbor = new Map<
      string,
      {
        neighborKey: string;
        labels: string[];
        status: PublicSiteArchitectureEdge["realizationStatus"];
      }
    >();
    for (const edge of edges) {
      const key = neighborKey(edge);
      const label = edge.label?.trim() || pickSiteLocale(edge.labels, locale);
      if (!label) continue;
      const existing = byNeighbor.get(key);
      if (!existing) {
        byNeighbor.set(key, { neighborKey: key, labels: [label], status: edge.realizationStatus });
        continue;
      }
      if (!existing.labels.includes(label)) existing.labels.push(label);
      if (STATUS_RANK[edge.realizationStatus] > STATUS_RANK[existing.status]) {
        existing.status = edge.realizationStatus;
      }
    }
    return [...byNeighbor.values()];
  }, [edges, locale, product.satelliteKey]);

  const relatedIndustries = useMemo(
    () =>
      catalog.industries.filter((ind) =>
        ind.items.some((it) => it.satelliteKey === product.satelliteKey),
      ),
    [catalog.industries, product.satelliteKey],
  );

  const features = product.features ?? [];
  const summary = heroSummary(product);
  const faqItems = productFaqItems(product.faq, locale);

  const hotelCoreMod = modulesFromPricing.find((m) => m.key === "hotel_core");

  const moduleGroups = useMemo(() => {
    type Row = (typeof modulesFromPricing)[number];
    const groups = new Map<
      string,
      { title: string; sortKey: string; modules: Row[] }
    >();

    for (const mod of modulesFromPricing) {
      const prof = product.modules?.find((m) => m.key === mod.key);
      if (!shouldRenderModuleCard(prof, mod.pricePerMonth, mod.key)) continue;
      const gk = prof?.groupKey?.trim() || "_default";
      const title =
        pickSiteLocale(prof?.groupNames, locale) ||
        prof?.groupName ||
        copy.modulesTitle;
      const existing = groups.get(gk);
      if (existing) existing.modules.push(mod);
      else groups.set(gk, { title, sortKey: gk, modules: [mod] });
    }

    return [...groups.values()].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [copy.modulesTitle, locale, modulesFromPricing, product.modules]);

  const accessSignedLine = useMemo(() => {
    if (!gate || !pricingLive) return null;
    const base = `${copy.accessPricePrefix} ${product.name} — ${fmtAzn(gate.pricePerMonth, locale)} ${copy.perMonthShort}`;
    if (!capacity) return base;
    const units = capacityUnitLabel(capacity.unit, locale);
    const capNote = copy.gateLineProductRooms
      .replace("{included}", String(capacity.includedInGate))
      .replace("{unit}", units.plural)
      .replace("{unitOne}", units.one)
      .replace("{price}", fmtLocaleAmount(capacity.unitAzn, locale));
    return `${base} · ${capNote}`;
  }, [capacity, copy, gate, locale, pricingLive, product.name]);

  const yearlyPct = pricing.yearlyDiscountPercent ?? 20;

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
          <h1 className="m-0 text-3xl font-bold text-[#34495E] md:text-4xl">
            {product.name}
            {product.maturity === "pilot" ? <PilotBadge label={nav.pilot} /> : null}
          </h1>
          {summary ? (
            <p className="mt-3 m-0 text-base text-[#5A6A75]">{summary}</p>
          ) : null}
          {accessSignedLine ? (
            <p className="mt-4 m-0 text-sm font-medium text-[#34495E]">{accessSignedLine}</p>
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
        </div>
        {features.length > 0 ? (
          <div className="rounded-2xl border border-[#D5DADF] bg-white p-5">
            <h2 className="m-0 text-lg font-semibold text-[#34495E]">{copy.featuresTitle}</h2>
            <ul className="mt-4 m-0 list-none space-y-2 p-0">
              {features.map((item) => (
                <li key={item} className="flex gap-2 text-sm text-[#34495E]">
                  <span className="mt-0.5 text-[#1E7A45]" aria-hidden>
                    ✓
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {product.audience?.trim() || relatedIndustries.length > 0 ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.audienceTitle}</h2>
          {product.audience?.trim() ? (
            <p className="mt-3 m-0 text-base text-[#5A6A75]">{product.audience.trim()}</p>
          ) : null}
          {relatedIndustries.length > 0 ? (
            <ul className="mt-4 flex list-none flex-wrap gap-2 p-0">
              {relatedIndustries.map((ind) => (
                <li key={ind.slug}>
                  <Link
                    href={siteLocalePath(locale, `/industries/${ind.slug}`)}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-[#2980B9]/30 bg-[#EBF5FB] px-3 py-1.5 text-sm font-medium text-[#2471A3] no-underline hover:border-[#2980B9]/50"
                  >
                    {ind.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {gate && pricingLive ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.baseAccessTitle}</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
              <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
                {copy.gateLineFoundation}
              </p>
              <p className="mt-2 m-0 text-xl font-bold text-[#34495E]">
                {fmtAzn(pricing.foundationMonthlyAzn, locale)} {copy.perMonthShort}
              </p>
            </div>
            <div className="rounded-2xl border border-[#2980B9]/35 bg-[#EBF5FB] p-4">
              <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
                {copy.gateLineProduct.replace("{name}", product.name)}
              </p>
              <p className="mt-2 m-0 text-xl font-bold text-[#34495E]">
                {fmtAzn(gate.pricePerMonth, locale)} {copy.perMonthShort}
              </p>
              {capacity ? (
                <p className="mt-2 m-0 text-sm text-[#5A6A75]">
                  {copy.gateLineProductRooms
                    .replace("{included}", String(capacity.includedInGate))
                    .replace(
                      "{unit}",
                      capacityUnitLabel(capacity.unit, locale).plural,
                    )
                    .replace(
                      "{unitOne}",
                      capacityUnitLabel(capacity.unit, locale).one,
                    )
                    .replace("{price}", fmtLocaleAmount(capacity.unitAzn, locale))}
                </p>
              ) : null}
            </div>
            {hotelCoreMod ? (
              <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
                <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
                  {copy.gateLineModuleCore}
                </p>
                <p className="mt-2 m-0 text-xl font-bold text-[#34495E]">
                  {fmtAzn(hotelCoreMod.pricePerMonth, locale)} {copy.perMonthShort}
                </p>
              </div>
            ) : null}
          </div>
          <p className="mt-4 m-0 text-sm text-[#5A6A75]">
            {copy.priceCompositionFootnote.replace("{pct}", String(yearlyPct))}
          </p>
        </section>
      ) : null}

      {moduleGroups.some((g) => g.modules.length > 0) ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.modulesTitle}</h2>
          {moduleGroups.map((group, gi) => (
            <details
              key={group.sortKey}
              className="group mt-4 border-b border-[#D5DADF] pb-2"
              open={gi === 0}
            >
              <summary className="cursor-pointer list-none py-2 text-base font-semibold text-[#34495E] [&::-webkit-details-marker]:hidden">
                <span className="flex min-h-[44px] items-center justify-between gap-3">
                  {group.title}
                  <span className="text-sm font-medium text-[#2980B9] group-open:hidden">{copy.expand}</span>
                  <span className="hidden text-sm font-medium text-[#2980B9] group-open:inline">
                    {copy.collapse}
                  </span>
                </span>
              </summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                {group.modules.map((mod) => {
                  const prof = product.modules?.find((m) => m.key === mod.key);
                  const priceLabel = formatModulePriceLabel(
                    locale,
                    copy,
                    prof,
                    mod.pricePerMonth,
                    Boolean(mod.isPremium),
                  );
                  if (!priceLabel) return null;
                  const desc =
                    prof?.contentStatus === "approved" && prof.description?.trim()
                      ? clampDescription(prof.description)
                      : "";
                  const badges: string[] = [];
                  if (prof?.maturity === "pilot") badges.push(copy.modelPilot);
                  if (mod.isPremium) badges.push(copy.modelPremium);
                  const footnote = [prof?.priceNote, ...badges].filter(Boolean).join(" · ");
                  return (
                    <div
                      key={mod.key}
                      className="rounded-2xl border border-[#D5DADF] bg-white p-4"
                    >
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                        <p className="m-0 font-semibold text-[#34495E]">{prof?.name || mod.name}</p>
                        <p className="m-0 shrink-0 text-left font-bold text-[#34495E] sm:text-right">
                          {priceLabel}
                        </p>
                      </div>
                      {desc ? (
                        <p className="mt-1 m-0 line-clamp-2 text-sm text-[#5A6A75]">{desc}</p>
                      ) : null}
                      {footnote ? (
                        <p className="mt-2 m-0 text-xs text-[#5A6A75]">{footnote}</p>
                      ) : null}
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
          <p className="mt-2 m-0 text-sm text-[#5A6A75]">
            {copy.exampleTitle}: {catalogQuote.preset.name}
            {catalogQuote.preset.description ? ` — ${catalogQuote.preset.description}` : ""}
          </p>
          <div className="mt-4 rounded-2xl border border-dashed border-[#D5DADF] bg-white p-5">
            <ul className="m-0 list-none space-y-2 p-0 text-sm text-[#34495E]">
              {catalogQuote.quote.lines.map((line) => (
                <li
                  key={line.id}
                  className="flex justify-between gap-4 border-b border-[#D5DADF]/80 pb-2 last:border-0"
                >
                  <span>{quoteLineLabel(line, copy, pricing, locale, product.satelliteKey)}</span>
                  <span className="font-semibold">{fmtAzn(line.amountAzn, locale)} AZN</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 m-0 flex flex-wrap items-baseline justify-between gap-2 text-base">
              <span className="font-semibold text-[#1E7A45]">{copy.pricingToday}: 0 AZN</span>
              <span className="font-bold text-[#34495E]">
                {copy.pricingAfterTrial}: {fmtAzn(catalogQuote.quote.monthlyTotalAzn, locale)} AZN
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

      {integrationCards.length > 0 ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.integrationsTitle}</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {integrationCards.map((card) => {
              const neighbor = catalog.satellites.find((s) => s.satelliteKey === card.neighborKey);
              if (!neighbor?.publicSlug) return null;
              return (
                <Link
                  key={card.neighborKey}
                  href={siteLocalePath(locale, `/satellites/${neighbor.publicSlug}`)}
                  className="block min-h-[44px] rounded-2xl border border-[#D5DADF] bg-white p-4 no-underline hover:border-[#2980B9]/45"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#34495E]">{neighbor.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusClass(card.status)}`}
                    >
                      {statusLabel(card.status, copy)}
                    </span>
                  </div>
                  <p className="mt-2 m-0 text-sm text-[#5A6A75]">{card.labels.join(" · ")}</p>
                  <p className="mt-2 m-0 text-sm font-semibold text-[#2980B9]">{copy.goToProduct} →</p>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      {faqItems.length > 0 ? (
        <section className="mt-12 max-w-3xl" id="product-faq">
          <h2 className="m-0 text-xl font-semibold text-[#34495E]">
            {copy.faqTitle} — {product.name}
          </h2>
          <ul className="mt-4 m-0 list-none space-y-2 p-0">
            {faqItems.map((item) => (
              <li key={item.id} className="rounded-xl border border-[#D5DADF] bg-white">
                <details className="group">
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#34495E] [&::-webkit-details-marker]:hidden">
                    <span>{item.question}</span>
                    <span
                      className="shrink-0 text-[#5A6A75] transition-transform duration-200 group-open:rotate-180"
                      aria-hidden
                    >
                      ▾
                    </span>
                  </summary>
                  <div className="border-t border-[#D5DADF]/80 px-4 py-3">
                    <p className="m-0 text-sm leading-relaxed text-[#5A6A75]">{item.answer}</p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section
        className="mt-12 rounded-2xl border border-[#D5DADF] bg-[#F7F9FA] px-6 py-8 text-center"
        aria-labelledby="product-final-cta"
      >
        <h2 id="product-final-cta" className="m-0 text-xl font-bold text-[#34495E]">
          {copy.finalCtaHeadline}
        </h2>
        <ProductFinalCta locale={locale} copy={copy} calcHref={calcHref} />
      </section>
    </article>
  );
}

function ProductFinalCta({
  locale,
  copy,
  calcHref,
}: {
  locale: Locale;
  copy: ReturnType<typeof getProductPageCopy>;
  calcHref: string;
}) {
  return (
    <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
      <a
        href={appUrl("/register-org")}
        className={`${PRIMARY_BUTTON_CLASS} w-full justify-center text-sm no-underline sm:w-auto`}
      >
        {copy.ctaTrial}
      </a>
      <Link
        href={siteLocalePath(locale, "/demo")}
        className={`${SECONDARY_BUTTON_CLASS} w-full justify-center border-[#2980B9] text-sm text-[#2980B9] no-underline sm:w-auto`}
      >
        {copy.ctaDemo}
      </Link>
      <Link
        href={calcHref}
        className={`${SECONDARY_BUTTON_CLASS} hidden w-full justify-center border-[#D5DADF] text-sm text-[#34495E] no-underline sm:inline-flex sm:w-auto`}
      >
        {copy.ctaCalc}
      </Link>
    </div>
  );
}