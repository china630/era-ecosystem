import type { Metadata } from "next";
import type { Locale } from "@era/i18n-common";
import type { SiteContacts } from "./fetch-site-contacts";
import type { SiteFaqItem, SiteSeoMeta } from "./site-catalog-types";
import { pickSiteLocale } from "./site-catalog-types";
import type { SiteSeoOrganization } from "./fetch-site-seo-config";
import { SITE_LOCALES } from "./locale-path";
import { siteOrigin, siteUrl } from "./site-origins";

const BRAND = "ERA 365";
export const SITE_TITLE_SUFFIX = ` | ${BRAND}`;
export const DEFAULT_OG_IMAGE_PATH = "/brand/og-default.png";

export const DEFAULT_AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
] as const;

export const PUBLIC_DISALLOW_PATHS = [
  "/login",
  "/workspace",
  "/super-admin",
  "/register-org",
  "/api/",
  "/calc",
] as const;

const OG_LOCALE: Record<Locale, string> = {
  az: "az_AZ",
  ru: "ru_RU",
  en: "en_US",
};

/** Public marketing title — appends brand unless already present. */
export function pageTitle(segment: string): string {
  const trimmed = segment.trim();
  if (!trimmed) return BRAND;
  if (trimmed.includes(BRAND)) return trimmed;
  return `${trimmed}${SITE_TITLE_SUFFIX}`;
}

/** hreflang map: az, ru, en, and x-default → Azerbaijani URL. */
export function buildAlternateLanguages(path: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const l of SITE_LOCALES) {
    languages[l] = siteUrl(path, l);
  }
  languages["x-default"] = siteUrl(path, "az");
  return languages;
}

export function resolveOgImageUrl(
  pageImage?: string | null,
  defaultImage: string = DEFAULT_OG_IMAGE_PATH,
): string {
  const chosen = (pageImage?.trim() || defaultImage.trim() || DEFAULT_OG_IMAGE_PATH).trim();
  if (chosen.startsWith("http://") || chosen.startsWith("https://")) return chosen;
  const path = chosen.startsWith("/") ? chosen : `/${chosen}`;
  return `${siteOrigin()}${path}`;
}

export function resolveOrganizationLogoUrl(
  org?: SiteSeoOrganization,
  defaultPath: string = "/brand/logo.svg",
): string | undefined {
  const raw = org?.logoUrl?.trim() || defaultPath;
  if (!raw) return undefined;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  return `${siteOrigin()}${path}`;
}

export type BuildSiteMetadataInput = {
  locale: Locale;
  /** Path without locale prefix, e.g. `/` or `/satellites/hotel`. */
  path: string;
  title: string;
  description: string;
  ogType?: "website" | "article";
  ogImageUrl?: string | null;
  defaultOgImageUrl?: string;
  noindex?: boolean;
};

export function buildSiteMetadata(input: BuildSiteMetadataInput): Metadata {
  const canonical = siteUrl(input.path, input.locale);
  const alternateLocale = SITE_LOCALES.filter((l) => l !== input.locale).map(
    (l) => OG_LOCALE[l],
  );
  const ogImage = resolveOgImageUrl(input.ogImageUrl, input.defaultOgImageUrl);

  return {
    title: input.title,
    description: input.description,
    alternates: {
      canonical,
      languages: buildAlternateLanguages(input.path),
    },
    robots: input.noindex ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: {
      type: input.ogType ?? "website",
      url: canonical,
      title: input.title,
      description: input.description,
      siteName: BRAND,
      locale: OG_LOCALE[input.locale],
      alternateLocale,
      images: [{ url: ogImage, width: 1200, height: 630, alt: BRAND }],
    },
    twitter: {
      card: "summary_large_image",
      title: input.title,
      description: input.description,
      images: [ogImage],
    },
  };
}

export function jsonLdOrganization(
  contacts?: Partial<SiteContacts>,
  orgConfig?: SiteSeoOrganization,
): Record<string, unknown> {
  const org: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: orgConfig?.name?.trim() || BRAND,
    url: orgConfig?.url?.trim() || siteOrigin(),
  };

  const logo = resolveOrganizationLogoUrl(orgConfig);
  if (logo) org.logo = logo;

  const email = contacts?.email?.trim();
  if (email) org.email = email;

  const phone = contacts?.phoneE164?.trim() || contacts?.phone?.trim();
  if (phone) org.telephone = phone;

  const legalName = orgConfig?.legalName?.trim() || contacts?.legalName?.trim();
  if (legalName) org.legalName = legalName;

  if (orgConfig?.sameAs?.length) org.sameAs = orgConfig.sameAs;

  return org;
}

