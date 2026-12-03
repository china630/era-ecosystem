"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedSiteContentV4 = seedSiteContentV4;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const pricing_catalog_canon_1 = require("./pricing-catalog-canon");
const DATA_FILE = node_path_1.default.join(__dirname, "../../data/site-content-v4.json");
const CAPACITY_UNIT_LABEL = {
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
function isJsonEmpty(value) {
    if (value === null || value === undefined)
        return true;
    if (typeof value === "string")
        return value.trim().length === 0;
    if (Array.isArray(value))
        return value.length === 0;
    if (typeof value === "object") {
        return Object.values(value).every((v) => {
            if (typeof v === "string")
                return v.trim().length === 0;
            if (Array.isArray(v))
                return v.length === 0;
            return v === null || v === undefined;
        });
    }
    return false;
}
function localeMapEmpty(m) {
    return isJsonEmpty(m);
}
function mergeLocaleMap(existing, incoming) {
    if (!incoming || localeMapEmpty(incoming))
        return undefined;
    const cur = (existing ?? {});
    const patch = {};
    for (const key of ["az", "ru", "en"]) {
        if (!cur[key] && incoming[key])
            patch[key] = incoming[key];
    }
    return Object.keys(patch).length > 0 ? patch : undefined;
}
function mergeLocaleListMap(existing, incoming) {
    if (!incoming || isJsonEmpty(incoming))
        return undefined;
    const cur = (existing ?? {});
    const patch = {};
    for (const key of ["az", "ru", "en"]) {
        const curList = cur[key] ?? [];
        const incList = incoming[key] ?? [];
        if (curList.length === 0 && incList.length > 0)
            patch[key] = incList;
    }
    return Object.keys(patch).length > 0 ? patch : undefined;
}
function loadContentFile() {
    if (!node_fs_1.default.existsSync(DATA_FILE)) {
        throw new Error(`site-content-v4.json missing: ${DATA_FILE}`);
    }
    const raw = node_fs_1.default.readFileSync(DATA_FILE, "utf8");
    return JSON.parse(raw);
}
function capacityNoteFromCanon(moduleKey, satelliteKey) {
    const clinicCap = pricing_catalog_canon_1.CLINIC_MODULE_CAPACITY.find((c) => c.moduleKey === moduleKey);
    if (clinicCap) {
        const u = CAPACITY_UNIT_LABEL[clinicCap.unit] ?? CAPACITY_UNIT_LABEL.room;
        return {
            az: `${clinicCap.included} ${u.az} daxildir, əlavəsi ${clinicCap.unitAzn} AZN`,
            ru: `${clinicCap.included} ${u.ru} включено, далее ${clinicCap.unitAzn} AZN`,
            en: `${clinicCap.included} ${u.en} included, then ${clinicCap.unitAzn} AZN`,
        };
    }
    if (!satelliteKey)
        return undefined;
    const gate = pricing_catalog_canon_1.CAPACITY_DRIVERS.find((d) => d.satelliteKey === satelliteKey);
    if (!gate)
        return undefined;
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
function inferPriceModel(moduleKey, seed) {
    if (seed?.priceModel)
        return seed.priceModel;
    if (moduleKey === "platform_payments")
        return "take_rate";
    if (moduleKey === "platform_onsite_visit")
        return "one_shot";
    if (moduleKey.startsWith("platform_workforce"))
        return "per_person";
    if (moduleKey.startsWith("industry_"))
        return "gate";
    if (pricing_catalog_canon_1.CLINIC_MODULE_CAPACITY.some((c) => c.moduleKey === moduleKey))
        return "capacity";
    return "fixed";
}
function asMaturity(v) {
    if (v === "prod" || v === "pilot" || v === "in_development")
        return v;
    return null;
}
async function seedGroups(prisma, groups) {
    for (const g of groups) {
        const existing = await prisma.siteIndustryGroup.findUnique({
            where: { slug: g.slug },
        });
        if (!existing) {
            await prisma.siteIndustryGroup.create({
                data: {
                    slug: g.slug,
                    sortOrder: g.sortOrder ?? 0,
                    names: (g.names ?? {}),
                    descriptions: (g.descriptions ?? {}),
                    visibility: g.visibility ?? "VISIBLE",
                },
            });
            continue;
        }
        const patch = {};
        if (localeMapEmpty(existing.names) && !localeMapEmpty(g.names))
            patch.names = g.names;
        if (localeMapEmpty(existing.descriptions) && !localeMapEmpty(g.descriptions))
            patch.descriptions = g.descriptions;
        if (existing.sortOrder === 0 && (g.sortOrder ?? 0) > 0)
            patch.sortOrder = g.sortOrder;
        if (Object.keys(patch).length > 0) {
            await prisma.siteIndustryGroup.update({ where: { slug: g.slug }, data: patch });
        }
    }
}
async function seedProductProfiles(prisma, products) {
    for (const product of Object.values(products)) {
        const existing = await prisma.satellitePublicProfile.findUnique({
            where: { satelliteKey: product.satelliteKey },
        });
        if (!existing)
            continue;
        const patch = {};
        const tagline = mergeLocaleMap(existing.tagline, product.tagline);
        const summary = mergeLocaleMap(existing.summary, product.summary);
        const descriptions = mergeLocaleMap(existing.descriptions, product.descriptions);
        const audience = mergeLocaleMap(existing.audience, product.audience);
        const features = mergeLocaleListMap(existing.features, product.features);
        if (tagline)
            patch.tagline = tagline;
        if (summary)
            patch.summary = summary;
        if (descriptions)
            patch.descriptions = descriptions;
        if (audience)
            patch.audience = audience;
        if (features)
            patch.features = features;
        if (isJsonEmpty(existing.faq) && product.faq?.length)
            patch.faq = product.faq;
        if (isJsonEmpty(existing.seo) && !isJsonEmpty(product.seo))
            patch.seo = product.seo;
        if (isJsonEmpty(existing.contentSources) && product.contentSources?.length)
            patch.contentSources = product.contentSources;
        if (existing.contentStatus !== "approved" &&
            product.contentStatus &&
            existing.contentStatus === "draft") {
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
async function seedModuleProfiles(prisma, modules) {
    for (const [moduleKey, row] of Object.entries(modules)) {
        const existing = await prisma.pricingModulePublicProfile.findUnique({
            where: { moduleKey },
        });
        if (!existing)
            continue;
        const satelliteKey = (0, pricing_catalog_canon_1.inferSatelliteKeyFromModuleKey)(moduleKey);
        const priceModel = inferPriceModel(moduleKey, row);
        const canonNote = capacityNoteFromCanon(moduleKey, satelliteKey);
        const priceNote = mergeLocaleMap(existing.priceNote, row.priceNote) ??
            (localeMapEmpty(existing.priceNote) ? canonNote : undefined);
        const patch = {};
        const names = mergeLocaleMap(existing.names, row.names);
        const descriptions = mergeLocaleMap(existing.descriptions, row.descriptions);
        if (names)
            patch.names = names;
        if (descriptions)
            patch.descriptions = descriptions;
        if (!existing.priceModel || existing.priceModel === "fixed") {
            if (priceModel !== "fixed")
                patch.priceModel = priceModel;
            else if (row.priceModel && row.priceModel !== existing.priceModel)
                patch.priceModel = row.priceModel;
        }
        const priceUnit = mergeLocaleMap(existing.priceUnit, row.priceUnit);
        if (priceUnit)
            patch.priceUnit = priceUnit;
        if (priceNote)
            patch.priceNote = priceNote;
        const features = mergeLocaleListMap(existing.features, row.features);
        if (features)
            patch.features = features;
        if (isJsonEmpty(existing.contentSources) && row.contentSources?.length)
            patch.contentSources = row.contentSources;
        if (existing.contentStatus !== "approved" &&
            row.contentStatus &&
            existing.contentStatus === "draft") {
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
async function seedIndustriesContent(prisma, industries, ops) {
    const hide = new Set(ops?.hideIndustrySlugs ?? []);
    for (const row of Object.values(industries)) {
        let existing = await prisma.siteIndustry.findUnique({ where: { slug: row.slug } });
        if (!existing) {
            await prisma.siteIndustry.create({
                data: {
                    slug: row.slug,
                    sortOrder: row.sortOrder ?? 999,
                    names: (row.names ?? {}),
                    descriptions: (row.descriptions ?? {}),
                    tagline: (row.tagline ?? {}),
                    body: (row.body ?? {}),
                    summary: (row.summary ?? {}),
                    pains: (row.pains ?? []),
                    solutions: (row.solutions ?? []),
                    faq: (row.faq ?? []),
                    seo: (row.seo ?? {}),
                    servedNow: (row.servedNow ?? {}),
                    slugAliases: (row.slugAliases ?? []),
                    alsoGroupSlugs: (row.alsoGroupSlugs ?? []),
                    groupSlug: row.groupSlug ?? null,
                    maturityOverride: asMaturity(row.maturityOverride ?? undefined),
                    visibility: row.visibility ?? "VISIBLE",
                    contentStatus: row.contentStatus ?? "draft",
                    contentSources: (row.contentSources ?? []),
                },
            });
            existing = await prisma.siteIndustry.findUnique({ where: { slug: row.slug } });
        }
        if (!existing)
            continue;
        const patch = {};
        if (!existing.groupSlug && row.groupSlug)
            patch.groupSlug = row.groupSlug;
        if (isJsonEmpty(existing.alsoGroupSlugs) && row.alsoGroupSlugs?.length)
            patch.alsoGroupSlugs = row.alsoGroupSlugs;
        if (!existing.maturityOverride && row.maturityOverride)
            patch.maturityOverride = asMaturity(row.maturityOverride);
        const names = mergeLocaleMap(existing.names, row.names);
        const descriptions = mergeLocaleMap(existing.descriptions, row.descriptions);
        const summary = mergeLocaleMap(existing.summary, row.summary);
        const tagline = mergeLocaleMap(existing.tagline, row.tagline);
        const body = mergeLocaleMap(existing.body, row.body);
        const servedNow = mergeLocaleMap(existing.servedNow, row.servedNow);
        if (names)
            patch.names = names;
        if (descriptions)
            patch.descriptions = descriptions;
        if (summary)
            patch.summary = summary;
        if (tagline)
            patch.tagline = tagline;
        if (body)
            patch.body = body;
        if (servedNow)
            patch.servedNow = servedNow;
        if (isJsonEmpty(existing.pains) && row.pains?.length)
            patch.pains = row.pains;
        if (isJsonEmpty(existing.solutions) && row.solutions?.length)
            patch.solutions = row.solutions;
        if (isJsonEmpty(existing.faq) && row.faq?.length)
            patch.faq = row.faq;
        if (isJsonEmpty(existing.seo) && !isJsonEmpty(row.seo))
            patch.seo = row.seo;
        if (isJsonEmpty(existing.slugAliases) && row.slugAliases?.length)
            patch.slugAliases = row.slugAliases;
        if (isJsonEmpty(existing.contentSources) && row.contentSources?.length)
            patch.contentSources = row.contentSources;
        if (existing.contentStatus !== "approved" &&
            row.contentStatus &&
            existing.contentStatus === "draft") {
            patch.contentStatus = row.contentStatus;
        }
        if (existing.sortOrder === 0 && (row.sortOrder ?? 0) > 0)
            patch.sortOrder = row.sortOrder;
        if (hide.has(row.slug))
            patch.visibility = "HIDDEN";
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
                    names: (row?.names ?? {}),
                    descriptions: (row?.descriptions ?? {}),
                    summary: (row?.summary ?? {}),
                    groupSlug: row?.groupSlug ?? null,
                    slugAliases: (ensure.slugAliases ?? row?.slugAliases ?? []),
                    visibility: ensure.visibility ?? "VISIBLE",
                    contentStatus: "draft",
                    contentSources: (row?.contentSources ?? []),
                },
            });
            continue;
        }
        const patch = {};
        const aliases = [
            ...new Set([...(ensure.slugAliases ?? []), ...(row?.slugAliases ?? [])]),
        ];
        if (isJsonEmpty(existing.slugAliases) && aliases.length)
            patch.slugAliases = aliases;
        if (ensure.visibility)
            patch.visibility = ensure.visibility;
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
async function seedPresetContent(prisma, presets) {
    for (const p of presets) {
        const existing = await prisma.siteIndustryPreset.findUnique({
            where: { slug: p.slug },
        });
        if (!existing)
            continue;
        const patch = {};
        const names = mergeLocaleMap(existing.names, p.names);
        const descriptions = mergeLocaleMap(existing.descriptions, p.descriptions);
        if (names)
            patch.names = names;
        if (descriptions)
            patch.descriptions = descriptions;
        if (isJsonEmpty(existing.contentSources) && p.contentSources?.length)
            patch.contentSources = p.contentSources;
        if (Object.keys(patch).length > 0) {
            await prisma.siteIndustryPreset.update({ where: { slug: p.slug }, data: patch });
        }
    }
}
async function seedPageMeta(prisma, pageMeta) {
    for (const [pageKey, byLocale] of Object.entries(pageMeta)) {
        for (const [locale, row] of Object.entries(byLocale)) {
            if (!row?.title?.trim())
                continue;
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
            const patch = {};
            if (!existing.title?.trim())
                patch.title = row.title;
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
async function seedSiteContentV4(prisma) {
    const data = loadContentFile();
    await seedGroups(prisma, data.taxonomy?.groups ?? []);
    await seedProductProfiles(prisma, data.products ?? {});
    await seedModuleProfiles(prisma, data.modules ?? {});
    await seedIndustriesContent(prisma, data.industries ?? {}, data.catalogOps);
    await seedPresetContent(prisma, data.presets ?? []);
    await seedPageMeta(prisma, data.pageMeta ?? {});
}
