"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { PilotBadge } from "../site/pilot-badge";
import { getIndustryPageCopy } from "../../lib/i18n/industry-page-copy";
import { getProductPageCopy } from "../../lib/i18n/product-page-copy";
import { getSiteNavCopy } from "../../lib/i18n/site-nav-copy";
import type { PublicPricingResponse } from "../../lib/public-pricing-types";
import { calcHrefForIndustry } from "../../lib/site/calc-href-for-industry";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";
import {
  defaultPresetForIndustry,
  quoteForIndustryPreset,
} from "../../lib/site/industry-quote";
import {
  groupForIndustry,
  pickIndustryStrings,
  similarIndustries,
} from "../../lib/site/industry-catalog-helpers";
import { siteLocalePath } from "../../lib/site/locale-path";
import { appUrl } from "../../lib/site/site-origins";
import {
  pickSiteLocale,
  type ModulePriceModel,
  type PublicSiteIndustry,
  type PublicSiteIndustryPreset,
  type PublicSiteModule,
  type SiteCatalogResponse,
  type SiteFaqItem,
} from "../../lib/site/site-catalog-types";
import { siteProductIcon } from "../../lib/site/site-product-icons";
import { IndustryArchitectureSection } from "./industry-architecture-section";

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

function formatModulePriceLabel(
  locale: Locale,
  copy: ReturnType<typeof getProductPageCopy>,
  prof: PublicSiteModule | undefined,
  pricePerMonth: number,
  isPremium: boolean,
): string | null {
  const model = (prof?.priceModel ?? "fixed") as ModulePriceModel;
  const price = fmtLocaleAmount(pricePerMonth, locale);
  if (pricePerMonth === 0 && model !== "included") {
    const note = prof?.priceNote?.trim();
    if (!note) return null;
  }
  if (model === "included") return copy.included;
  if (model === "usage") return copy.payPerUse;
  if (model === "one_shot") return copy.oneOff.replace("{price}", price);
  if (model === "take_rate") return copy.takeRate.replace("{rate}", price);
  if (model === "per_person") return copy.perEmployeeMonth.replace("{price}", price);
  if (model === "per_unit") {
    const unit =
      pickSiteLocale(prof?.priceUnit, locale) ||
      (locale === "ru" ? "единицу" : locale === "en" ? "unit" : "vahid");
    return copy.perUnitMonth.replace("{price}", price).replace("{unit}", unit);
  }
  return `${price} ${copy.perMonthShort}`;
}

