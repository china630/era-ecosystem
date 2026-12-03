import type { MetadataRoute } from "next";
import { DEFAULT_AI_CRAWLERS, PUBLIC_DISALLOW_PATHS } from "../lib/site/site-metadata";
import { fetchSiteSeoConfig } from "../lib/site/fetch-site-seo-config";
import { SITE_HOST } from "../lib/site/site-origins";

const DISALLOW = [...PUBLIC_DISALLOW_PATHS];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const seo = await fetchSiteSeoConfig();
  const crawlers = seo.aiCrawlersAllow.length ? seo.aiCrawlersAllow : [...DEFAULT_AI_CRAWLERS];
  const rules: MetadataRoute.Robots["rules"] = [
    {
      userAgent: "*",
      allow: "/",
      disallow: DISALLOW,
    },
    ...crawlers.map((userAgent) => ({
      userAgent,
      allow: "/",
      disallow: DISALLOW,
    })),
  ];

  return {
    rules,
    sitemap: `https://${SITE_HOST}/sitemap.xml`,
    host: `https://${SITE_HOST}`,
  };
}