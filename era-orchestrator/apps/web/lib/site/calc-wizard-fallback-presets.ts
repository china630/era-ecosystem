import type { PublicSiteIndustryPreset } from "./site-catalog-types";

const L = (en: string, ru: string, az: string) => ({ en, ru, az });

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
    name: "Small · 10 rooms",
    names: L("Small · 10 rooms", "Мало · 10 номеров", "Kiçik · 10 otaq"),
    capacity: { industry_hotel_pms: 10 },
  },
  {
    key: "rooms_20",
    name: "Medium · 20 rooms",
    names: L("Medium · 20 rooms", "Средне · 20 номеров", "Orta · 20 otaq"),
    capacity: { industry_hotel_pms: 20 },
  },
  {
    key: "rooms_50",
    name: "Large · 50 rooms",
    names: L("Large · 50 rooms", "Много · 50 номеров", "Böyük · 50 otaq"),
    capacity: { industry_hotel_pms: 50 },
  },
];

/** When API `industryPresets` is empty — hotel presets from seed canon. */
export function fallbackIndustryPresets(industrySlug: string): PublicSiteIndustryPreset[] {
  if (industrySlug !== "hotels") return [];
  return [
    {
      slug: "hotel_city",
      industrySlug: "hotels",
      sortOrder: 10,
      isDefault: true,
      name: "City hotel",
      description: "City baseline",
      names: L("City hotel", "Городской отель", "Şəhər oteli"),
      descriptions: L(
        "Front office, housekeeping, channels.",
        "Стойка, хаускипинг, каналы.",
        "Resepsiya, housekeeping, kanallar.",
      ),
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
      isDefault: false,
      name: "Resort hotel",
      description: "Resort stack",
      names: L("Resort hotel", "Курортный отель", "Kurort oteli"),
      descriptions: L(
        "City baseline plus guest experience.",
        "Городской набор плюс гости и SPA.",
        "Şəhər bazası plus qonaq təcrübəsi.",
      ),
      calcPrefill: {
        foundation: true,
        moduleKeys: HOTEL_RESORT_KEYS,
        capacity: { industry_hotel_pms: 20 },
      },
      scalePresets: HOTEL_SCALES,
    },
  ];
}

export function presetsForIndustry(
  industrySlug: string,
  apiPresets: PublicSiteIndustryPreset[],
): PublicSiteIndustryPreset[] {
  const fromApi = apiPresets.filter((p) => p.industrySlug === industrySlug);
  if (fromApi.length > 0) return fromApi.sort((a, b) => a.sortOrder - b.sortOrder);
  return fallbackIndustryPresets(industrySlug);
}