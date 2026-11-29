import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { LocaleFaqPanel } from "../../../components/site/locale-faq-panel";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { buildSiteMetadata, pageTitle } from "../../../lib/site/site-metadata";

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
  return buildSiteMetadata({
    locale,
    path: "/help",
    title: pageTitle(t("title")),
    description: t("items.platform.a"),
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
  const t = await getTranslations({ locale, namespace: "help" });
  const catalog = await fetchSiteCatalog(locale);

  const items = [
    { id: "platform", question: t("items.platform.q"), answer: t("items.platform.a") },
    { id: "sso", question: t("items.sso.q"), answer: t("items.sso.a") },
    { id: "register", question: t("items.register.q"), answer: t("items.register.a") },
  ];

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <LocaleFaqPanel
        locale={locale}
        title={t("title")}
        calcLinkLabel={t("calcLink")}
        items={items}
      />
    </SitePublicShell>
  );
}