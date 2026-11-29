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
  jsonLdSoftwareApplication,
  pageTitle,
} from "../../../../lib/site/site-metadata";
import { SiteJsonLd } from "../../../../components/site/site-json-ld";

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
  const catalog = await fetchSiteCatalog(locale);
  const labels = getSiteNavCopy(locale);
  const product = catalog.satellites.find((s) => s.publicSlug === slug);
  if (!product) return {};
  const description =
    product.description?.trim() ||
    product.tagline?.trim() ||
    labels.minCardHint;
  return buildSiteMetadata({
    locale,
    path: `/satellites/${slug}`,
    title: pageTitle(product.name),
    description,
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

  const description =
    product.description?.trim() ||
    product.tagline?.trim() ||
    labels.minCardHint;
  const productUrl = siteUrl(`/satellites/${product.publicSlug}`, locale);

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <SiteJsonLd
        data={jsonLdSoftwareApplication({
          name: product.name,
          description,
          url: productUrl,
        })}
      />
      <ProductPageView
        locale={locale}
        catalog={catalog}
        product={product}
        pricing={pricing}
      />
    </SitePublicShell>
  );
}