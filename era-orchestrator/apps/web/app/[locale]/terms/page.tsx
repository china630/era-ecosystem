import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { TermsPageClient } from "../../terms/terms-client";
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
  const t = await getTranslations({ locale, namespace: "terms" });
  return buildStaticPageMetadata(locale, "terms", "/terms", {
    title: t("title"),
    description: t("intro"),
  });
}

export default async function LocaleTermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const t = await getTranslations({ locale, namespace: "terms" });
  const catalog = await fetchSiteCatalog(locale);

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <TermsPageClient
        locale={locale}
        content={{
          title: t("title"),
          intro: t("intro"),
          section1Title: t("section1Title"),
          section1Body: t("section1Body"),
          section2Title: t("section2Title"),
          section2Body: t("section2Body"),
          section3Title: t("section3Title"),
          section3Body: t("section3Body"),
        }}
      />
    </SitePublicShell>
  );
}