import { unstable_cache } from "next/cache";
import type { SiteLocaleMap } from "./site-catalog-types";
import { DEFAULT_AI_CRAWLERS, DEFAULT_OG_IMAGE_PATH } from "./site-metadata";

export type SiteSeoOrganization = {
  name?: string;
  legalName?: string;
  url?: string;
  logoUrl?: string;
  sameAs?: string[];
};

export type SiteSeoRuntimeConfig = {
  defaultOgImageUrl: string;
  organization: SiteSeoOrganization;
  llmsIntro: SiteLocaleMap;
  aiCrawlersAllow: string[];
  aiCrawlersDisallow: string[];
};

const FALLBACK: SiteSeoRuntimeConfig = {
  defaultOgImageUrl: DEFAULT_OG_IMAGE_PATH,
  organization: { name: "ERA 365", url: "https://era-365.online", logoUrl: "/brand/logo.svg" },
  llmsIntro: {
    az: "ERA 365 — Azərbaycan üçün vahid biznes platforması: uçot, sənaye məhsulları və abunə.",
    ru: "ERA 365 — единая бизнес-платформа для Азербайджана: учёт, отраслевые продукты и подписка.",
    en: "ERA 365 — unified business platform for Azerbaijan: accounting, industry products, and subscriptions.",
  },
  aiCrawlersAllow: [...DEFAULT_AI_CRAWLERS],
  aiCrawlersDisallow: [],
};

function orchApiBase(): string {
  return (process.env.ORCH_API_INTERNAL_URL || "http://127.0.0.1:4000").replace(/\/$/, "");
}

function serviceToken(): string {
  return (
    process.env.SATELLITE_EVENT_SERVICE_TOKEN ||
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN ||
    ""
  );
}

async function readJsonKey<T>(key: string, fallback: T): Promise<T> {
  const api = orchApiBase();
  const token = serviceToken();
  try {
    const res = await fetch(`${api}/v1/internal/site-config/${encodeURIComponent(key)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      next: { revalidate: 300 },
    });
    if (!res.ok) return fallback;
    const body = (await res.json()) as { value?: unknown };
    return (body.value as T) ?? fallback;
  } catch {
    return fallback;
  }
}

function asOrganization(raw: unknown): SiteSeoOrganization {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return FALLBACK.organization;
  const o = raw as Record<string, unknown>;
  const sameAs = Array.isArray(o.sameAs)
    ? o.sameAs.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    : undefined;
  return {
    name: typeof o.name === "string" ? o.name : undefined,
    legalName: typeof o.legalName === "string" ? o.legalName : undefined,
    url: typeof o.url === "string" ? o.url : undefined,
    logoUrl: typeof o.logoUrl === "string" ? o.logoUrl : undefined,
    ...(sameAs?.length ? { sameAs } : {}),
  };
}

function asLocaleMap(raw: unknown, fallback: SiteLocaleMap): SiteLocaleMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;
  const o = raw as Record<string, unknown>;
  return {
    az: typeof o.az === "string" ? o.az : fallback.az,
    ru: typeof o.ru === "string" ? o.ru : fallback.ru,
    en: typeof o.en === "string" ? o.en : fallback.en,
  };
}

function asCrawlerList(raw: unknown, fallback: string[]): string[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;
  const o = raw as Record<string, unknown>;
  const allow = Array.isArray(o.allow)
    ? o.allow.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    : fallback;
  return allow.length ? allow : fallback;
}

async function fetchSiteSeoConfigRaw(): Promise<SiteSeoRuntimeConfig> {
  const [defaultOg, orgRaw, introRaw, crawlersRaw] = await Promise.all([
    readJsonKey<string>("site.seo.defaultOgImageUrl", FALLBACK.defaultOgImageUrl),
    readJsonKey<unknown>("site.seo.organization", FALLBACK.organization),
    readJsonKey<unknown>("site.llms.intro", FALLBACK.llmsIntro),
    readJsonKey<unknown>("site.seo.aiCrawlers", {
      allow: FALLBACK.aiCrawlersAllow,
      disallow: FALLBACK.aiCrawlersDisallow,
    }),
  ]);

  const organization = { ...FALLBACK.organization, ...asOrganization(orgRaw) };
  const llmsIntro = asLocaleMap(introRaw, FALLBACK.llmsIntro);
  const aiCrawlersAllow = asCrawlerList(crawlersRaw, FALLBACK.aiCrawlersAllow);
  let aiCrawlersDisallow: string[] = [];
  if (crawlersRaw && typeof crawlersRaw === "object" && !Array.isArray(crawlersRaw)) {
    const dis = (crawlersRaw as Record<string, unknown>).disallow;
    if (Array.isArray(dis)) {
      aiCrawlersDisallow = dis.filter((x): x is string => typeof x === "string");
    }
  }

  return {
    defaultOgImageUrl:
      typeof defaultOg === "string" && defaultOg.trim() ? defaultOg.trim() : FALLBACK.defaultOgImageUrl,
    organization,
    llmsIntro,
    aiCrawlersAllow,
    aiCrawlersDisallow,
  };
}

export async function fetchSiteSeoConfig(): Promise<SiteSeoRuntimeConfig> {
  if (typeof window !== "undefined") return FALLBACK;
  const run = unstable_cache(fetchSiteSeoConfigRaw, ["site-seo-config"], { revalidate: 300 });
  return run();
}