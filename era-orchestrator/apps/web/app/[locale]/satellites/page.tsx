import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { PilotBadge } from "../../../components/site/pilot-badge";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { getSiteNavCopy } from "../../../lib/i18n/site-nav-copy";
import { fetchPublicPricingSnapshot } from "../../../lib/pricing/fetch-public-pricing";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { buildStaticPageMetadata } from "../../../lib/site/build-static-page-metadata";
import { siteLocalePath } from "../../../lib/site/locale-path";
import { satelliteGateAccessLabel } from "../../../lib/site/satellite-gate-price";

export const revalidate = 120;

export function generateStaticParams() {
  return [{ locale: "az" }, { locale: "ru" }, { locale: "en" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!isLocale(raw)) return {};
  const locale = raw as Locale;
  const t = await getTranslations({ locale, namespace: "site.satellites" });
  return buildStaticPageMetadata(locale, "satellites", "/satellites", {
    title: t("seoTitle"),
    description: t("seoDescription"),
  });
}

export default async function LocaleSatellitesIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const [catalog, pricing] = await Promise.all([
    fetchSiteCatalog(locale),
    fetchPublicPricingSnapshot(),
  ]);
  const labels = getSiteNavCopy(locale);

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <h1 className="text-3xl font-semibold text-[#34495E]">{labels.solutions}</h1>
      <p className="mt-2 max-w-2xl text-[#5A6A75]">{labels.solutionsBlurb}</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {catalog.satellites.map((s) => {
          const summary = s.summary?.trim() || s.tagline?.trim() || s.description?.trim();
          const gateLabel = satelliteGateAccessLabel(pricing, s.satelliteKey, locale);
          return (
            <li key={s.publicSlug}>
              <Link
                href={siteLocalePath(locale, `/satellites/${s.publicSlug}`)}
                className="block rounded-2xl border border-[#D5DADF] bg-white p-5 transition hover:border-[#2980B9]"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#34495E]">{s.name}</span>
                  {s.maturity === "pilot" ? <PilotBadge label={labels.pilot} /> : null}
                </div>
                {summary ? (
                  <p className="mt-2 text-sm text-[#5A6A75] line-clamp-3">{summary}</p>
                ) : null}
                {gateLabel ? (
                  <p className="mt-2 text-sm font-semibold text-[#2980B9]">{gateLabel}</p>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </SitePublicShell>
  );
}