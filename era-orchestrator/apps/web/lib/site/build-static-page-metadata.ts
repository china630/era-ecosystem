import type { Metadata } from "next";
import type { Locale } from "@era/i18n-common";
import { buildSiteMetadata, pageTitle } from "./site-metadata";
import { fetchSitePageMeta, type SitePageKey } from "./fetch-site-page-meta";
import { fetchSiteSeoConfig } from "./fetch-site-seo-config";

export async function buildStaticPageMetadata(
  locale: Locale,
  pageKey: SitePageKey,
  path: string,
  fallback: { title: string; description: string },
): Promise<Metadata> {
  const [pageMeta, seoConfig] = await Promise.all([
    fetchSitePageMeta(pageKey, locale),
    fetchSiteSeoConfig(),
  ]);

  const title = pageMeta?.title?.trim() ? pageMeta.title : pageTitle(fallback.title);
  const description = pageMeta?.description?.trim() || fallback.description;

  return buildSiteMetadata({
    locale,
    path,
    title,
    description,
    ogImageUrl: pageMeta?.ogImageUrl,
    defaultOgImageUrl: seoConfig.defaultOgImageUrl,
    noindex: pageMeta?.noindex,
  });
}