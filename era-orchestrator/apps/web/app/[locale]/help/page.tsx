import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { LocaleFaqPanel } from "../../../components/site/locale-faq-panel";
import { SiteJsonLd } from "../../../components/site/site-json-ld";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { fetchSitePageMeta } from "../../../lib/site/fetch-site-page-meta";
import { buildStaticPageMetadata } from "../../../lib/site/build-static-page-metadata";
import { jsonLdFaqPage } from "../../../lib/site/site-metadata";
import type { SiteFaqItem } from "../../../lib/site/site-catalog-types";
import { pickSiteLocale } from "../../../lib/site/site-catalog-types";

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
  const t = await getTranslations({ locale, namespace: "help" });
  const pageMeta = await fetchSitePageMeta("help", locale);
  const description =
    pageMeta?.description?.trim() ||
    (locale === "ru"
      ? "Ответы о платформе ERA 365 и контакты поддержки."
      : locale === "en"
        ? "Answers about the ERA 365 platform and support contacts."
        : "ERA 365 platforması haqqında cavablar və dəstək əlaqələri.");
  return buildStaticPageMetadata(locale, "help", "/help", {
    title: pageMeta?.title?.trim() || t("title"),
    description,
  });
}

export default async function LocaleHelpPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const [t, catalog, pageMeta] = await Promise.all([
    getTranslations({ locale, namespace: "help" }),
    fetchSiteCatalog(locale),
    fetchSitePageMeta("help", locale),
  ]);

  const defaultItems = [
    { id: "platform", question: t("items.platform.q"), answer: t("items.platform.a") },
    { id: "sso", question: t("items.sso.q"), answer: t("items.sso.a") },
    { id: "register", question: t("items.register.q"), answer: t("items.register.a") },
  ];

  const fromMeta =
    pageMeta?.faq
      ?.map((item: SiteFaqItem, index) => ({
        id: `meta-${index}`,
        question: pickSiteLocale(item.q, locale),
        answer: pickSiteLocale(item.a, locale),
      }))
      .filter((item) => item.question && item.answer) ?? [];

  const items = fromMeta.length ? fromMeta : defaultItems;
  const faqLd = jsonLdFaqPage(items.map((item) => ({ question: item.question, answer: item.answer })));

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      {faqLd ? <SiteJsonLd data={faqLd} /> : null}
      <LocaleFaqPanel
        locale={locale}
        title={pageMeta?.title?.trim() || t("title")}
        calcLinkLabel={t("calcLink")}
        items={items}
      />
    </SitePublicShell>
  );
}