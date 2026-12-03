import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@era/i18n-common";
import { ProductPageView } from "../../../../components/satellites/product-page-view";
import { SitePublicShell } from "../../../../components/site/site-public-shell";
import { getSiteNavCopy } from "../../../../lib/i18n/site-nav-copy";
import { fetchPublicPricingSnapshot } from "../../../../lib/pricing/fetch-public-pricing";
import { fetchSiteCatalog } from "../../../../lib/site/fetch-site-catalog";
import { siteLocalePath } from "../../../../lib/site/locale-path";
import { siteUrl } from "../../../../lib/site/site-origins";
import {
  buildSiteMetadata,
  faqItemsToPairs,
  jsonLdBreadcrumbList,
  jsonLdFaqPage,
  jsonLdSoftwareApplication,
  pickEntitySeoImage,
} from "../../../../lib/site/site-metadata";
import { SiteJsonLd } from "../../../../components/site/site-json-ld";
import { fetchSiteSeoConfig } from "../../../../lib/site/fetch-site-seo-config";
import {
  entityNoindex,
  resolveMarketingDescription,
  resolveMarketingTitle,
} from "../../../../lib/site/resolve-public-text";

export const revalidate = 120;

export function generateStaticParams() {
  return [{ locale: "az" }, { locale: "ru" }, { locale: "en" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) return {};
  const locale = raw as Locale;
  const [catalog, seoConfig] = await Promise.all([
    fetchSiteCatalog(locale),
    fetchSiteSeoConfig(),
  ]);
  const nav = getSiteNavCopy(locale);
  const product = catalog.satellites.find((s) => s.publicSlug === slug);
  if (!product) return {};
  const description = resolveMarketingDescription({
    summary: product.summary,
    description: product.description,
    tagline: product.tagline,
    seo: product.seo,
    locale,
    fallback: nav.solutionsBlurb,
  });
  return buildSiteMetadata({
    locale,
    path: `/satellites/${slug}`,
    title: resolveMarketingTitle({ name: product.name, seo: product.seo, locale }),
    description,
    ogImageUrl: pickEntitySeoImage(product.seo, seoConfig.defaultOgImageUrl),
    defaultOgImageUrl: seoConfig.defaultOgImageUrl,
    noindex: entityNoindex(product.seo, product.maturity),
  });
}

export default async function LocaleSatellitePage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const [catalog, pricing] = await Promise.all([
    fetchSiteCatalog(locale),
    fetchPublicPricingSnapshot(),
  ]);
  const labels = getSiteNavCopy(locale);

  const byCommercial = catalog.satellites.find((s) => s.satelliteKey === slug);
  if (byCommercial && byCommercial.publicSlug !== slug) {
    redirect(siteLocalePath(locale, `/satellites/${byCommercial.publicSlug}`));
  }

  const product = catalog.satellites.find((s) => s.publicSlug === slug);
  if (!product) notFound();

  const description = resolveMarketingDescription({
    summary: product.summary,
    description: product.description,
    tagline: product.tagline,
    seo: product.seo,
    locale,
    fallback: labels.solutionsBlurb,
  });
  const productUrl = siteUrl(`/satellites/${product.publicSlug}`, locale);
  const gate = pricing.industryGroups?.find((g) => g.satelliteKey === product.satelliteKey)?.gate;
  const faqPairs = faqItemsToPairs(product.faq, locale);
  const faqLd = jsonLdFaqPage(faqPairs);
  const jsonLd = [
    jsonLdSoftwareApplication({
      name: product.name,
      description,
      url: productUrl,
      locale,
      gatePriceAzn: gate?.pricePerMonth ?? null,
    }),
    jsonLdBreadcrumbList([
      { name: "ERA 365", url: siteUrl("/", locale) },
      { name: labels.solutions, url: siteUrl("/satellites", locale) },
      { name: product.name, url: productUrl },
    ]),
    ...(faqLd ? [faqLd] : []),
  ];

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <SiteJsonLd data={jsonLd} />
      <ProductPageView
        locale={locale}
        catalog={catalog}
        product={product}
        pricing={pricing}
      />
    </SitePublicShell>
  );
}