import fs from "node:fs";
import path from "node:path";
import type { Prisma, PrismaClient } from "../../../generated/client";
import type { SiteCatalogMaturity, SiteCatalogVisibility } from "../../../generated/client";
import {
  CAPACITY_DRIVERS,
  CLINIC_MODULE_CAPACITY,
  inferSatelliteKeyFromModuleKey,
} from "./pricing-catalog-canon";

type LocaleMap = { az?: string; ru?: string; en?: string };
type LocaleListMap = { az?: string[]; ru?: string[]; en?: string[] };

type ContentSource = { path?: string; heading?: string; note?: string };

type SiteContentV4File = {
  products: Record<string, ProductSeed>;
  modules: Record<string, ModuleSeed>;
  taxonomy: { groups: GroupSeed[] };
  industries: Record<string, IndustryContentSeed>;
  presets: PresetContentSeed[];
  pageMeta: Record<
    string,
    Record<string, { title: string; description: string; contentSources?: ContentSource[] }>
  >;
  catalogOps?: {
    hideIndustrySlugs?: string[];
    ensureIndustries?: Array<{
      slug: string;
      slugAliases?: string[];
      visibility?: SiteCatalogVisibility;
    }>;
  };
};

type ProductSeed = {
  satelliteKey: string;
  tagline?: LocaleMap;
  summary?: LocaleMap;
  descriptions?: LocaleMap;
  features?: LocaleListMap;
  audience?: LocaleMap;
  faq?: unknown[];
  seo?: Record<string, unknown>;
  contentStatus?: string;
  contentSources?: ContentSource[];
};

type ModuleSeed = {
  names?: LocaleMap;
  descriptions?: LocaleMap;
  priceModel?: string;
  priceUnit?: LocaleMap;
  priceNote?: LocaleMap;
  features?: LocaleListMap;
  contentStatus?: string;
  contentSources?: ContentSource[];
};

type GroupSeed = {
  slug: string;
  sortOrder?: number;
  names?: LocaleMap;
  descriptions?: LocaleMap;
  visibility?: SiteCatalogVisibility;
  contentStatus?: string;
  contentSources?: ContentSource[];
};

type IndustryContentSeed = {
  slug: string;
  groupSlug?: string | null;
  alsoGroupSlugs?: string[];
  sortOrder?: number;
  maturityOverride?: string | null;
  names?: LocaleMap;
  descriptions?: LocaleMap;
  tagline?: LocaleMap;
  body?: LocaleMap;
  summary?: LocaleMap;
  pains?: unknown[];
  solutions?: unknown[];
  faq?: unknown[];
  seo?: Record<string, unknown>;
  servedNow?: LocaleMap;
  slugAliases?: string[];
  visibility?: SiteCatalogVisibility;
  contentStatus?: string;
  contentSources?: ContentSource[];
};

type PresetContentSeed = {
  slug: string;
  industrySlug: string;
  names?: LocaleMap;
  descriptions?: LocaleMap;
  contentStatus?: string;
  contentSources?: ContentSource[];
};

const DATA_FILE = path.join(
  __dirname,
  "../../data/site-content-v4.json",
);

const CAPACITY_UNIT_LABEL: Record<
  string,
  { az: string; ru: string; en: string }
> = {
  room: { az: "otaq", ru: "номер", en: "room" },
  pos: { az: "POS", ru: "POS", en: "POS" },
  register: { az: "kassa", ru: "касса", en: "register" },
  bay: { az: "xidmət nöqtəsi", ru: "пост", en: "bay" },
  vehicle: { az: "nəqliyyat", ru: "ТС", en: "vehicle" },
  site: { az: "obyekt", ru: "объект", en: "site" },
  warehouse: { az: "anbar", ru: "склад", en: "warehouse" },
  seat: { az: "oturacaq", ru: "место", en: "seat" },
  branch: { az: "filial", ru: "филиал", en: "branch" },
  bed: { az: "çarpayı", ru: "койка", en: "bed" },
};

function isJsonEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).every((v) => {
      if (typeof v === "string") return v.trim().length === 0;
      if (Array.isArray(v)) return v.length === 0;
      return v === null || v === undefined;
    });
  }
  return false;
}

function localeMapEmpty(m: unknown): boolean {
  return isJsonEmpty(m);
}

