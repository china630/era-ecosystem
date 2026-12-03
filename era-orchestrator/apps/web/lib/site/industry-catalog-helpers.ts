import type {
  PublicSiteIndustry,
  PublicSiteIndustryGroup,
  SiteCatalogMaturity,
  SiteCatalogResponse,
  SiteLocaleMap,
  SiteLocaleStringList,
} from "./site-catalog-types";
import { pickSiteLocale, pickSiteLocaleList } from "./site-catalog-types";

const MATURITY_RANK: Record<SiteCatalogMaturity, number> = {
  prod: 0,
  pilot: 1,
  in_development: 2,
};

export function industryMaturityRank(m: SiteCatalogMaturity): number {
  return MATURITY_RANK[m] ?? 1;
}

export function sortIndustriesByMaturity(list: PublicSiteIndustry[]): PublicSiteIndustry[] {
  return [...list].sort((a, b) => {
    const dr = industryMaturityRank(a.maturity) - industryMaturityRank(b.maturity);
    if (dr !== 0) return dr;
    return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
  });
}

export function industryBelongsToGroup(ind: PublicSiteIndustry, groupSlug: string): boolean {
  if (ind.groupSlug === groupSlug) return true;
  return (ind.alsoGroupSlugs ?? []).includes(groupSlug);
}

export function industriesInGroup(
  catalog: SiteCatalogResponse,
  groupSlug: string,
): PublicSiteIndustry[] {
  const list = catalog.industries.filter((ind) => industryBelongsToGroup(ind, groupSlug));
  return sortIndustriesByMaturity(list);
}

export function sortedIndustryGroups(
  catalog: SiteCatalogResponse,
): PublicSiteIndustryGroup[] {
  const groups = [...(catalog.industryGroups ?? [])];
  groups.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  return groups;
}

export function groupForIndustry(
  catalog: SiteCatalogResponse,
  ind: PublicSiteIndustry,
): PublicSiteIndustryGroup | null {
  const slug = ind.groupSlug;
  if (!slug) return null;
  return (catalog.industryGroups ?? []).find((g) => g.slug === slug) ?? null;
}

export function pickIndustryStrings(
  field: SiteLocaleMap[] | SiteLocaleStringList | undefined,
  locale: string,
  max = 3,
): string[] {
  if (!field) return [];
  if (Array.isArray(field)) {
    return (field as Array<string | SiteLocaleMap>)
      .map((item) => {
        if (typeof item === "string") return item.trim();
        return pickSiteLocale(item, locale).trim();
      })
      .filter(Boolean)
      .slice(0, max);
  }
  return pickSiteLocaleList(field, locale).slice(0, max);
}

export function resolveIndustryCanonicalSlug(
  catalog: SiteCatalogResponse,
  slug: string,
): string | null {
  const direct = catalog.industries.find((i) => i.slug === slug);
  if (direct) return direct.slug;
  for (const ind of catalog.industries) {
    const aliases = ind.slugAliases ?? [];
    if (aliases.includes(slug)) return ind.slug;
  }
  if (slug === "leasing-nbco") {
    const nbco = catalog.industries.find((i) => i.slug === "nbco-mfi");
    if (nbco) return nbco.slug;
  }
  return null;
}

export function similarIndustries(
  catalog: SiteCatalogResponse,
  industry: PublicSiteIndustry,
  limit = 3,
): PublicSiteIndustry[] {
  const groupSlug = industry.groupSlug;
  if (!groupSlug) return [];
  return industriesInGroup(catalog, groupSlug)
    .filter((i) => i.slug !== industry.slug && i.maturity !== "in_development")
    .slice(0, limit);
}

export function footerIndustriesByGroup(catalog: SiteCatalogResponse): Array<{
  group: PublicSiteIndustryGroup;
  industries: PublicSiteIndustry[];
}> {
  const groups = sortedIndustryGroups(catalog);
  return groups
    .map((group) => ({
      group,
      industries: industriesInGroup(catalog, group.slug).filter(
        (i) => i.maturity === "prod" || i.maturity === "pilot",
      ),
    }))
    .filter((row) => row.industries.length > 0);
}