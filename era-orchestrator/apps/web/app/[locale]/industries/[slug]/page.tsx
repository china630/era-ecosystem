import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { isLocale, type Locale } from "@era/i18n-common";
import { IndustryPageView } from "../../../../components/industries/industry-page-view";
import { SitePublicShell } from "../../../../components/site/site-public-shell";
import { SiteJsonLd } from "../../../../components/site/site-json-ld";
import { fetchPublicPricingSnapshot } from "../../../../lib/pricing/fetch-public-pricing";
import { fetchSiteCatalog } from "../../../../lib/site/fetch-site-catalog";
import {
  groupForIndustry,
  resolveIndustryCanonicalSlug,
} from "../../../../lib/site/industry-catalog-helpers";
import { siteLocalePath } from "../../../../lib/site/locale-path";
import { siteUrl } from "../../../../lib/site/site-origins";
import { getIndustryPageCopy } from "../../../../lib/i18n/industry-page-copy";
import {
  buildSiteMetadata,
  jsonLdBreadcrumbList,
  jsonLdFaqPage,
  jsonLdWebPage,
  pageTitle,
} from "../../../../lib/site/site-metadata";
import type { SiteFaqItem } from "../../../../lib/site/site-catalog-types";
import { pickSiteLocale as pickMap } from "../../../../lib/site/site-catalog-types";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) return {};
  const locale = raw as Locale;
  const catalog = await fetchSiteCatalog(locale);
  const canonicalSlug = resolveIndustryCanonicalSlug(catalog, slug);
  if (!canonicalSlug) return {};
  const industry = catalog.industries.find((i) => i.slug === canonicalSlug);
  if (!industry) return {};
  const seoTitle = pickMap(industry.seo?.title, locale).trim();
  const seoDescription = pickMap(industry.seo?.description, locale).trim();
  const description =
    seoDescription ||
    industry.summary?.trim() ||
    industry.description?.trim() ||
    industry.name;
  const meta = buildSiteMetadata({
    locale,
    path: `/industries/${canonicalSlug}`,
    title: pageTitle(seoTitle || industry.name),
    description,
    ogImageUrl: industry.seo?.ogImageUrl,
  });
  if (industry.maturity === "in_development" || industry.seo?.noindex) {
    return { ...meta, robots: { index: false, follow: true } };
  }
  return meta;
}

export default async function IndustryDetailPage({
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

  const canonicalSlug = resolveIndustryCanonicalSlug(catalog, slug);
  if (!canonicalSlug) notFound();
  if (canonicalSlug !== slug) {
    permanentRedirect(siteLocalePath(locale, `/industries/${canonicalSlug}`));
  }

  const industry = catalog.industries.find((i) => i.slug === canonicalSlug);
  if (!industry) notFound();

  const group = groupForIndustry(catalog, industry);
  const pageCopy = getIndustryPageCopy(locale);
  const description =
    industry.summary?.trim() || industry.description?.trim() || industry.name;
  const industryUrl = siteUrl(`/industries/${industry.slug}`, locale);
  const homeUrl = siteUrl("/", locale);
  const indexUrl = siteUrl("/industries", locale);

  const faqLd =
    industry.faq
      ?.map((item: SiteFaqItem) => ({
        question: pickMap(item.q, locale),
        answer: pickMap(item.a, locale),
      }))
      .filter((item) => item.question && item.answer) ?? [];

  const jsonLd: Record<string, unknown>[] = [
    jsonLdWebPage({
      name: industry.name,
      description,
      url: industryUrl,
      inLanguage: locale,
    }),
    jsonLdBreadcrumbList([
      { name: pageCopy.breadcrumbHome, url: homeUrl },
      { name: pageCopy.breadcrumbIndustries, url: indexUrl },
      ...(group ? [{ name: group.name, url: `${indexUrl}#industry-group-${group.slug}` }] : []),
      { name: industry.name, url: industryUrl },
    ]),
  ];
  const faqBlock = jsonLdFaqPage(faqLd);
  if (faqBlock) jsonLd.push(faqBlock);

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <SiteJsonLd data={jsonLd} />
      <IndustryPageView
        locale={locale}
        catalog={catalog}
        industry={industry}
        pricing={pricing}
      />
    </SitePublicShell>
  );
}