function mergeLocaleMap(
  existing: unknown,
  incoming: LocaleMap | undefined,
): LocaleMap | undefined {
  if (!incoming || localeMapEmpty(incoming)) return undefined;
  const cur = (existing ?? {}) as LocaleMap;
  const patch: LocaleMap = {};
  for (const key of ["az", "ru", "en"] as const) {
    if (!cur[key] && incoming[key]) patch[key] = incoming[key];
  }
  return Object.keys(patch).length > 0 ? patch : undefined;
}

function mergeLocaleListMap(
  existing: unknown,
  incoming: LocaleListMap | undefined,
): LocaleListMap | undefined {
  if (!incoming || isJsonEmpty(incoming)) return undefined;
  const cur = (existing ?? {}) as LocaleListMap;
  const patch: LocaleListMap = {};
  for (const key of ["az", "ru", "en"] as const) {
    const curList = cur[key] ?? [];
    const incList = incoming[key] ?? [];
    if (curList.length === 0 && incList.length > 0) patch[key] = incList;
  }
  return Object.keys(patch).length > 0 ? patch : undefined;
}

function loadContentFile(): SiteContentV4File {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error(`site-content-v4.json missing: ${DATA_FILE}`);
  }
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  return JSON.parse(raw) as SiteContentV4File;
}

function capacityNoteFromCanon(
  moduleKey: string,
  satelliteKey: string | null,
): LocaleMap | undefined {
  const clinicCap = CLINIC_MODULE_CAPACITY.find((c) => c.moduleKey === moduleKey);
  if (clinicCap) {
    const u = CAPACITY_UNIT_LABEL[clinicCap.unit] ?? CAPACITY_UNIT_LABEL.room;
    return {
      az: `${clinicCap.included} ${u.az} daxildir, əlavəsi ${clinicCap.unitAzn} AZN`,
      ru: `${clinicCap.included} ${u.ru} включено, далее ${clinicCap.unitAzn} AZN`,
      en: `${clinicCap.included} ${u.en} included, then ${clinicCap.unitAzn} AZN`,
    };
  }
  if (!satelliteKey) return undefined;
  const gate = CAPACITY_DRIVERS.find((d) => d.satelliteKey === satelliteKey);
  if (!gate) return undefined;
  if (moduleKey === satelliteKey || moduleKey.startsWith("industry_")) {
    const u = CAPACITY_UNIT_LABEL[gate.unit] ?? { az: gate.unit, ru: gate.unit, en: gate.unit };
    return {
      az: `${gate.includedInGate} ${u.az} daxildir, əlavəsi ${gate.unitAzn} AZN`,
      ru: `${gate.includedInGate} ${u.ru} включено, далее ${gate.unitAzn} AZN`,
      en: `${gate.includedInGate} ${u.en} included, then ${gate.unitAzn} AZN`,
    };
  }
  return undefined;
}

function inferPriceModel(moduleKey: string, seed?: ModuleSeed): string {
  if (seed?.priceModel) return seed.priceModel;
  if (moduleKey === "platform_payments") return "take_rate";
  if (moduleKey === "platform_onsite_visit") return "one_shot";
  if (moduleKey.startsWith("platform_workforce")) return "per_person";
  if (moduleKey.startsWith("industry_")) return "gate";
  if (CLINIC_MODULE_CAPACITY.some((c) => c.moduleKey === moduleKey)) return "capacity";
  return "fixed";
}

function asMaturity(v: string | null | undefined): SiteCatalogMaturity | null {
  if (v === "prod" || v === "pilot" || v === "in_development") return v;
  return null;
}

async function seedGroups(
  prisma: PrismaClient,
  groups: GroupSeed[],
): Promise<void> {
  for (const g of groups) {
    const existing = await prisma.siteIndustryGroup.findUnique({
      where: { slug: g.slug },
    });
    if (!existing) {
      await prisma.siteIndustryGroup.create({
        data: {
          slug: g.slug,
          sortOrder: g.sortOrder ?? 0,
          names: (g.names ?? {}) as Prisma.InputJsonValue,
          descriptions: (g.descriptions ?? {}) as Prisma.InputJsonValue,
          visibility: g.visibility ?? "VISIBLE",
        },
      });
      continue;
    }
    const patch: Prisma.SiteIndustryGroupUpdateInput = {};
    if (localeMapEmpty(existing.names) && !localeMapEmpty(g.names))
      patch.names = g.names as Prisma.InputJsonValue;
    if (localeMapEmpty(existing.descriptions) && !localeMapEmpty(g.descriptions))
      patch.descriptions = g.descriptions as Prisma.InputJsonValue;
    if (existing.sortOrder === 0 && (g.sortOrder ?? 0) > 0)
      patch.sortOrder = g.sortOrder;
    if (Object.keys(patch).length > 0) {
      await prisma.siteIndustryGroup.update({ where: { slug: g.slug }, data: patch });
    }
  }
}

