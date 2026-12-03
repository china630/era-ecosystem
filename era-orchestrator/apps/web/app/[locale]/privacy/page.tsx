import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@era/i18n-common";
import { LocaleLegalArticle } from "../../../components/site/locale-legal-article";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { getPrivacyCopy } from "../../../lib/i18n/site-legal-pages-copy";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { buildStaticPageMetadata } from "../../../lib/site/build-static-page-metadata";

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
  const copy = getPrivacyCopy(locale);
  return buildStaticPageMetadata(locale, "privacy", "/privacy", {
    title: copy.title,
    description: copy.intro,
  });
}

export default async function LocalePrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const catalog = await fetchSiteCatalog(locale);
  const copy = getPrivacyCopy(locale);

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <LocaleLegalArticle locale={locale} copy={copy} />
    </SitePublicShell>
  );
}