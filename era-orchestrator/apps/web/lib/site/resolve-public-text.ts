import type { Locale } from "@era/i18n-common";
import type { SiteSeoMeta } from "./site-catalog-types";
import { pickSiteLocale } from "./site-catalog-types";
import { pageTitle } from "./site-metadata";

export function resolveMarketingDescription(
  opts: {
    summary?: string;
    description?: string;
    tagline?: string;
    seo?: SiteSeoMeta;
    locale: Locale;
    fallback: string;
  },
): string {
  const fromSeo = pickSiteLocale(opts.seo?.description, opts.locale)?.trim();
  if (fromSeo) return fromSeo;
  const summary = opts.summary?.trim();
  if (summary) return summary;
  const description = opts.description?.trim();
  if (description) return description;
  const tagline = opts.tagline?.trim();
  if (tagline) return tagline;
  return opts.fallback.trim();
}

export function resolveMarketingTitle(
  opts: {
    name: string;
    seo?: SiteSeoMeta;
    locale: Locale;
    fallbackTitle?: string;
  },
): string {
  const fromSeo = pickSiteLocale(opts.seo?.title, opts.locale)?.trim();
  if (fromSeo) return fromSeo.includes("ERA 365") ? fromSeo : pageTitle(fromSeo);
  if (opts.fallbackTitle?.trim()) return pageTitle(opts.fallbackTitle.trim());
  return pageTitle(opts.name);
}

export function entityNoindex(seo?: SiteSeoMeta, maturity?: string): boolean {
  if (seo?.noindex) return true;
  return maturity === "in_development";
}