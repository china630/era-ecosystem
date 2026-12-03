import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { LandingPageShell } from "../../../components/landing/landing-page-shell";
import { PricingPageView } from "../../../components/pricing/pricing-page-view";
import { SiteFooter } from "../../../components/site/site-footer";
import { SiteHeader } from "../../../components/site/site-header";
import { getSiteNavCopy } from "../../../lib/i18n/site-nav-copy";
import { fetchPublicPricingSnapshot } from "../../../lib/pricing/fetch-public-pricing";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { buildStaticPageMetadata } from "../../../lib/site/build-static-page-metadata";
import {
  SiteJsonLd,
} from "../../../components/site/site-json-ld";
import {
  jsonLdBreadcrumbList,
  jsonLdOfferCatalog,
} from "../../../lib/site/site-metadata";
import { siteUrl } from "../../../lib/site/site-origins";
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
  const t = await getTranslations({ locale, namespace: "site.pricing" });
  return buildStaticPageMetadata(locale, "pricing", "/pricing", {
    title: t("seoTitle"),
    description: t("seoDescription"),
  });
}

export default async function LocalePricingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const [snapshot, catalog] = await Promise.all([
    fetchPublicPricingSnapshot(),
    fetchSiteCatalog(locale),
  ]);
  const labels = getSiteNavCopy(locale);

  const pricingUrl = siteUrl("/pricing", locale);
  const offers = catalog.satellites
    .map((s) => {
      const priceLabel = satelliteGateAccessLabel(snapshot, s.satelliteKey, locale);
      if (!priceLabel) return null;
      const match = priceLabel.match(/[\d.,]+/);
      const priceAzn = match ? Number.parseFloat(match[0].replace(",", ".")) : 0;
      if (!priceAzn) return null;
      return {
        name: s.name,
        url: siteUrl(`/satellites/${s.publicSlug}`, locale),
        priceAzn,
      };
    })
    .filter((row): row is { name: string; url: string; priceAzn: number } => Boolean(row));

  const breadcrumbs = jsonLdBreadcrumbList([
    { name: "ERA 365", url: siteUrl("/", locale) },
    { name: labels.pricing, url: pricingUrl },
  ]);

  return (
    <LandingPageShell>
      <SiteJsonLd
        data={[breadcrumbs, ...(offers.length ? [jsonLdOfferCatalog(locale, offers)] : [])]}
      />
      <SiteHeader locale={locale} catalog={catalog} labels={labels} />
      <PricingPageView initialLocale={locale} snapshot={snapshot} hideChrome />
      <SiteFooter locale={locale} catalog={catalog} labels={labels} />
    </LandingPageShell>
  );
}
