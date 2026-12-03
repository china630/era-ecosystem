"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { getIndustryPageCopy } from "../../lib/i18n/industry-page-copy";
import { getSiteNavCopy } from "../../lib/i18n/site-nav-copy";
import type { PublicPricingResponse } from "../../lib/public-pricing-types";
import {
  industriesInGroup,
  sortedIndustryGroups,
} from "../../lib/site/industry-catalog-helpers";
import { industryAccessFromLabel } from "../../lib/site/industry-quote";
import { siteLocalePath } from "../../lib/site/locale-path";
import type { PublicSiteIndustry, SiteCatalogResponse } from "../../lib/site/site-catalog-types";
import { siteProductIcon } from "../../lib/site/site-product-icons";
import { PilotBadge } from "../site/pilot-badge";

type Filter = "all" | "prod" | "pilot";

function SoonChip({ label }: { label: string }) {
  return (
    <span className="rounded-full bg-[#EEF0F2] px-2 py-0.5 text-[10px] font-semibold text-[#5A6A75]">
      {label}
    </span>
  );
}

function IndustryIndexCard({
  locale,
  catalog,
  pricing,
  industry,
  copy,
  nav,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
  pricing: PublicPricingResponse;
  industry: PublicSiteIndustry;
  copy: ReturnType<typeof getIndustryPageCopy>;
  nav: ReturnType<typeof getSiteNavCopy>;
}) {
  const summary = industry.summary?.trim() || industry.description?.trim() || "";
  const priceNum = industryAccessFromLabel(
    pricing,
    industry,
    catalog,
    locale,
    copy.perMonthShort,
  );
  const priceLine = priceNum
    ? copy.indexFromPrice.replace("{price}", priceNum)
    : null;
  const icons = industry.items
    .filter((it) => it.role === "C" && it.publicSlug)
    .slice(0, 4);
  const presetChips = (catalog.industryPresets ?? [])
    .filter((p) => p.industrySlug === industry.slug)
    .slice(0, 3);

  return (
    <Link
      href={siteLocalePath(locale, `/industries/${industry.slug}`)}
      className="flex min-h-[44px] flex-col rounded-2xl border border-[#D5DADF]/80 bg-white p-4 no-underline shadow-sm hover:border-[#2980B9]/40"
    >
      <span className="flex flex-wrap items-center gap-2 text-lg font-semibold text-[#34495E]">
        {industry.name}
        {industry.maturity === "pilot" ? <PilotBadge label={nav.pilot} /> : null}
        {industry.maturity === "in_development" ? <SoonChip label={copy.statusSoon} /> : null}
      </span>
      {summary ? <span className="mt-2 text-sm text-[#5A6A75] line-clamp-2">{summary}</span> : null}
      {icons.length > 0 ? (
        <span className="mt-3 flex flex-wrap gap-1.5">
          {icons.map((it) => {
            const Icon = siteProductIcon(it.publicSlug ?? it.satelliteKey);
            return (
              <span
                key={`${it.satelliteKey}-${it.moduleKey ?? ""}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EBF5FB] text-[#2980B9]"
                title={it.name}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </span>
            );
          })}
        </span>
      ) : null}
      {priceLine ? (
        <span className="mt-3 text-sm font-medium text-[#34495E]">{priceLine}</span>
      ) : null}
      {presetChips.length > 0 ? (
        <span className="mt-3 flex flex-wrap gap-1.5">
          {presetChips.map((p) => (
            <span
              key={p.slug}
              className="rounded-full border border-[#EBEDF0] bg-[#F7F9FA] px-2 py-0.5 text-[11px] text-[#5A6A75]"
            >
              {p.name}
            </span>
          ))}
        </span>
      ) : null}
    </Link>
  );
}

export function IndustriesIndexView({
  locale,
  catalog,
  pricing,
  subtitle,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
  pricing: PublicPricingResponse;
  subtitle: string;
}) {
  const copy = getIndustryPageCopy(locale);
  const nav = getSiteNavCopy(locale);
  const [filter, setFilter] = useState<Filter>("all");

  const groups = sortedIndustryGroups(catalog);
  const soonIndustries = useMemo(
    () => catalog.industries.filter((i) => i.maturity === "in_development"),
    [catalog.industries],
  );

  const visibleInGroup = (ind: PublicSiteIndustry) => {
    if (ind.maturity === "in_development") return false;
    if (filter === "all") return true;
    if (filter === "prod") return ind.maturity === "prod";
    return ind.maturity === "pilot";
  };

  return (
  <div>
      <h1 className="m-0 text-2xl font-bold text-[#34495E]">{nav.industries}</h1>
      {subtitle ? <p className="mt-2 text-sm text-[#5A6A75]">{subtitle}</p> : null}

      <h2 className="sr-only">Filter</h2>
      <div className="mt-6 flex flex-wrap gap-2">
        {(
          [
            ["all", copy.indexFilterAll],
            ["prod", copy.indexFilterWorks],
            ["pilot", copy.indexFilterPilot],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold ${
              filter === key
                ? "bg-[#2980B9] text-white"
                : "border border-[#D5DADF] bg-white text-[#34495E]"
            }`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {groups.length > 0 ? (
        <nav
          className="sticky top-16 z-20 mt-6 flex gap-2 overflow-x-auto border-b border-[#EBEDF0] bg-white/95 py-2 backdrop-blur-sm"
          aria-label={nav.industries}
        >
          {groups.map((g) => (
            <a
              key={g.slug}
              href={`#industry-group-${g.slug}`}
              className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-[#34495E] no-underline hover:bg-[#EBEDF0]"
            >
              {g.name}
            </a>
          ))}
          {soonIndustries.length > 0 ? (
            <a
              href="#industry-soon"
              className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-[#5A6A75] no-underline hover:bg-[#EBEDF0]"
            >
              {copy.indexSoonSection}
            </a>
          ) : null}
        </nav>
      ) : null}

      {groups.map((group) => {
        const list = industriesInGroup(catalog, group.slug).filter(visibleInGroup);
        if (list.length === 0) return null;
        return (
          <section key={group.slug} id={`industry-group-${group.slug}`} className="mt-10 scroll-mt-28">
            <h2 className="m-0 text-xl font-bold text-[#34495E]">{group.name}</h2>
            <ul className="mt-4 m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
              {list.map((ind) => (
                <li key={ind.slug}>
                  <IndustryIndexCard
                    locale={locale}
                    catalog={catalog}
                    pricing={pricing}
                    industry={ind}
                    copy={copy}
                    nav={nav}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {soonIndustries.length > 0 ? (
        <section id="industry-soon" className="mt-12 scroll-mt-28">
          <h2 className="m-0 text-xl font-bold text-[#5A6A75]">{copy.indexSoonSection}</h2>
          <ul className="mt-4 m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
            {soonIndustries.map((ind) => (
              <li key={ind.slug}>
                <IndustryIndexCard
                  locale={locale}
                  catalog={catalog}
                  pricing={pricing}
                  industry={ind}
                  copy={copy}
                  nav={nav}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-12 rounded-2xl border border-[#D5DADF] bg-[#F7F9FA] px-6 py-8 text-center">
        <h2 className="m-0 text-lg font-bold text-[#34495E]">{copy.indexCtaMissing}</h2>
        <p className="mt-2 m-0 text-sm text-[#5A6A75]">{copy.indexCtaMissingBody}</p>
        <Link
          href={siteLocalePath(locale, "/demo")}
          className={`${PRIMARY_BUTTON_CLASS} mt-5 inline-flex text-sm no-underline`}
        >
          {nav.ctaDemo}
        </Link>
      </section>
    </div>
  );
}