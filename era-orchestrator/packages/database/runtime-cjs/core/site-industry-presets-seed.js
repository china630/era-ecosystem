"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SITE_INDUSTRY_PRESET_SEEDS = void 0;
exports.seedSiteIndustryPresets = seedSiteIndustryPresets;
const L = (en, ru, az) => ({ en, ru, az });
const HOTEL_CITY_KEYS = [
    "industry_hotel_pms",
    "hotel_core",
    "hotel_housekeeping",
    "hotel_migration_pro",
    "hotel_distribution",
];
const HOTEL_RESORT_KEYS = [
    ...HOTEL_CITY_KEYS,
    "hotel_guest_experience",
    "hotel_transfers",
    "hotel_banquets",
    "hotel_spa_scheduling",
];
const HOTEL_SCALES = [
    {
        key: "rooms_10",
        names: L("Small · 10 rooms", "Мало · 10 номеров", "Kiçik · 10 otaq"),
        capacity: { industry_hotel_pms: 10 },
    },
    {
        key: "rooms_20",
        names: L("Medium · 20 rooms", "Средне · 20 номеров", "Orta · 20 otaq"),
        capacity: { industry_hotel_pms: 20 },
    },
    {
        key: "rooms_50",
        names: L("Large · 50 rooms", "Много · 50 номеров", "Böyük · 50 otaq"),
        capacity: { industry_hotel_pms: 50 },
    },
];
/** Canonical marketing presets — admin may override after seed. */
exports.SITE_INDUSTRY_PRESET_SEEDS = [
    {
        slug: "hotel_city",
        industrySlug: "hotels",
        sortOrder: 10,
        isDefault: true,
        names: L("City hotel", "Городской отель", "Şəhər oteli"),
        descriptions: L("Front office, housekeeping, channels — city property baseline.", "Стойка, хаускипинг, каналы — базовый городской объект.", "Resepsiya, housekeeping, kanallar — şəhər oteli bazası."),
        calcPrefill: {
            foundation: true,
            moduleKeys: HOTEL_CITY_KEYS,
            capacity: { industry_hotel_pms: 20 },
        },
        scalePresets: HOTEL_SCALES,
    },
    {
        slug: "hotel_resort",
        industrySlug: "hotels",
        sortOrder: 20,
        names: L("Resort hotel", "Курортный отель", "Kurort oteli"),
        descriptions: L("City baseline plus guest experience, transfers, banquets, SPA.", "Городской набор плюс гости, трансферы, банкеты, SPA.", "Şəhər bazası + qonaq təcrübəsi, transfer, banket, SPA."),
        calcPrefill: {
            foundation: true,
            moduleKeys: HOTEL_RESORT_KEYS,
            capacity: { industry_hotel_pms: 20 },
        },
        scalePresets: HOTEL_SCALES,
    },
    {
        slug: "clinic_outpatient",
        industrySlug: "clinics",
        sortOrder: 10,
        isDefault: true,
        names: L("Outpatient clinic", "Амбулаторная клиника", "Ambulator klinika"),
        descriptions: L("Clinic gate with EMR registry.", "Ворота Clinic и реестр EMR.", "Clinic girişi və EMR reyestri."),
        calcPrefill: {
            foundation: true,
            moduleKeys: ["industry_clinic", "clinic_registry_emr"],
        },
    },
    {
        slug: "restaurant_cafe",
        industrySlug: "restaurants",
        sortOrder: 10,
        isDefault: true,
        names: L("Café / restaurant", "Кафе / ресторан", "Kafe / restoran"),
        descriptions: L("F&B POS gate for floor and kitchen.", "Ворота F&B POS для зала и кухни.", "Zal və mətbəx üçün F&B POS girişi."),
        calcPrefill: {
            foundation: false,
            moduleKeys: ["industry_fnb_pos"],
            capacity: { industry_fnb_pos: 1 },
        },
    },
    {
        slug: "retail_store",
        industrySlug: "retail",
        sortOrder: 10,
        isDefault: true,
        names: L("Retail store", "Розничный магазин", "Pərakəndə mağaza"),
        descriptions: L("Retail POS gate.", "Ворота Retail POS.", "Retail POS girişi."),
        calcPrefill: {
            foundation: true,
            moduleKeys: ["industry_retail"],
            capacity: { industry_retail: 1 },
        },
    },
];
async function seedSiteIndustryPresets(prisma) {
    for (const row of exports.SITE_INDUSTRY_PRESET_SEEDS) {
        const industry = await prisma.siteIndustry.findUnique({
            where: { slug: row.industrySlug },
            select: { slug: true },
        });
        if (!industry)
            continue;
        await prisma.siteIndustryPreset.upsert({
            where: { slug: row.slug },
            create: {
                slug: row.slug,
                industrySlug: row.industrySlug,
                sortOrder: row.sortOrder,
                isDefault: Boolean(row.isDefault),
                names: row.names,
                descriptions: row.descriptions,
                calcPrefill: row.calcPrefill,
                scalePresets: row.scalePresets ?? [],
                visibility: "VISIBLE",
            },
            update: {
                industrySlug: row.industrySlug,
                sortOrder: row.sortOrder,
                isDefault: Boolean(row.isDefault),
                names: row.names,
                descriptions: row.descriptions,
                calcPrefill: row.calcPrefill,
                scalePresets: row.scalePresets ?? [],
                visibility: "VISIBLE",
            },
        });
    }
}