export function jsonLdWebSite(locale: Locale): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: BRAND,
    url: siteOrigin(),
    inLanguage: OG_LOCALE[locale].replace("_", "-"),
  };
}

export function jsonLdSoftwareApplication(input: {
  name: string;
  description: string;
  url: string;
  locale?: Locale;
  gatePriceAzn?: number | null;
}): Record<string, unknown> {
  const block: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${input.url}#software`,
    name: input.name,
    description: input.description,
    url: input.url,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    ...(input.locale ? { inLanguage: OG_LOCALE[input.locale].replace("_", "-") } : {}),
    provider: {
      "@type": "Organization",
      name: BRAND,
      url: siteOrigin(),
    },
  };

  if (typeof input.gatePriceAzn === "number" && input.gatePriceAzn > 0) {
    block.offers = {
      "@type": "Offer",
      price: input.gatePriceAzn,
      priceCurrency: "AZN",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: input.gatePriceAzn,
        priceCurrency: "AZN",
        unitText: "MONTH",
      },
    };
  }

  return block;
}

export function jsonLdProduct(input: {
  name: string;
  description: string;
  url: string;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    description: input.description,
    url: input.url,
    brand: {
      "@type": "Brand",
      name: BRAND,
    },
  };
}

export function jsonLdBreadcrumbList(
  items: Array<{ name: string; url: string }>,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function jsonLdWebPage(input: {
  name: string;
  description: string;
  url: string;
  inLanguage: string;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: input.name,
    description: input.description,
    url: input.url,
    inLanguage: input.inLanguage,
    isPartOf: {
      "@type": "WebSite",
      name: BRAND,
      url: siteOrigin(),
    },
  };
}

export function jsonLdFaqPage(
  items: Array<{ question: string; answer: string }>,
): Record<string, unknown> | null {
  const valid = items.filter((i) => i.question.trim() && i.answer.trim());
  if (!valid.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: valid.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function faqItemsToPairs(
  faq: SiteFaqItem[] | undefined,
  locale: Locale,
): Array<{ question: string; answer: string }> {
  if (!faq?.length) return [];
  return faq
    .map((item) => ({
      question: pickSiteLocale(item.q, locale),
      answer: pickSiteLocale(item.a, locale),
    }))
    .filter((item) => item.question && item.answer);
}

export function jsonLdIndustryWebPage(input: {
  name: string;
  description: string;
  url: string;
  locale: Locale;
  productUrls?: string[];
}): Record<string, unknown> {
  const mentions =
    input.productUrls?.map((productUrl) => ({
      "@type": "SoftwareApplication",
      "@id": `${productUrl}#software`,
      url: productUrl,
    })) ?? [];

  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${input.url}#webpage`,
    name: input.name,
    description: input.description,
    url: input.url,
    inLanguage: OG_LOCALE[input.locale].replace("_", "-"),
    isPartOf: {
      "@type": "WebSite",
      name: BRAND,
      url: siteOrigin(),
    },
    ...(mentions.length ? { mentions } : {}),
  };
}

export function jsonLdOfferCatalog(
  locale: Locale,
  products: Array<{ name: string; url: string; priceAzn: number }>,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: locale === "ru" ? "Тарифы ERA 365" : locale === "en" ? "ERA 365 pricing" : "ERA 365 tarifləri",
    itemListElement: products.map((p, index) => ({
      "@type": "Offer",
      position: index + 1,
      name: p.name,
      url: p.url,
      price: p.priceAzn,
      priceCurrency: "AZN",
    })),
  };
}

export function pickEntitySeoImage(
  seo?: SiteSeoMeta,
  defaultOg?: string,
): string | undefined {
  const raw = seo?.ogImageUrl?.trim();
  if (raw) return raw;
  return defaultOg;
}

export function jsonLdItemList(
  items: Array<{ name: string; url: string }>,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: item.url,
    })),
  };
}