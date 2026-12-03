import { unstable_cache } from "next/cache";
import type { SiteFaqItem } from "./site-catalog-types";

export const SITE_PAGE_KEYS = [
  "home",
  "satellites",
  "industries",
  "pricing",
  "calculator",
  "contact",
  "demo",
  "help",
  "partners",
  "status",
  "terms",
  "privacy",
] as const;

export type SitePageKey = (typeof SITE_PAGE_KEYS)[number];

export type PublicSitePageMeta = {
  pageKey: string;
  locale: string;
  title: string;
  description: string;
  ogImageUrl?: string | null;
  noindex?: boolean;
  faq?: SiteFaqItem[];
  updatedAt?: string;
};

function orchApiBase(): string {
  return (process.env.ORCH_API_INTERNAL_URL || "http://127.0.0.1:4000").replace(/\/$/, "");
}

async function fetchSitePageMetaRaw(
  pageKey: SitePageKey,
  locale: string,
): Promise<PublicSitePageMeta | null> {
  const url =
    typeof window === "undefined"
      ? `${orchApiBase()}/v1/public/site-catalog/page-meta?pageKey=${encodeURIComponent(pageKey)}&locale=${encodeURIComponent(locale)}`
      : `/api/public/site-catalog/page-meta?pageKey=${encodeURIComponent(pageKey)}&locale=${encodeURIComponent(locale)}`;
  try {
    const res = await fetch(url, { next: { revalidate: 120 } });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    return (await res.json()) as PublicSitePageMeta;
  } catch {
    return null;
  }
}

export async function fetchSitePageMeta(
  pageKey: SitePageKey,
  locale: string,
): Promise<PublicSitePageMeta | null> {
  if (typeof window !== "undefined") {
    return fetchSitePageMetaRaw(pageKey, locale);
  }
  const run = unstable_cache(
    async () => fetchSitePageMetaRaw(pageKey, locale),
    ["site-page-meta", pageKey, locale],
    { revalidate: 120, tags: ["site-page-meta"] },
  );
  return run();
}