function industryFaqItems(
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

function SoonBadge({ label }: { label: string }) {
  return (
    <span className="ml-1.5 inline-flex rounded-full border border-[#D5DADF] bg-[#EEF0F2] px-2 py-0.5 text-[10px] font-medium text-[#5A6A75]">
      {label}
    </span>
  );
}

export function IndustryPageView({
  locale,
  catalog,
  industry,
  pricing,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
  industry: PublicSiteIndustry;
  pricing: PublicPricingResponse;
}) {
  const copy = getIndustryPageCopy(locale);
  const productCopy = getProductPageCopy(locale);
  const nav = getSiteNavCopy(locale);
  const pricingLive = pricing && !pricing.unavailable;
  const isSoon = industry.maturity === "in_development";

  const group = groupForIndustry(catalog, industry);
  const summary =
    industry.summary?.trim() || industry.description?.trim() || "";
  const pains = pickIndustryStrings(industry.pains, locale);
  const solutions = pickIndustryStrings(industry.solutions, locale);

  const coreItems = useMemo(
    () => [...industry.items].filter((it) => it.role === "C").sort((a, b) => a.sortOrder - b.sortOrder),
    [industry.items],
  );
  const otherItems = useMemo(
    () =>
      [...industry.items]
        .filter((it) => it.role !== "C")
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [industry.items],
  );

  const presets = useMemo(
    () =>
      [...(catalog.industryPresets ?? [])]
        .filter((p) => p.industrySlug === industry.slug)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [catalog.industryPresets, industry.slug],
  );

  const defaultPreset = defaultPresetForIndustry(catalog, industry.slug);
  const coreSatelliteKey = coreItems[0]?.satelliteKey;
  const catalogQuote = useMemo(() => {
    if (!defaultPreset || !pricingLive || isSoon) return null;
    return quoteForIndustryPreset(pricing, defaultPreset, coreSatelliteKey);
  }, [coreSatelliteKey, defaultPreset, isSoon, pricing, pricingLive]);

  const calcPickHref = calcWizardHref(locale, { mode: "pick", industry: industry.slug });
  const calcHref = calcHrefForIndustry(locale, industry);
  const demoHref = siteLocalePath(
    locale,
    `/demo${isSoon ? `?industry=${encodeURIComponent(industry.slug)}` : ""}`,
  );

  const servedNow = pickSiteLocale(industry.servedNow, locale);
  const faqItems = industryFaqItems(industry.faq, locale);
  const peers = similarIndustries(catalog, industry);

  const solutionLinks = useMemo(() => {
    const cores = coreItems.filter((it) => it.publicSlug);
    return solutions.map((text, i) => ({
      text,
      item: cores[i % Math.max(cores.length, 1)] ?? cores[0] ?? null,
    }));
  }, [coreItems, solutions]);

  return (
    <article className="pb-12">
      <p className="m-0 text-sm text-[#5A6A75]">
        <Link href={siteLocalePath(locale, "/")} className="text-[#2980B9] no-underline">
          {copy.breadcrumbHome}
        </Link>
        {" / "}
        <Link href={siteLocalePath(locale, "/industries")} className="text-[#2980B9] no-underline">
          {copy.breadcrumbIndustries}
        </Link>
        {group ? (
          <>
            {" / "}
            <span>{group.name}</span>
          </>
        ) : null}
        {" / "}
        <span>{industry.name}</span>
      </p>

      <section className="mt-6">
        <h1 className="m-0 text-3xl font-bold text-[#34495E] md:text-4xl">
          {industry.name}
          {industry.maturity === "pilot" ? <PilotBadge label={nav.pilot} /> : null}
          {isSoon ? <SoonBadge label={copy.statusSoon} /> : null}
        </h1>
        {summary ? <p className="mt-3 m-0 max-w-3xl text-base text-[#5A6A75]">{summary}</p> : null}
        <div className="mt-6 flex flex-wrap gap-3">
          {!isSoon ? (
            <Link href={calcPickHref} className={`${PRIMARY_BUTTON_CLASS} text-sm no-underline`}>
              {copy.ctaPickCalc}
            </Link>
          ) : null}
          <Link
            href={demoHref}
            className={`${isSoon ? PRIMARY_BUTTON_CLASS : SECONDARY_BUTTON_CLASS} text-sm no-underline`}
          >
            {isSoon ? copy.servedNowCta : copy.ctaDemo}
          </Link>
        </div>
      </section>

      {isSoon && (servedNow || coreItems.length > 0) ? (
        <section className="mt-12 rounded-2xl border border-[#D5DADF] bg-[#F7F9FA] p-6">
          <h2 className="m-0 text-xl font-bold text-[#34495E]">{copy.servedNowTitle}</h2>
          {servedNow ? <p className="mt-3 m-0 text-sm text-[#5A6A75]">{servedNow}</p> : null}
          <ul className="mt-4 m-0 flex list-none flex-wrap gap-2 p-0">
            {coreItems.map((item) =>
              item.publicSlug ? (
                <li key={`${item.satelliteKey}-${item.moduleKey ?? ""}`}>
                  <Link
                    href={siteLocalePath(locale, `/satellites/${item.publicSlug}`)}
                    className="inline-flex min-h-[44px] items-center rounded-full border border-[#2980B9]/30 bg-white px-3 py-1.5 text-sm font-medium text-[#2471A3] no-underline"
                  >
                    {item.name}
                  </Link>
                </li>
              ) : null,
            )}
          </ul>
        </section>
      ) : null}

      {pains.length > 0 ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.painsTitle}</h2>
          <ul className="mt-5 m-0 grid list-none gap-3 p-0 md:grid-cols-3">
            {pains.map((pain) => (
              <li
                key={pain}
                className="rounded-2xl border border-[#D5DADF] bg-white p-4 text-sm text-[#34495E]"
              >
                {pain}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {solutions.length > 0 ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.solutionsTitle}</h2>
          <ul className="mt-5 m-0 grid list-none gap-3 p-0 md:grid-cols-3">
            {solutionLinks.map(({ text, item }) => (
              <li
                key={text}
                className="flex flex-col rounded-2xl border border-[#D5DADF] bg-white p-4"
              >
                <p className="m-0 flex-1 text-sm text-[#34495E]">{text}</p>
                {item?.publicSlug ? (
                  <Link
                    href={siteLocalePath(locale, `/satellites/${item.publicSlug}`)}
                    className="mt-3 text-sm font-semibold text-[#2980B9] no-underline hover:text-[#2471A3]"
                  >
                    {copy.goToProduct}: {item.name}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!isSoon ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">
            {copy.productsTitle} — {industry.name}
          </h2>
          <div className="mt-5 space-y-3">
            {coreItems.map((item) => (
              <IndustryProductRow
                key={`${item.satelliteKey}-${item.moduleKey ?? "core"}`}
                locale={locale}
                catalog={catalog}
                pricing={pricing}
                item={item}
                productCopy={productCopy}
                large
                roleLabel={copy.roleCore}
              />
            ))}
            {otherItems.map((item) => (
              <IndustryProductRow
                key={`${item.satelliteKey}-${item.moduleKey ?? "x"}`}
                locale={locale}
                catalog={catalog}
                pricing={pricing}
                item={item}
                productCopy={productCopy}
                large={false}
                roleLabel={copy.roleOptional}
              />
            ))}
          </div>
        </section>
      ) : null}

      {presets.length > 0 ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{copy.businessTypesTitle}</h2>
          <IndustryPresetsGrid
            locale={locale}
            industry={industry}
            presets={presets}
            copy={copy}
          />
        </section>
      ) : null}

      {!isSoon && catalogQuote ? (
        <section className="mt-12">
          <h2 className="m-0 text-2xl font-bold text-[#34495E]">{productCopy.pricingTitle}</h2>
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
                  <span>{line.name?.trim() || line.id.replace(/^module:/, "")}</span>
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
            className="mt-4 inline-block text-sm font-semibold text-[#2980B9] no-underline"
          >
            {copy.ctaPickCalc} →
          </Link>
        </section>
      ) : null}

      {faqItems.length > 0 ? (
        <section className="mt-12 max-w-3xl">
          <h2 className="m-0 text-xl font-semibold text-[#34495E]">
            {copy.faqTitle} — {industry.name}
          </h2>
          <ul className="mt-4 m-0 list-none space-y-2 p-0">
            {faqItems.map((item) => (
              <li key={item.id} className="rounded-xl border border-[#D5DADF] bg-white">
                <details className="group">
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#34495E] [&::-webkit-details-marker]:hidden">
                    <span>{item.question}</span>
                    <span className="shrink-0 text-[#5A6A75] group-open:rotate-180" aria-hidden>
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

      {!isSoon ? (
        <IndustryArchitectureSection locale={locale} catalog={catalog} industry={industry} />
      ) : null}

      {peers.length > 0 ? (
        <section className="mt-12">
          <h2 className="m-0 text-xl font-bold text-[#34495E]">{copy.similarTitle}</h2>
          <ul className="mt-4 m-0 flex list-none flex-wrap gap-2 p-0">
            {peers.map((peer) => (
              <li key={peer.slug}>
                <Link
                  href={siteLocalePath(locale, `/industries/${peer.slug}`)}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-[#D5DADF] bg-white px-3 py-1.5 text-sm font-medium text-[#34495E] no-underline hover:border-[#2980B9]/45"
                >
                  {peer.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-12 rounded-2xl border border-[#D5DADF] bg-[#F7F9FA] px-6 py-8 text-center">
        <h2 className="m-0 text-xl font-bold text-[#34495E]">{copy.finalCtaHeadline}</h2>
        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a href={appUrl("/register-org")} className={`${PRIMARY_BUTTON_CLASS} text-sm no-underline`}>
            {copy.ctaTrial}
          </a>
          <Link href={demoHref} className={`${SECONDARY_BUTTON_CLASS} text-sm no-underline`}>
            {copy.ctaDemo}
          </Link>
          {!isSoon ? (
            <Link href={calcPickHref} className={`${SECONDARY_BUTTON_CLASS} text-sm no-underline`}>
              {copy.ctaPickCalc}
            </Link>
          ) : null}
        </div>
      </section>
    </article>
  );
}

function IndustryProductRow({
  locale,
  catalog,
  pricing,
  item,
  productCopy,
  large,
  roleLabel,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
  pricing: PublicPricingResponse;
  item: PublicSiteIndustry["items"][number];
  productCopy: ReturnType<typeof getProductPageCopy>;
  large: boolean;
  roleLabel: string;
}) {
  const sat = catalog.satellites.find((s) => s.satelliteKey === item.satelliteKey);
  const summary =
    sat?.summary?.trim() || sat?.tagline?.trim() || sat?.description?.trim() || "";
  const Icon = siteProductIcon(item.publicSlug ?? item.satelliteKey);
  const group = pricing.industryGroups?.find((g) => g.satelliteKey === item.satelliteKey);
  const gate = group?.gate;
  const modPricing =
    item.moduleKey && group
      ? group.modules.find((m) => m.key === item.moduleKey)
      : item.moduleKey
        ? pricing.pricingModules?.find((m) => m.key === item.moduleKey)
        : null;
  const prof = item.moduleKey
    ? sat?.modules?.find((m) => m.key === item.moduleKey)
    : undefined;
  const priceLabel = item.moduleKey
    ? modPricing
      ? formatModulePriceLabel(
          locale,
          productCopy,
          prof,
          modPricing.pricePerMonth,
          Boolean(modPricing.isPremium),
        )
      : null
    : gate && gate.pricePerMonth > 0
      ? `${fmtAzn(gate.pricePerMonth, locale)} ${productCopy.perMonthShort}`
      : null;

  const body = (
    <>
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-[#EBF5FB] text-[#2980B9] ${
          large ? "h-11 w-11" : "h-9 w-9"
        }`}
      >
        <Icon className={large ? "h-5 w-5" : "h-4 w-4"} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className={`font-semibold text-[#34495E] ${large ? "text-base" : "text-sm"}`}>
            {item.name}
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5A6A75]">
            {roleLabel}
          </span>
        </span>
        {summary ? (
          <span className={`mt-1 block text-[#5A6A75] ${large ? "text-sm" : "text-xs"}`}>
            {clampDescription(summary, large ? 140 : 96)}
          </span>
        ) : null}
        {item.publicSlug ? (
          <Link
            href={siteLocalePath(locale, `/satellites/${item.publicSlug}`)}
            className="mt-2 inline-block text-sm font-semibold text-[#2980B9] no-underline"
          >
            →
          </Link>
        ) : null}
      </span>
      {priceLabel ? (
        <span className="shrink-0 text-sm font-bold text-[#34495E]">{priceLabel}</span>
      ) : null}
    </>
  );

  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border border-[#D5DADF] bg-white ${
        large ? "p-5" : "p-3"
      }`}
    >
      {body}
    </div>
  );
}

function IndustryPresetsGrid({
  locale,
  industry,
  presets,
  copy,
}: {
  locale: Locale;
  industry: PublicSiteIndustry;
  presets: PublicSiteIndustryPreset[];
  copy: ReturnType<typeof getIndustryPageCopy>;
}) {
  return (
    <div className="mt-5 flex flex-col gap-3">
      {presets.map((preset) => {
        const mat = preset.maturity ?? industry.maturity;
        const isDev = mat === "in_development";
        const scale = preset.scalePresets.slice(0, 3);
        const inner = (
          <>
            <p className="m-0 font-semibold text-[#34495E]">{preset.name}</p>
            {preset.description ? (
              <p className="mt-1 m-0 text-sm text-[#5A6A75]">{clampDescription(preset.description, 160)}</p>
            ) : null}
            {scale.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {scale.map((s) => (
                  <span
                    key={s.key}
                    className="rounded-full bg-[#EBEDF0] px-2 py-0.5 text-[11px] text-[#5A6A75]"
                  >
                    {s.name}
                  </span>
                ))}
              </div>
            ) : null}
            {isDev ? (
              <span className="mt-2 inline-flex rounded-full bg-[#EEF0F2] px-2 py-0.5 text-[11px] font-semibold text-[#5A6A75]">
                {copy.statusSoon}
              </span>
            ) : null}
          </>
        );

        if (isDev) {
          return (
            <div
              key={preset.slug}
              className="rounded-2xl border border-dashed border-[#D5DADF] bg-[#F7F9FA] p-4"
            >
              {inner}
              <Link
                href={siteLocalePath(
                  locale,
                  `/demo?industry=${encodeURIComponent(industry.slug)}&type=${encodeURIComponent(preset.slug)}`,
                )}
                className="mt-3 inline-block text-sm font-semibold text-[#2980B9] no-underline"
              >
                {copy.inDevPresetHint} →
              </Link>
            </div>
          );
        }

        return (
          <Link
            key={preset.slug}
            href={calcWizardHref(locale, {
              mode: "pick",
              industry: industry.slug,
              preset: preset.slug,
            })}
            className="block rounded-2xl border border-[#D5DADF] bg-white p-4 no-underline hover:border-[#2980B9]/45"
          >
            {inner}
          </Link>
        );
      })}
    </div>
  );
}