async function seedProductProfiles(
  prisma: PrismaClient,
  products: Record<string, ProductSeed>,
): Promise<void> {
  for (const product of Object.values(products)) {
    const existing = await prisma.satellitePublicProfile.findUnique({
      where: { satelliteKey: product.satelliteKey },
    });
    if (!existing) continue;

    const patch: Prisma.SatellitePublicProfileUpdateInput = {};
    const tagline = mergeLocaleMap(existing.tagline, product.tagline);
    const summary = mergeLocaleMap(existing.summary, product.summary);
    const descriptions = mergeLocaleMap(existing.descriptions, product.descriptions);
    const audience = mergeLocaleMap(existing.audience, product.audience);
    const features = mergeLocaleListMap(existing.features, product.features);
    if (tagline) patch.tagline = tagline as Prisma.InputJsonValue;
    if (summary) patch.summary = summary as Prisma.InputJsonValue;
    if (descriptions) patch.descriptions = descriptions as Prisma.InputJsonValue;
    if (audience) patch.audience = audience as Prisma.InputJsonValue;
    if (features) patch.features = features as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.faq) && product.faq?.length)
      patch.faq = product.faq as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.seo) && !isJsonEmpty(product.seo))
      patch.seo = product.seo as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.contentSources) && product.contentSources?.length)
      patch.contentSources = product.contentSources as Prisma.InputJsonValue;
    if (
      existing.contentStatus !== "approved" &&
      product.contentStatus &&
      existing.contentStatus === "draft"
    ) {
      patch.contentStatus = product.contentStatus;
    }
    if (Object.keys(patch).length > 0) {
      await prisma.satellitePublicProfile.update({
        where: { satelliteKey: product.satelliteKey },
        data: patch,
      });
    }
  }
}

async function seedModuleProfiles(
  prisma: PrismaClient,
  modules: Record<string, ModuleSeed>,
): Promise<void> {
  for (const [moduleKey, row] of Object.entries(modules)) {
    const existing = await prisma.pricingModulePublicProfile.findUnique({
      where: { moduleKey },
    });
    if (!existing) continue;

    const satelliteKey = inferSatelliteKeyFromModuleKey(moduleKey);
    const priceModel = inferPriceModel(moduleKey, row);
    const canonNote = capacityNoteFromCanon(moduleKey, satelliteKey);
    const priceNote =
      mergeLocaleMap(existing.priceNote, row.priceNote) ??
      (localeMapEmpty(existing.priceNote) ? canonNote : undefined);

    const patch: Prisma.PricingModulePublicProfileUpdateInput = {};
    const names = mergeLocaleMap(existing.names, row.names);
    const descriptions = mergeLocaleMap(existing.descriptions, row.descriptions);
  if (names) patch.names = names as Prisma.InputJsonValue;
    if (descriptions) patch.descriptions = descriptions as Prisma.InputJsonValue;
    if (!existing.priceModel || existing.priceModel === "fixed") {
      if (priceModel !== "fixed") patch.priceModel = priceModel;
      else if (row.priceModel && row.priceModel !== existing.priceModel)
        patch.priceModel = row.priceModel;
    }
    const priceUnit = mergeLocaleMap(existing.priceUnit, row.priceUnit);
    if (priceUnit) patch.priceUnit = priceUnit as Prisma.InputJsonValue;
    if (priceNote) patch.priceNote = priceNote as Prisma.InputJsonValue;
    const features = mergeLocaleListMap(existing.features, row.features);
    if (features) patch.features = features as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.contentSources) && row.contentSources?.length)
      patch.contentSources = row.contentSources as Prisma.InputJsonValue;
    if (
      existing.contentStatus !== "approved" &&
      row.contentStatus &&
      existing.contentStatus === "draft"
    ) {
      patch.contentStatus = row.contentStatus;
    }
    if (Object.keys(patch).length > 0) {
      await prisma.pricingModulePublicProfile.update({
        where: { moduleKey },
        data: patch,
      });
    }
  }
}

