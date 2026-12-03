import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@era/i18n-common";
import { IndustriesIndexView } from "../../../components/industries/industries-index-view";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { SiteJsonLd } from "../../../components/site/site-json-ld";
import { getTranslations } from "next-intl/server";
import { fetchPublicPricingSnapshot } from "../../../lib/pricing/fetch-public-pricing";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { siteUrl } from "../../../lib/site/site-origins";
import { buildStaticPageMetadata } from "../../../lib/site/build-static-page-metadata";
import { jsonLdItemList } from "../../../lib/site/site-metadata";

export const revalidate = 120;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!isLocale(raw)) return {};
  const locale = raw as Locale;
  const t = await getTranslations({ locale, namespace: "site.industries" });
  return buildStaticPageMetadata(locale, "industries", "/industries", {
    title: t("title"),
    description: t("intro"),
  });
}

export default async function IndustriesIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const t = await getTranslations({ locale, namespace: "site.industries" });
  const [catalog, pricing] = await Promise.all([
    fetchSiteCatalog(locale),
    fetchPublicPricingSnapshot(),
  ]);

  const itemList = catalog.industries
    .filter((i) => i.maturity !== "in_development")
    .map((ind) => ({
      name: ind.name,
      url: siteUrl(`/industries/${ind.slug}`, locale),
    }));

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      {itemList.length > 0 ? <SiteJsonLd data={jsonLdItemList(itemList)} /> : null}
      <IndustriesIndexView
        locale={locale}
        catalog={catalog}
        pricing={pricing}
        subtitle={t("intro")}
      />
    </SitePublicShell>
  );
}