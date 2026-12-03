import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { DemoRequestForm } from "../../../components/site/demo-request-form";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { getSiteNavCopy } from "../../../lib/i18n/site-nav-copy";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { fetchSiteContacts } from "../../../lib/site/fetch-site-contacts";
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
  const t = await getTranslations({ locale, namespace: "site.contact" });
  return buildStaticPageMetadata(locale, "contact", "/contact", {
    title: t("title"),
    description: t("intro"),
  });
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const [catalog, labels, contacts] = await Promise.all([
    fetchSiteCatalog(locale),
    Promise.resolve(getSiteNavCopy(locale)),
    fetchSiteContacts(),
  ]);

  const phone = contacts.phone || "+994 77 350 70 70";
  const e164 = contacts.phoneE164 || "+994773507070";
  const email = contacts.email || "chingiz@era-365.online";
  const wa = e164.replace(/\D/g, "");

  const detailsTitle =
    locale === "ru"
      ? "Связаться с нами"
      : locale === "en"
        ? "Get in touch"
        : "Bizimlə əlaqə";

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <h1 className="m-0 text-2xl font-bold text-[#34495E]">{labels.contact}</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:items-start">
        <div>
          <h2 className="m-0 text-lg font-semibold text-[#34495E]">{detailsTitle}</h2>
          <ul className="mt-4 space-y-2 text-sm text-[#34495E]">
            <li>
              <a className="text-[#2980B9] no-underline hover:text-[#2471A3]" href={`tel:${e164}`}>
                {phone}
              </a>
            </li>
            <li>
              <a
                className="text-[#2980B9] no-underline hover:text-[#2471A3]"
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp
              </a>
            </li>
            <li>
              <a className="text-[#2980B9] no-underline hover:text-[#2471A3]" href={`mailto:${email}`}>
                {email}
              </a>
            </li>
          </ul>
          {contacts.address || contacts.legalName || contacts.voen ? (
            <div className="mt-6 text-sm text-[#5A6A75]">
              {contacts.legalName ? <p className="m-0">{contacts.legalName}</p> : null}
              {contacts.voen ? <p className="mt-1 mb-0">VÖEN: {contacts.voen}</p> : null}
              {contacts.address ? <p className="mt-1 mb-0">{contacts.address}</p> : null}
            </div>
          ) : null}
        </div>
        <div>
          <h2 className="m-0 text-lg font-semibold text-[#34495E]">
            {labels.requestDemo}
          </h2>
          <div className="mt-4">
            <DemoRequestForm locale={locale} catalog={catalog} source="contact_page" />
          </div>
        </div>
      </div>
    </SitePublicShell>
  );
}