async function seedIndustriesContent(
  prisma: PrismaClient,
  industries: Record<string, IndustryContentSeed>,
  ops: SiteContentV4File["catalogOps"],
): Promise<void> {
  const hide = new Set(ops?.hideIndustrySlugs ?? []);
  for (const row of Object.values(industries)) {
    let existing = await prisma.siteIndustry.findUnique({ where: { slug: row.slug } });

    if (!existing) {
      await prisma.siteIndustry.create({
        data: {
          slug: row.slug,
          sortOrder: row.sortOrder ?? 999,
          names: (row.names ?? {}) as Prisma.InputJsonValue,
          descriptions: (row.descriptions ?? {}) as Prisma.InputJsonValue,
          tagline: (row.tagline ?? {}) as Prisma.InputJsonValue,
          body: (row.body ?? {}) as Prisma.InputJsonValue,
          summary: (row.summary ?? {}) as Prisma.InputJsonValue,
          pains: (row.pains ?? []) as Prisma.InputJsonValue,
          solutions: (row.solutions ?? []) as Prisma.InputJsonValue,
          faq: (row.faq ?? []) as Prisma.InputJsonValue,
          seo: (row.seo ?? {}) as Prisma.InputJsonValue,
          servedNow: (row.servedNow ?? {}) as Prisma.InputJsonValue,
          slugAliases: (row.slugAliases ?? []) as Prisma.InputJsonValue,
          alsoGroupSlugs: (row.alsoGroupSlugs ?? []) as Prisma.InputJsonValue,
          groupSlug: row.groupSlug ?? null,
          maturityOverride: asMaturity(row.maturityOverride ?? undefined),
          visibility: row.visibility ?? "VISIBLE",
          contentStatus: row.contentStatus ?? "draft",
          contentSources: (row.contentSources ?? []) as Prisma.InputJsonValue,
        },
      });
      existing = await prisma.siteIndustry.findUnique({ where: { slug: row.slug } });
    }

    if (!existing) continue;

    const patch: Prisma.SiteIndustryUncheckedUpdateInput = {};
    if (!existing.groupSlug && row.groupSlug) patch.groupSlug = row.groupSlug;
    if (isJsonEmpty(existing.alsoGroupSlugs) && row.alsoGroupSlugs?.length)
      patch.alsoGroupSlugs = row.alsoGroupSlugs as Prisma.InputJsonValue;
    if (!existing.maturityOverride && row.maturityOverride)
      patch.maturityOverride = asMaturity(row.maturityOverride);
    const names = mergeLocaleMap(existing.names, row.names);
    const descriptions = mergeLocaleMap(existing.descriptions, row.descriptions);
    const summary = mergeLocaleMap(existing.summary, row.summary);
    const tagline = mergeLocaleMap(existing.tagline, row.tagline);
    const body = mergeLocaleMap(existing.body, row.body);
    const servedNow = mergeLocaleMap(existing.servedNow, row.servedNow);
    if (names) patch.names = names as Prisma.InputJsonValue;
    if (descriptions) patch.descriptions = descriptions as Prisma.InputJsonValue;
    if (summary) patch.summary = summary as Prisma.InputJsonValue;
    if (tagline) patch.tagline = tagline as Prisma.InputJsonValue;
    if (body) patch.body = body as Prisma.InputJsonValue;
    if (servedNow) patch.servedNow = servedNow as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.pains) && row.pains?.length)
      patch.pains = row.pains as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.solutions) && row.solutions?.length)
      patch.solutions = row.solutions as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.faq) && row.faq?.length)
      patch.faq = row.faq as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.seo) && !isJsonEmpty(row.seo))
      patch.seo = row.seo as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.slugAliases) && row.slugAliases?.length)
      patch.slugAliases = row.slugAliases as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.contentSources) && row.contentSources?.length)
      patch.contentSources = row.contentSources as Prisma.InputJsonValue;
    if (
      existing.contentStatus !== "approved" &&
      row.contentStatus &&
      existing.contentStatus === "draft"
    ) {
      patch.contentStatus = row.contentStatus;
    }
    if (existing.sortOrder === 0 && (row.sortOrder ?? 0) > 0)
      patch.sortOrder = row.sortOrder;

    if (hide.has(row.slug)) patch.visibility = "HIDDEN";

    if (Object.keys(patch).length > 0) {
      await prisma.siteIndustry.update({ where: { slug: row.slug }, data: patch });
    }
  }

  for (const ensure of ops?.ensureIndustries ?? []) {
    const row = industries[ensure.slug];
    const existing = await prisma.siteIndustry.findUnique({ where: { slug: ensure.slug } });
    if (!existing) {
      await prisma.siteIndustry.create({
        data: {
          slug: ensure.slug,
          sortOrder: row?.sortOrder ?? 999,
          names: (row?.names ?? {}) as Prisma.InputJsonValue,
          descriptions: (row?.descriptions ?? {}) as Prisma.InputJsonValue,
          summary: (row?.summary ?? {}) as Prisma.InputJsonValue,
          groupSlug: row?.groupSlug ?? null,
          slugAliases: (ensure.slugAliases ?? row?.slugAliases ?? []) as Prisma.InputJsonValue,
          visibility: ensure.visibility ?? "VISIBLE",
          contentStatus: "draft",
          contentSources: (row?.contentSources ?? []) as Prisma.InputJsonValue,
        },
      });
      continue;
    }
    const patch: Prisma.SiteIndustryUncheckedUpdateInput = {};
    const aliases = [
      ...new Set([...(ensure.slugAliases ?? []), ...(row?.slugAliases ?? [])]),
    ];
    if (isJsonEmpty(existing.slugAliases) && aliases.length)
      patch.slugAliases = aliases as Prisma.InputJsonValue;
    if (ensure.visibility) patch.visibility = ensure.visibility;
    if (Object.keys(patch).length > 0) {
      await prisma.siteIndustry.update({ where: { slug: ensure.slug }, data: patch });
    }
  }

  if (hide.has("leasing-nbco")) {
    await prisma.siteIndustry.updateMany({
      where: { slug: "leasing-nbco" },
      data: { visibility: "HIDDEN" },
    });
  }
}

