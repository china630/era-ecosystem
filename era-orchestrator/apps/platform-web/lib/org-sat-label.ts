/** Shared human labels for org-shell satellite keys (connections + channels). */

export function orgHubSatelliteLabel(
  key: string,
  t: (key: string) => string,
  fallback: (key: string) => string = (k) => k,
): string {
  switch (key) {
    case "industry_hotel_pms":
      return t("satHotel");
    case "industry_clinic":
      return t("satClinic");
    case "industry_fnb_pos":
      return t("satFnb");
    case "industry_retail":
      return t("satRetail");
    case "industry_logistics":
      return t("satLogistics");
    case "industry_construction":
      return t("satConstruction");
    case "industry_crm":
      return t("satCrm");
    case "industry_auto_service":
      return t("satAuto");
    case "industry_wholesale":
      return t("satWholesale");
    case "industry_banking":
      return t("satBanking");
    case "finance_core":
      return t("satFinance");
    default:
      return fallback(key);
  }
}
