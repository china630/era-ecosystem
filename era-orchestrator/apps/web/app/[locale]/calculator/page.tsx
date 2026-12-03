import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { CalcWizardView } from "../../../components/calc/calc-wizard-view";
import { buildStaticPageMetadata } from "../../../lib/site/build-static-page-metadata";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { fetchPublicPricingSnapshot } from "../../../lib/pricing/fetch-public-pricing";

export const revalidate = 120;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!isLocale(raw)) return {};
  const locale = raw as Locale;
  const t = await getTranslations({ locale, namespace: "site.calculator" });
  return buildStaticPageMetadata(locale, "calculator", "/calculator", {
    title: t("title"),
    description: t("intro"),
  });
}

function CalcWizardFallback() {
  return (
    <section className="px-4 py-16">
      <p className="text-sm text-[#5A6A75]">…</p>
    </section>
  );
}

export default async function CalculatorWizardPage({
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
  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <Suspense fallback={<CalcWizardFallback />}>
        <CalcWizardView locale={locale} catalog={catalog} snapshot={pricing} />
      </Suspense>
    </SitePublicShell>
  );
}