async function seedPresetContent(
  prisma: PrismaClient,
  presets: PresetContentSeed[],
): Promise<void> {
  for (const p of presets) {
    const existing = await prisma.siteIndustryPreset.findUnique({
      where: { slug: p.slug },
    });
    if (!existing) continue;
    const patch: Prisma.SiteIndustryPresetUpdateInput = {};
    const names = mergeLocaleMap(existing.names, p.names);
    const descriptions = mergeLocaleMap(existing.descriptions, p.descriptions);
    if (names) patch.names = names as Prisma.InputJsonValue;
    if (descriptions) patch.descriptions = descriptions as Prisma.InputJsonValue;
    if (isJsonEmpty(existing.contentSources) && p.contentSources?.length)
      patch.contentSources = p.contentSources as Prisma.InputJsonValue;
    if (Object.keys(patch).length > 0) {
      await prisma.siteIndustryPreset.update({ where: { slug: p.slug }, data: patch });
    }
  }
}

async function seedPageMeta(
  prisma: PrismaClient,
  pageMeta: SiteContentV4File["pageMeta"],
): Promise<void> {
  for (const [pageKey, byLocale] of Object.entries(pageMeta)) {
    for (const [locale, row] of Object.entries(byLocale)) {
      if (!row?.title?.trim()) continue;
      const existing = await prisma.sitePageMeta.findUnique({
        where: { pageKey_locale: { pageKey, locale } },
      });
      if (!existing) {
        await prisma.sitePageMeta.create({
          data: {
            pageKey,
            locale,
            title: row.title,
            description: row.description ?? "",
          },
        });
        continue;
      }
      const patch: Prisma.SitePageMetaUpdateInput = {};
      if (!existing.title?.trim()) patch.title = row.title;
      if (!existing.description?.trim() && row.description)
        patch.description = row.description;
      if (Object.keys(patch).length > 0) {
        await prisma.sitePageMeta.update({
          where: { pageKey_locale: { pageKey, locale } },
          data: patch,
        });
      }
    }
  }
}

/** Fill-if-empty marketing content from site-content-v4.json (§4A). */
export async function seedSiteContentV4(prisma: PrismaClient): Promise<void> {
  const data = loadContentFile();
  await seedGroups(prisma, data.taxonomy?.groups ?? []);
  await seedProductProfiles(prisma, data.products ?? {});
  await seedModuleProfiles(prisma, data.modules ?? {});
  await seedIndustriesContent(prisma, data.industries ?? {}, data.catalogOps);
  await seedPresetContent(prisma, data.presets ?? []);
  await seedPageMeta(prisma, data.pageMeta ?? {});
}