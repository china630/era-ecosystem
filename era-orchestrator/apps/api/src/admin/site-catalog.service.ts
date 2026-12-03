import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import {
  Prisma,
  seedSiteCatalog,
  seedSiteArchitectureEdges,
  ensureAutoArchitectureEdges,
  seedSiteIndustryPresets,
  seedSiteContentV4,
  type SiteCatalogMaturity,
  type SiteCatalogVisibility,
  type SiteIndustryItemRole,
} from "@era365/database";

import { PrismaService } from "../prisma/prisma.service";
import { SystemConfigService } from "../system-config/system-config.service";

type LocaleMap = { az?: string; ru?: string; en?: string };

function asLocaleMap(value: unknown): LocaleMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const o = value as Record<string, unknown>;
  return {
    ...(typeof o.az === "string" ? { az: o.az } : {}),
    ...(typeof o.ru === "string" ? { ru: o.ru } : {}),
    ...(typeof o.en === "string" ? { en: o.en } : {}),
  };
}

function pickLocale(map: LocaleMap, locale?: string): string {
  const loc = (locale ?? "").toLowerCase();
  if (loc === "en" && map.en) return map.en;
  if (loc === "ru" && map.ru) return map.ru;
  if (loc === "az" && map.az) return map.az;
  return map.az || map.ru || map.en || "";
}

function isContentApproved(status: string | null | undefined): boolean {
  return status === "approved";
}

function asLocaleStringList(value: unknown): {
  az?: string[];
  ru?: string[];
  en?: string[];
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const o = value as Record<string, unknown>;
  const pick = (key: string): string[] | undefined => {
    const v = o[key];
    if (!Array.isArray(v)) return undefined;
    return v.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
  };
  return { az: pick("az"), ru: pick("ru"), en: pick("en") };
}

function pickLocaleStringList(
  map: ReturnType<typeof asLocaleStringList>,
  locale?: string,
): string[] {
  const loc = (locale ?? "").toLowerCase();
  const list =
    (loc === "en" ? map.en : loc === "ru" ? map.ru : map.az) ??
    map.az ??
    map.ru ??
    map.en ??
    [];
  return list;
}

function asFaqItems(value: unknown): Array<{ q: LocaleMap; a: LocaleMap }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const o = raw as Record<string, unknown>;
    return [{ q: asLocaleMap(o.q), a: asLocaleMap(o.a) }];
  });
}

@Injectable()
export class SiteCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly systemConfig: SystemConfigService,
  ) {}

  private async ensureSeeded() {
    const n = await this.prisma.satellitePublicProfile.count();
    if (n === 0) {
      await seedSiteCatalog(this.prisma);
    }
    const edges = await this.prisma.siteArchitectureEdge.count();
    if (edges === 0) {
      await seedSiteArchitectureEdges(this.prisma);
      await ensureAutoArchitectureEdges(this.prisma);
    }
    const presets = await this.prisma.siteIndustryPreset.count();
    if (presets === 0) {
      await seedSiteIndustryPresets(this.prisma);
    }
    await seedSiteContentV4(this.prisma);
  }

  private async bumpCatalogCache() {
    const raw = await this.systemConfig.getJson("site.catalog_cache_version");
    const current =
      typeof raw === "number"
        ? raw
        : typeof raw === "string"
          ? Number.parseInt(raw, 10) || 0
          : 0;
    await this.systemConfig.setJson("site.catalog_cache_version", current + 1);
  }

  private resolveIndustryMaturity(
    override: SiteCatalogMaturity | null,
    items: Array<{
      role: SiteIndustryItemRole;
      satellite: { publicProfile: { maturity: SiteCatalogMaturity } | null };
      moduleKey: string;
    }>,
    moduleMaturityByKey: Map<string, SiteCatalogMaturity | null>,
  ): SiteCatalogMaturity {
    if (override) return override;
    for (const item of items) {
      if (item.role !== "C") continue;
      if (item.moduleKey) {
        const m = moduleMaturityByKey.get(item.moduleKey);
        if (m === "pilot") return "pilot";
      }
      if (item.satellite.publicProfile?.maturity === "pilot") return "pilot";
    }
    return "prod";
  }

  async getPublicCatalog(locale?: string) {
    await this.ensureSeeded();
    const [profiles, modules, industries, moduleProfiles, edgeRows, presetRows, industryGroupRows] =
      await Promise.all([
      this.prisma.satellitePublicProfile.findMany({
        where: { visibility: "VISIBLE", showOnSite: true },
        include: { satellite: { select: { key: true, name: true } } },
        orderBy: [{ sortOrder: "asc" }, { publicSlug: "asc" }],
      }),
      this.prisma.pricingModule.findMany({
        where: {
          publicProfile: { is: { visibility: "VISIBLE" } },
        },
        include: { publicProfile: true },
        orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
      }),
      this.prisma.siteIndustry.findMany({
        where: { visibility: "VISIBLE" },
        include: {
          items: {
            orderBy: { sortOrder: "asc" },
            include: {
              satellite: {
                select: {
                  key: true,
                  name: true,
                  publicProfile: true,
                },
              },
            },
          },
        },
        orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
      }),
      this.prisma.pricingModulePublicProfile.findMany({
        select: { moduleKey: true, maturity: true },
      }),
      this.prisma.siteArchitectureEdge.findMany({
        where: { visibility: "VISIBLE" },
        orderBy: [{ sortOrder: "asc" }, { fromKey: "asc" }, { toKey: "asc" }],
      }),
      this.prisma.siteIndustryPreset.findMany({
        where: { visibility: "VISIBLE" },
        orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
      }),
      this.prisma.siteIndustryGroup.findMany({
        where: { visibility: "VISIBLE" },
        orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
      }),
    ]);

    const moduleMaturity = new Map(
      moduleProfiles.map((m) => [m.moduleKey, m.maturity]),
    );

    const satellites = profiles.map((p) => {
      const names = asLocaleMap(p.names);
      const descriptions = asLocaleMap(p.descriptions);
      const tagline = asLocaleMap(p.tagline);
      const approved = isContentApproved(p.contentStatus);
      const summaryMap = asLocaleMap(p.summary);
      const audienceMap = asLocaleMap(p.audience);
      const featuresList = asLocaleStringList(p.features);
      return {
        satelliteKey: p.satelliteKey,
        publicSlug: p.publicSlug,
        kind: p.kind,
        maturity: p.maturity,
        sortOrder: p.sortOrder,
        imageUrl: p.imageUrl,
        name: pickLocale(names, locale) || p.satellite.name,
        description: pickLocale(descriptions, locale),
        tagline: pickLocale(tagline, locale),
        names,
        descriptions,
        taglineLocales: tagline,
        body: asLocaleMap(p.body),
        contentStatus: approved ? ("approved" as const) : ("draft" as const),
        ...(approved
          ? {
              summary: pickLocale(summaryMap, locale),
              features: pickLocaleStringList(featuresList, locale),
              audience: pickLocale(audienceMap, locale),
              faq: asFaqItems(p.faq),
              seo:
                p.seo && typeof p.seo === "object" && !Array.isArray(p.seo)
                  ? p.seo
                  : {},
            }
          : {}),
        modules: modules
          .filter((m) => m.satelliteKey === p.satelliteKey)
          .map((m) => this.serializeModule(m, locale)),
      };
    });

    const industryItems = industries.map((ind) => {
      const names = asLocaleMap(ind.names);
      const descriptions = asLocaleMap(ind.descriptions);
      const approved = isContentApproved(ind.contentStatus);
      const maturity = this.resolveIndustryMaturity(
        ind.maturityOverride,
        ind.items,
        moduleMaturity,
      );
      const alsoGroupSlugs = Array.isArray(ind.alsoGroupSlugs)
        ? ind.alsoGroupSlugs.filter((s): s is string => typeof s === "string" && s.length > 0)
        : [];
      const slugAliases = Array.isArray(ind.slugAliases)
        ? ind.slugAliases.filter((s): s is string => typeof s === "string" && s.length > 0)
        : [];
      return {
        slug: ind.slug,
        maturity,
        sortOrder: ind.sortOrder,
        imageUrl: ind.imageUrl,
        name: pickLocale(names, locale) || ind.slug,
        description: pickLocale(descriptions, locale),
        names,
        descriptions,
        body: asLocaleMap(ind.body),
        groupSlug: ind.groupSlug ?? null,
        alsoGroupSlugs,
        slugAliases,
        contentStatus: approved ? ("approved" as const) : ("draft" as const),
        ...(approved
          ? {
              summary: pickLocale(asLocaleMap(ind.summary), locale),
              pains: ind.pains,
              solutions: ind.solutions,
              faq: asFaqItems(ind.faq),
              seo:
                ind.seo && typeof ind.seo === "object" && !Array.isArray(ind.seo)
                  ? ind.seo
                  : {},
              servedNow: asLocaleMap(ind.servedNow),
            }
          : {}),
        calcPrefill: ind.calcPrefill,
        items: ind.items
          .filter((it) => {
            const vis = it.satellite.publicProfile?.visibility;
            return !vis || vis === "VISIBLE";
          })
          .map((it) => {
            const sp = it.satellite.publicProfile;
            const namesSp = asLocaleMap(sp?.names);
            let itemMaturity = sp?.maturity ?? ("prod" as SiteCatalogMaturity);
            if (it.moduleKey) {
              const mm = moduleMaturity.get(it.moduleKey);
              if (mm) itemMaturity = mm;
            }
            return {
              satelliteKey: it.satelliteKey,
              moduleKey: it.moduleKey || null,
              role: it.role,
              sortOrder: it.sortOrder,
              publicSlug: sp?.publicSlug ?? null,
              name:
                pickLocale(namesSp, locale) ||
                it.satellite.name ||
                it.satelliteKey,
              maturity: itemMaturity,
            };
          }),
      };
    });

    const edges = edgeRows.map((e) => {
      const labels = asLocaleMap(e.labels);
      return {
        fromKey: e.fromKey,
        toKey: e.toKey,
        kind: e.kind,
        realizationStatus: e.realizationStatus,
        sortOrder: e.sortOrder,
        label: pickLocale(labels, locale),
        labels,
      };
    });

    const cacheVersion = await this.systemConfig.getJson(
      "site.catalog_cache_version",
    );

    const asStr = async (key: string, fallback = "") => {
      const raw = await this.systemConfig.getJson(key);
      return typeof raw === "string" && raw.trim() ? raw.trim() : fallback;
    };
    const contactPhone = await asStr("site.contact_phone", "+994 77 350 70 70");
    const contactPhoneE164 = await asStr(
      "site.contact_phone_e164",
      "+994773507070",
    );
    const contactEmail = await asStr(
      "site.contact_email",
      "chingiz@era-365.online",
    );
    const contactAddress = await asStr("site.contact_address");
    const legalName = await asStr("site.legal_name");
    const voen = await asStr("site.voen");

    const industryPresets = presetRows.map((p) => {
      const names = asLocaleMap(p.names);
      const descriptions = asLocaleMap(p.descriptions);
      const scaleRaw = Array.isArray(p.scalePresets) ? p.scalePresets : [];
      const scalePresets = scaleRaw
        .flatMap((raw) => {
          if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
          const s = raw as Record<string, unknown>;
          const sn = asLocaleMap(s.names);
          const key = typeof s.key === "string" ? s.key : "";
          if (!key) return [];
          return [
            {
              key,
              name: pickLocale(sn, locale) || key,
              names: sn,
              capacity:
                s.capacity &&
                typeof s.capacity === "object" &&
                !Array.isArray(s.capacity)
                  ? (s.capacity as Record<string, number>)
                  : {},
            },
          ];
        });
      const prefill =
        p.calcPrefill && typeof p.calcPrefill === "object" && !Array.isArray(p.calcPrefill)
          ? (p.calcPrefill as {
              foundation?: boolean;
              moduleKeys?: string[];
              capacity?: Record<string, number>;
            })
          : {};
      return {
        slug: p.slug,
        industrySlug: p.industrySlug,
        sortOrder: p.sortOrder,
        isDefault: p.isDefault,
        name: pickLocale(names, locale) || p.slug,
        description: pickLocale(descriptions, locale),
        names,
        descriptions,
        maturity: p.maturity ?? null,
        calcPrefill: {
          foundation: prefill.foundation,
          moduleKeys: Array.isArray(prefill.moduleKeys) ? prefill.moduleKeys : [],
          capacity: prefill.capacity ?? {},
        },
        scalePresets,
      };
    });

    const industryGroups = industryGroupRows.map((g) => {
      const names = asLocaleMap(g.names);
      const descriptions = asLocaleMap(g.descriptions);
      return {
        slug: g.slug,
        name: pickLocale(names, locale) || g.slug,
        names,
        descriptions,
        sortOrder: g.sortOrder,
      };
    });

    return {
      cacheVersion: typeof cacheVersion === "number" ? cacheVersion : 0,
      satellites,
      industries: industryItems,
      industryPresets,
      industryGroups,
      edges,
      contact: {
        phoneDisplay: contactPhone,
        phoneE164: contactPhoneE164,
        whatsappUrl: `https://wa.me/${contactPhoneE164.replace(/\D/g, "")}`,
        email: contactEmail,
        address: contactAddress.trim() || null,
        legalName: legalName.trim() || null,
        voen: voen.trim() || null,
      },
    };
  }

  async listAdminEdges() {
    await this.ensureSeeded();
    return this.prisma.siteArchitectureEdge.findMany({
      orderBy: [{ sortOrder: "asc" }, { fromKey: "asc" }],
    });
  }

  async patchEdge(
    id: string,
    dto: {
      realizationStatus?: "live" | "partial" | "planned";
      visibility?: SiteCatalogVisibility;
      labels?: LocaleMap;
      sortOrder?: number;
      autoManaged?: boolean;
    },
  ) {
    const existing = await this.prisma.siteArchitectureEdge.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException(`edge ${id}`);
    const row = await this.prisma.siteArchitectureEdge.update({
      where: { id },
      data: {
        ...(dto.realizationStatus !== undefined
          ? { realizationStatus: dto.realizationStatus }
          : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.labels !== undefined
          ? { labels: dto.labels as Prisma.InputJsonValue }
          : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.autoManaged !== undefined
          ? { autoManaged: dto.autoManaged }
          : {}),
      },
    });
    await this.bumpCatalogCache();
    return row;
  }

  private serializeModule(
    m: {
      key: string;
      name: string;
      sortOrder: number;
      satelliteKey: string | null;
      publicProfile: {
        maturity: SiteCatalogMaturity | null;
        names: unknown;
        descriptions: unknown;
        tagline: unknown;
        body: unknown;
        imageUrl: string | null;
        showAsSubsection: boolean;
        sortOrder: number;
        groupKey?: string | null;
        groupNames?: unknown;
        priceModel?: string | null;
        priceUnit?: unknown;
        priceNote?: unknown;
        features?: unknown;
        contentStatus?: string | null;
      } | null;
    },
    locale?: string,
  ) {
    const names = asLocaleMap(m.publicProfile?.names);
    const descriptions = asLocaleMap(m.publicProfile?.descriptions);
    const groupNames = asLocaleMap(m.publicProfile?.groupNames);
    const approved = isContentApproved(m.publicProfile?.contentStatus);
    const priceNoteMap = asLocaleMap(m.publicProfile?.priceNote);
    const priceUnitMap = asLocaleMap(m.publicProfile?.priceUnit);
    const featuresList = asLocaleStringList(m.publicProfile?.features);
    const priceModel = m.publicProfile?.priceModel;
    return {
      key: m.key,
      satelliteKey: m.satelliteKey,
      sortOrder: m.publicProfile?.sortOrder ?? m.sortOrder,
      maturity: m.publicProfile?.maturity ?? null,
      imageUrl: m.publicProfile?.imageUrl ?? null,
      showAsSubsection: m.publicProfile?.showAsSubsection ?? true,
      groupKey: m.publicProfile?.groupKey ?? null,
      groupName: pickLocale(groupNames, locale) || undefined,
      groupNames,
      name: pickLocale(names, locale) || m.name,
      description: approved ? pickLocale(descriptions, locale) : "",
      names,
      descriptions,
      tagline: asLocaleMap(m.publicProfile?.tagline),
      body: asLocaleMap(m.publicProfile?.body),
      contentStatus: approved ? ("approved" as const) : ("draft" as const),
      ...(priceModel ? { priceModel } : {}),
      ...(approved && pickLocale(priceNoteMap, locale)
        ? { priceNote: pickLocale(priceNoteMap, locale) }
        : {}),
      ...(Object.keys(priceUnitMap).length ? { priceUnit: priceUnitMap } : {}),
      ...(approved ? { features: pickLocaleStringList(featuresList, locale) } : {}),
    };
  }

  async getPublicSatellite(publicSlug: string, locale?: string) {
    const catalog = await this.getPublicCatalog(locale);
    const sat = catalog.satellites.find((s) => s.publicSlug === publicSlug);
    if (!sat) throw new NotFoundException(`Product ${publicSlug} not found`);
    const relatedIndustries = catalog.industries.filter((ind) =>
      ind.items.some((it) => it.publicSlug === publicSlug),
    );
    return { ...sat, relatedIndustries, cacheVersion: catalog.cacheVersion };
  }

  async getPublicIndustry(slug: string, locale?: string) {
    const catalog = await this.getPublicCatalog(locale);
    const ind = catalog.industries.find((i) => i.slug === slug);
    if (!ind) throw new NotFoundException(`Industry ${slug} not found`);
    const group =
      ind.groupSlug && Array.isArray(catalog.industryGroups)
        ? catalog.industryGroups.find((g) => g.slug === ind.groupSlug) ?? null
        : null;
    return {
      ...ind,
      group: group
        ? {
            slug: group.slug,
            name: group.name,
            names: group.names,
            sortOrder: group.sortOrder,
          }
        : null,
      cacheVersion: catalog.cacheVersion,
    };
  }

  async getPublicPageMeta(pageKey: string, locale?: string) {
    await this.ensureSeeded();
    const key = (pageKey ?? "").trim();
    const loc = (locale ?? "az").toLowerCase();
    if (!key || !["az", "ru", "en"].includes(loc)) {
      throw new BadRequestException("pageKey and locale are required");
    }
    const row = await this.prisma.sitePageMeta.findUnique({
      where: { pageKey_locale: { pageKey: key, locale: loc } },
    });
    if (!row) throw new NotFoundException(`Page meta ${key}/${loc} not found`);
    return {
      pageKey: row.pageKey,
      locale: row.locale,
      title: row.title,
      description: row.description,
      ogImageUrl: row.ogImageUrl,
      noindex: row.noindex,
      faq: asFaqItems(row.faq),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /**
   * All commercial satellites from DB + optional public profile.
   * Admin UI may only configure rows that already exist here (no invent).
   */
  async listAdminSatellites() {
    await this.ensureSeeded();
    const rows = await this.prisma.satellite.findMany({
      include: { publicProfile: true },
      orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
    });
    return rows.map((s) => {
      const names = asLocaleMap(s.publicProfile?.names);
      const hasPublicContent = Boolean(
        names.az || names.ru || names.en || s.publicProfile?.body,
      );
      return {
        satelliteKey: s.key,
        commercialName: s.name,
        verticalSlug: s.verticalSlug,
        commercialSortOrder: s.sortOrder,
        profile: s.publicProfile,
        hasProfile: Boolean(s.publicProfile),
        hasPublicContent,
        onVitrine:
          s.publicProfile?.visibility === "VISIBLE" &&
          s.publicProfile?.showOnSite === true,
      };
    });
  }

  /** All pricing_modules + optional public profile (pick-from-system only). */
  async listAdminModules() {
    await this.ensureSeeded();
    const rows = await this.prisma.pricingModule.findMany({
      include: { publicProfile: true },
      orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
    });
    return rows.map((m) => ({
      moduleKey: m.key,
      commercialName: m.name,
      satelliteKey: m.satelliteKey,
      commercialSortOrder: m.sortOrder,
      profile: m.publicProfile,
      hasProfile: Boolean(m.publicProfile),
    }));
  }

  async listAdminIndustries() {
    await this.ensureSeeded();
    return this.prisma.siteIndustry.findMany({
      include: { items: { orderBy: { sortOrder: "asc" } } },
      orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
    });
  }

  /** Keys allowed when composing industry bundles. */
  async listCommercialKeys() {
    await this.ensureSeeded();
    const [satellites, modules] = await Promise.all([
      this.prisma.satellite.findMany({
        select: { key: true, name: true },
        orderBy: { sortOrder: "asc" },
      }),
      this.prisma.pricingModule.findMany({
        select: { key: true, name: true, satelliteKey: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);
    return { satellites, modules };
  }

  private async ensureSatelliteProfileRow(satelliteKey: string) {
    const sat = await this.prisma.satellite.findUnique({
      where: { key: satelliteKey },
    });
    if (!sat) {
      throw new NotFoundException(
        `Satellite ${satelliteKey} not in commercial catalog`,
      );
    }
    const existing = await this.prisma.satellitePublicProfile.findUnique({
      where: { satelliteKey },
    });
    if (existing) return existing;
    const slugGuess = sat.verticalSlug || sat.key.replace(/^industry_/, "");
    return this.prisma.satellitePublicProfile.create({
      data: {
        satelliteKey,
        publicSlug: slugGuess,
        kind: sat.key.startsWith("platform_")
          ? "platform"
          : sat.key === "finance_core"
            ? "core"
            : "industry",
        visibility: "DRAFT",
        maturity: "prod",
        sortOrder: sat.sortOrder,
        names: { az: sat.name, ru: sat.name, en: sat.name },
        descriptions: {},
        tagline: {},
        body: {},
        showOnSite: false,
      },
    });
  }

  private async ensureModuleProfileRow(moduleKey: string) {
    const mod = await this.prisma.pricingModule.findUnique({
      where: { key: moduleKey },
    });
    if (!mod) {
      throw new NotFoundException(
        `Module ${moduleKey} not in commercial catalog`,
      );
    }
    const existing = await this.prisma.pricingModulePublicProfile.findUnique({
      where: { moduleKey },
    });
    if (existing) return existing;
    return this.prisma.pricingModulePublicProfile.create({
      data: {
        moduleKey,
        visibility: "VISIBLE",
        maturity: null,
        sortOrder: mod.sortOrder,
        names: { az: mod.name, ru: mod.name, en: mod.name },
        descriptions: {},
        tagline: {},
        body: {},
        showAsSubsection: true,
      },
    });
  }

  async patchSatelliteProfile(
    satelliteKey: string,
    dto: {
      publicSlug?: string;
      visibility?: SiteCatalogVisibility;
      maturity?: SiteCatalogMaturity;
      sortOrder?: number;
      names?: LocaleMap;
      descriptions?: LocaleMap;
      tagline?: LocaleMap;
      body?: LocaleMap;
      summary?: LocaleMap;
      features?: unknown;
      audience?: unknown;
      faq?: unknown;
      seo?: unknown;
      contentStatus?: string;
      contentSources?: unknown;
      imageUrl?: string | null;
      showOnSite?: boolean;
      kind?: string;
    },
  ) {
    await this.ensureSatelliteProfileRow(satelliteKey);
    const contentStatus =
      dto.contentStatus === "approved" || dto.contentStatus === "draft"
        ? dto.contentStatus
        : undefined;
    const row = await this.prisma.satellitePublicProfile.update({
      where: { satelliteKey },
      data: {
        ...(dto.publicSlug !== undefined ? { publicSlug: dto.publicSlug } : {}),
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.maturity !== undefined ? { maturity: dto.maturity } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.names !== undefined
          ? { names: dto.names as Prisma.InputJsonValue }
          : {}),
        ...(dto.descriptions !== undefined
          ? { descriptions: dto.descriptions as Prisma.InputJsonValue }
          : {}),
        ...(dto.tagline !== undefined
          ? { tagline: dto.tagline as Prisma.InputJsonValue }
          : {}),
        ...(dto.body !== undefined
          ? { body: dto.body as Prisma.InputJsonValue }
          : {}),
        ...(dto.summary !== undefined
          ? { summary: dto.summary as Prisma.InputJsonValue }
          : {}),
        ...(dto.features !== undefined
          ? { features: dto.features as Prisma.InputJsonValue }
          : {}),
        ...(dto.audience !== undefined
          ? { audience: dto.audience as Prisma.InputJsonValue }
          : {}),
        ...(dto.faq !== undefined
          ? { faq: dto.faq as Prisma.InputJsonValue }
          : {}),
        ...(dto.seo !== undefined
          ? { seo: dto.seo as Prisma.InputJsonValue }
          : {}),
        ...(contentStatus !== undefined ? { contentStatus } : {}),
        ...(dto.contentSources !== undefined
          ? { contentSources: dto.contentSources as Prisma.InputJsonValue }
          : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.showOnSite !== undefined ? { showOnSite: dto.showOnSite } : {}),
        ...(dto.kind !== undefined ? { kind: dto.kind } : {}),
      },
    });
    await this.bumpCatalogCache();
    return row;
  }

  async patchModuleProfile(
    moduleKey: string,
    dto: {
      visibility?: SiteCatalogVisibility;
      maturity?: SiteCatalogMaturity | null;
      sortOrder?: number;
      names?: LocaleMap;
      descriptions?: LocaleMap;
      tagline?: LocaleMap;
      body?: LocaleMap;
      priceModel?: string;
      priceUnit?: LocaleMap;
      priceNote?: LocaleMap;
      features?: unknown;
      contentStatus?: string;
      contentSources?: unknown;
      imageUrl?: string | null;
      showAsSubsection?: boolean;
      groupKey?: string | null;
      groupNames?: LocaleMap;
    },
  ) {
    await this.ensureModuleProfileRow(moduleKey);
    const contentStatus =
      dto.contentStatus === "approved" || dto.contentStatus === "draft"
        ? dto.contentStatus
        : undefined;
    const row = await this.prisma.pricingModulePublicProfile.update({
      where: { moduleKey },
      data: {
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.maturity !== undefined ? { maturity: dto.maturity } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.names !== undefined
          ? { names: dto.names as Prisma.InputJsonValue }
          : {}),
        ...(dto.descriptions !== undefined
          ? { descriptions: dto.descriptions as Prisma.InputJsonValue }
          : {}),
        ...(dto.tagline !== undefined
          ? { tagline: dto.tagline as Prisma.InputJsonValue }
          : {}),
        ...(dto.body !== undefined
          ? { body: dto.body as Prisma.InputJsonValue }
          : {}),
        ...(dto.priceModel !== undefined ? { priceModel: dto.priceModel } : {}),
        ...(dto.priceUnit !== undefined
          ? { priceUnit: dto.priceUnit as Prisma.InputJsonValue }
          : {}),
        ...(dto.priceNote !== undefined
          ? { priceNote: dto.priceNote as Prisma.InputJsonValue }
          : {}),
        ...(dto.features !== undefined
          ? { features: dto.features as Prisma.InputJsonValue }
          : {}),
        ...(contentStatus !== undefined ? { contentStatus } : {}),
        ...(dto.contentSources !== undefined
          ? { contentSources: dto.contentSources as Prisma.InputJsonValue }
          : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.showAsSubsection !== undefined
          ? { showAsSubsection: dto.showAsSubsection }
          : {}),
        ...(dto.groupKey !== undefined ? { groupKey: dto.groupKey } : {}),
        ...(dto.groupNames !== undefined
          ? { groupNames: dto.groupNames as Prisma.InputJsonValue }
          : {}),
      },
    });
    await this.bumpCatalogCache();
    return row;
  }

  async listAdminPresets() {
    await this.ensureSeeded();
    return this.prisma.siteIndustryPreset.findMany({
      orderBy: [{ sortOrder: "asc" }, { slug: "asc" }],
    });
  }

  async patchPreset(
    slug: string,
    dto: {
      visibility?: SiteCatalogVisibility;
      sortOrder?: number;
      isDefault?: boolean;
      names?: LocaleMap;
      descriptions?: LocaleMap;
      calcPrefill?: Record<string, unknown>;
      scalePresets?: unknown;
      industrySlug?: string;
    },
  ) {
    await this.ensureSeeded();
    const existing = await this.prisma.siteIndustryPreset.findUnique({
      where: { slug },
    });
    if (!existing) throw new NotFoundException(`preset ${slug}`);
    if (dto.industrySlug) {
      const ind = await this.prisma.siteIndustry.findUnique({
        where: { slug: dto.industrySlug },
        select: { slug: true },
      });
      if (!ind) {
        throw new BadRequestException(`Unknown industry ${dto.industrySlug}`);
      }
    }
    const row = await this.prisma.siteIndustryPreset.update({
      where: { slug },
      data: {
        ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        ...(dto.industrySlug !== undefined
          ? { industrySlug: dto.industrySlug }
          : {}),
        ...(dto.names !== undefined
          ? { names: dto.names as Prisma.InputJsonValue }
          : {}),
        ...(dto.descriptions !== undefined
          ? { descriptions: dto.descriptions as Prisma.InputJsonValue }
          : {}),
        ...(dto.calcPrefill !== undefined
          ? { calcPrefill: dto.calcPrefill as Prisma.InputJsonValue }
          : {}),
        ...(dto.scalePresets !== undefined
          ? { scalePresets: dto.scalePresets as Prisma.InputJsonValue }
          : {}),
      },
    });
    await this.bumpCatalogCache();
    return row;
  }

  async createPreset(dto: {
    slug: string;
    industrySlug: string;
    names?: LocaleMap;
    descriptions?: LocaleMap;
    calcPrefill?: Record<string, unknown>;
    scalePresets?: unknown;
    sortOrder?: number;
    isDefault?: boolean;
    visibility?: SiteCatalogVisibility;
  }) {
    await this.ensureSeeded();
    const slug = dto.slug?.trim();
    if (!slug) throw new BadRequestException("slug required");
    const ind = await this.prisma.siteIndustry.findUnique({
      where: { slug: dto.industrySlug },
      select: { slug: true },
    });
    if (!ind) {
      throw new BadRequestException(`Unknown industry ${dto.industrySlug}`);
    }
    const row = await this.prisma.siteIndustryPreset.create({
      data: {
        slug,
        industrySlug: dto.industrySlug,
        names: (dto.names ?? {}) as Prisma.InputJsonValue,
        descriptions: (dto.descriptions ?? {}) as Prisma.InputJsonValue,
        calcPrefill: (dto.calcPrefill ?? {}) as Prisma.InputJsonValue,
        scalePresets: (dto.scalePresets ?? []) as Prisma.InputJsonValue,
        sortOrder: dto.sortOrder ?? 0,
        isDefault: Boolean(dto.isDefault),
        visibility: dto.visibility ?? "VISIBLE",
      },
    });
    await this.bumpCatalogCache();
    return row;
  }

  private async assertCommercialItemKeys(
    items: Array<{ satelliteKey: string; moduleKey?: string }>,
  ) {
    for (const item of items) {
      const sat = await this.prisma.satellite.findUnique({
        where: { key: item.satelliteKey },
        select: { key: true },
      });
      if (!sat) {
        throw new BadRequestException(
          `Unknown satelliteKey ${item.satelliteKey} — deploy commercial catalog first`,
        );
      }
      if (item.moduleKey) {
        const mod = await this.prisma.pricingModule.findUnique({
          where: { key: item.moduleKey },
          select: { key: true },
        });
        if (!mod) {
          throw new BadRequestException(
            `Unknown moduleKey ${item.moduleKey} — deploy commercial catalog first`,
          );
        }
      }
    }
  }

  async createIndustry(dto: {
    slug: string;
    visibility?: SiteCatalogVisibility;
    maturityOverride?: SiteCatalogMaturity | null;
    sortOrder?: number;
    names?: LocaleMap;
    descriptions?: LocaleMap;
    items?: Array<{
      satelliteKey: string;
      moduleKey?: string;
      role: SiteIndustryItemRole;
      assumed?: boolean;
      sortOrder: number;
    }>;
  }) {
    const slug = String(dto.slug || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    if (!slug) throw new BadRequestException("slug required");
    const exists = await this.prisma.siteIndustry.findUnique({ where: { slug } });
    if (exists) throw new BadRequestException(`Industry ${slug} already exists`);
    if (dto.items?.length) await this.assertCommercialItemKeys(dto.items);
    await this.prisma.siteIndustry.create({
      data: {
        slug,
        visibility: dto.visibility ?? "VISIBLE",
        maturityOverride: dto.maturityOverride ?? null,
        sortOrder: dto.sortOrder ?? 999,
        names: (dto.names ?? {}) as Prisma.InputJsonValue,
        descriptions: (dto.descriptions ?? {}) as Prisma.InputJsonValue,
        tagline: {},
        body: {},
        items: dto.items?.length
          ? {
              create: dto.items.map((item) => ({
                satelliteKey: item.satelliteKey,
                moduleKey: item.moduleKey ?? "",
                role: item.role,
                assumed: item.assumed ?? false,
                sortOrder: item.sortOrder,
              })),
            }
          : undefined,
      },
    });
    await this.bumpCatalogCache();
    return this.prisma.siteIndustry.findUnique({
      where: { slug },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
  }

  async patchIndustry(
    slug: string,
    dto: {
      visibility?: SiteCatalogVisibility;
      maturityOverride?: SiteCatalogMaturity | null;
      sortOrder?: number;
      names?: LocaleMap;
      descriptions?: LocaleMap;
      tagline?: LocaleMap;
      body?: LocaleMap;
      summary?: LocaleMap;
      pains?: unknown;
      solutions?: unknown;
      faq?: unknown;
      seo?: unknown;
      contentStatus?: string;
      contentSources?: unknown;
      groupSlug?: string | null;
      alsoGroupSlugs?: unknown;
      servedNow?: unknown;
      slugAliases?: unknown;
      imageUrl?: string | null;
      calcPrefill?: unknown;
      items?: Array<{
        satelliteKey: string;
        moduleKey?: string;
        role: SiteIndustryItemRole;
        assumed?: boolean;
        sortOrder: number;
      }>;
    },
  ) {
    const existing = await this.prisma.siteIndustry.findUnique({
      where: { slug },
    });
    if (!existing) throw new NotFoundException(`Industry ${slug} not found`);
    if (dto.items) {
      if (!Array.isArray(dto.items)) {
        throw new BadRequestException("items must be an array");
      }
      await this.assertCommercialItemKeys(dto.items);
    }
    const contentStatus =
      dto.contentStatus === "approved" || dto.contentStatus === "draft"
        ? dto.contentStatus
        : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.siteIndustry.update({
        where: { slug },
        data: {
          ...(dto.visibility !== undefined
            ? { visibility: dto.visibility }
            : {}),
          ...(dto.maturityOverride !== undefined
            ? { maturityOverride: dto.maturityOverride }
            : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.names !== undefined
            ? { names: dto.names as Prisma.InputJsonValue }
            : {}),
          ...(dto.descriptions !== undefined
            ? { descriptions: dto.descriptions as Prisma.InputJsonValue }
            : {}),
          ...(dto.tagline !== undefined
            ? { tagline: dto.tagline as Prisma.InputJsonValue }
            : {}),
          ...(dto.body !== undefined
            ? { body: dto.body as Prisma.InputJsonValue }
            : {}),
          ...(dto.summary !== undefined
            ? { summary: dto.summary as Prisma.InputJsonValue }
            : {}),
          ...(dto.pains !== undefined
            ? { pains: dto.pains as Prisma.InputJsonValue }
            : {}),
          ...(dto.solutions !== undefined
            ? { solutions: dto.solutions as Prisma.InputJsonValue }
            : {}),
          ...(dto.faq !== undefined
            ? { faq: dto.faq as Prisma.InputJsonValue }
            : {}),
          ...(dto.seo !== undefined
            ? { seo: dto.seo as Prisma.InputJsonValue }
            : {}),
          ...(contentStatus !== undefined ? { contentStatus } : {}),
          ...(dto.contentSources !== undefined
            ? { contentSources: dto.contentSources as Prisma.InputJsonValue }
            : {}),
          ...(dto.groupSlug !== undefined ? { groupSlug: dto.groupSlug } : {}),
          ...(dto.alsoGroupSlugs !== undefined
            ? { alsoGroupSlugs: dto.alsoGroupSlugs as Prisma.InputJsonValue }
            : {}),
          ...(dto.servedNow !== undefined
            ? { servedNow: dto.servedNow as Prisma.InputJsonValue }
            : {}),
          ...(dto.slugAliases !== undefined
            ? { slugAliases: dto.slugAliases as Prisma.InputJsonValue }
            : {}),
          ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
          ...(dto.calcPrefill !== undefined
            ? { calcPrefill: dto.calcPrefill as Prisma.InputJsonValue }
            : {}),
        },
      });
      if (dto.items) {
        await tx.siteIndustryItem.deleteMany({ where: { industrySlug: slug } });
        for (const item of dto.items) {
          await tx.siteIndustryItem.create({
            data: {
              industrySlug: slug,
              satelliteKey: item.satelliteKey,
              moduleKey: item.moduleKey ?? "",
              role: item.role,
              assumed: item.assumed ?? false,
              sortOrder: item.sortOrder,
            },
          });
        }
      }
    });
    await this.bumpCatalogCache();
    return this.prisma.siteIndustry.findUnique({
      where: { slug },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
  }
}
