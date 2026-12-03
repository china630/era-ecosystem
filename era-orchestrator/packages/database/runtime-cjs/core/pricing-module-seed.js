"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRICING_MODULE_SEED_DEFAULTS = void 0;
exports.seedPricingModuleIfEmpty = seedPricingModuleIfEmpty;
exports.ensureMissingPricingModules = ensureMissingPricingModules;
exports.syncPricingModuleCatalog = syncPricingModuleCatalog;
const client_1 = require("../../generated/client");
const pricing_module_keys_1 = require("./pricing-module-keys");
const hotel_module_keys_1 = require("./hotel-module-keys");
const pricing_catalog_canon_1 = require("./pricing-catalog-canon");
const site_catalog_seed_1 = require("./site-catalog-seed");
const FINANCE_TRIAL_ELIGIBLE = new Set([
    "nas",
    "ifrs_mapping",
    "manufacturing",
    "fixed_assets",
    "inventory",
    "hr_full",
    "audit_hub",
    pricing_module_keys_1.PRICING_MODULE_CASH_BANK_PRO,
]);
const INDUSTRY_TRIAL_ELIGIBLE = new Set(hotel_module_keys_1.INDUSTRY_SATELLITE_MODULE_KEYS);
const INDUSTRY_SATELLITE_SEED = [
    { key: "industry_hotel_pms", name: "Hotel PMS", sortOrder: 100, pricePerMonth: 29 },
    { key: "industry_fnb_pos", name: "F&B POS", sortOrder: 101, pricePerMonth: 29 },
    { key: "industry_retail", name: "Retail POS", sortOrder: 102, pricePerMonth: 29 },
    { key: "industry_logistics", name: "Logistics", sortOrder: 103, pricePerMonth: 29 },
    { key: "industry_construction", name: "Construction", sortOrder: 104, pricePerMonth: 29 },
    { key: "industry_crm", name: "CRM Field", sortOrder: 105, pricePerMonth: 29 },
    { key: "industry_auto_service", name: "Auto STO", sortOrder: 106, pricePerMonth: 29 },
    { key: "industry_clinic", name: "Clinic", sortOrder: 107, pricePerMonth: 29 },
    { key: "industry_wholesale", name: "Wholesale", sortOrder: 108, pricePerMonth: 29 },
    { key: "industry_banking", name: "Bank CBS (Sandbox / Pilot)", sortOrder: 109, pricePerMonth: 99 },
];
/**
 * Canonical defaults for `pricing_modules` — synced with Super-Admin catalog (2026-05).
 */
exports.PRICING_MODULE_SEED_DEFAULTS = [
    {
        key: pricing_module_keys_1.PRICING_MODULE_CASH_BANK_PRO,
        name: "Cash & Bank Pro",
        pricePerMonth: 39,
        sortOrder: 0,
        isPremium: false,
        satelliteKey: "finance_core",
        trialEligibleInTrial: true,
    },
    {
        key: "nas",
        name: "General Ledger (NAS)",
        pricePerMonth: 29,
        sortOrder: 0,
        satelliteKey: "finance_core",
        trialEligibleInTrial: true,
    },
    {
        key: "inventory",
        name: "Warehouse",
        pricePerMonth: 19,
        sortOrder: 1,
        satelliteKey: "finance_core",
        trialEligibleInTrial: true,
    },
    {
        key: "manufacturing",
        name: "Manufacturing",
        pricePerMonth: 29,
        sortOrder: 2,
        satelliteKey: "finance_core",
        trialEligibleInTrial: true,
    },
    {
        key: "hr_full",
        name: "HR & Payroll",
        pricePerMonth: 29,
        sortOrder: 3,
        satelliteKey: "finance_core",
        trialEligibleInTrial: true,
    },
    {
        key: "platform_workforce",
        name: "Workforce Hub (CP)",
        pricePerMonth: 0,
        sortOrder: 3,
        satelliteKey: "platform_workforce",
        trialEligibleInTrial: true,
    },
    {
        key: "platform_workforce_base",
        name: "Workforce Essential (2 AZN / person)",
        pricePerMonth: 0,
        sortOrder: 31,
        satelliteKey: "platform_workforce",
        trialEligibleInTrial: true,
    },
    {
        key: "platform_workforce_pro",
        name: "Workforce Professional (4 AZN / person)",
        pricePerMonth: 0,
        sortOrder: 32,
        satelliteKey: "platform_workforce",
        trialEligibleInTrial: true,
    },
    {
        key: "platform_workforce_premium",
        name: "Workforce Premium (6 AZN / person)",
        pricePerMonth: 0,
        sortOrder: 33,
        satelliteKey: "platform_workforce",
        trialEligibleInTrial: true,
    },
    {
        key: "ifrs_mapping",
        name: "IFRS",
        pricePerMonth: 39,
        sortOrder: 4,
        satelliteKey: "finance_core",
        trialEligibleInTrial: true,
    },
    {
        key: pricing_module_keys_1.PRICING_MODULE_ACCOUNTING_BOOK_EXTRA,
        name: "Extra accounting book (slot)",
        pricePerMonth: 19,
        sortOrder: 5,
        satelliteKey: "finance_core",
        trialEligibleInTrial: false,
        isPremium: false,
    },
    { key: "tax_pro", name: "Tax Pro", pricePerMonth: 39, sortOrder: 10, isPremium: true },
    { key: "trade_pro", name: "Trade Pro", pricePerMonth: 39, sortOrder: 11, isPremium: true },
    { key: "audit_hub", name: "Audit Hub", pricePerMonth: 99, sortOrder: 12, isPremium: true },
    {
        key: "trade_credit_control",
        name: "Trade Credit Control",
        pricePerMonth: 99,
        sortOrder: 16,
        isPremium: true,
        satelliteKey: "finance_core",
        trialEligibleInTrial: false,
    },
    {
        key: "trade_credit_factor_lead",
        name: "Trade Credit Factor Lead",
        pricePerMonth: 99,
        sortOrder: 17,
        isPremium: true,
        satelliteKey: "finance_core",
        trialEligibleInTrial: false,
    },
    {
        key: "compliance_pro",
        name: "Risk & Compliance (ERM)",
        pricePerMonth: 99,
        sortOrder: 13,
        isPremium: true,
    },
    {
        key: "contract_management_pro",
        name: "Contract Management",
        pricePerMonth: 29,
        sortOrder: 14,
        isPremium: true,
        satelliteKey: "finance_core",
    },
    {
        key: "gov_budget_pro",
        name: "Gov Budget (B2G)",
        pricePerMonth: 39,
        sortOrder: 15,
        isPremium: true,
        satelliteKey: "finance_core",
    },
    {
        key: "mgmt_budget_pro",
        name: "Management budget (commercial)",
        pricePerMonth: 39,
        sortOrder: 151,
        isPremium: true,
        satelliteKey: "finance_core",
    },
    {
        key: "contract_payapp_ks",
        name: "Construction PayApp / KS-2 KS-3 print",
        pricePerMonth: 39,
        sortOrder: 16,
        isPremium: true,
        satelliteKey: "finance_core",
    },
    {
        key: "procurement_tenders_pro",
        name: "Procurement tenders / award",
        pricePerMonth: 39,
        sortOrder: 17,
        isPremium: true,
        satelliteKey: "finance_core",
    },
    {
        key: "platform_notifications",
        name: "Notifications Pack",
        pricePerMonth: 19,
        sortOrder: 20,
        isPremium: false,
    },
    {
        key: "platform_notifications_sms",
        name: "Notifications Pack — SMS",
        pricePerMonth: 0,
        sortOrder: 21,
        isPremium: false,
    },
    {
        key: "platform_storage",
        name: "Cloud Storage (S3)",
        pricePerMonth: 19,
        sortOrder: 22,
        isPremium: false,
    },
    {
        key: "platform_reference_data",
        name: "ERA Data Hub Bronze (Reference Data API)",
        pricePerMonth: 29,
        sortOrder: 23,
        isPremium: false,
        satelliteKey: "platform_datahub",
    },
    {
        key: "platform_datahub_silver",
        name: "ERA Data Hub Silver (VÖEN enrich)",
        pricePerMonth: 39,
        sortOrder: 24,
        isPremium: false,
        satelliteKey: "platform_datahub",
    },
    {
        key: "platform_datahub_gold",
        name: "ERA Data Hub Gold (real-time / BI)",
        pricePerMonth: 99,
        sortOrder: 25,
        isPremium: false,
        satelliteKey: "platform_datahub",
    },
    {
        key: "platform_booking",
        name: "Universal Booking Engine",
        pricePerMonth: 29,
        sortOrder: 26,
        isPremium: false,
    },
    {
        key: "platform_portal",
        name: "Client Portal",
        pricePerMonth: 19,
        sortOrder: 27,
        isPremium: false,
    },
    {
        key: "platform_domain",
        name: "White-Label Domain",
        pricePerMonth: 19,
        sortOrder: 28,
        isPremium: false,
    },
    {
        key: "platform_domain_org",
        name: "White-Label Domain Org Pack",
        pricePerMonth: 29,
        sortOrder: 281,
        isPremium: false,
    },
    {
        key: "platform_loyalty",
        name: "Cross-Loyalty Engine",
        pricePerMonth: 29,
        sortOrder: 29,
        isPremium: false,
    },
    {
        key: "platform_delivery",
        name: "Delivery Orchestrator",
        pricePerMonth: 29,
        sortOrder: 30,
        isPremium: false,
    },
    {
        key: "platform_payments",
        name: "Fintech Gateway (take-rate)",
        pricePerMonth: 0,
        sortOrder: 33,
        isPremium: false,
    },
    ...INDUSTRY_SATELLITE_SEED.map((s) => ({
        key: s.key,
        name: s.name,
        pricePerMonth: s.pricePerMonth,
        sortOrder: s.sortOrder,
        isPremium: false,
        satelliteKey: null,
        trialEligibleInTrial: true,
    })),
    // Hotel PMS submodules (9-key taxonomy)
    {
        key: "hotel_core",
        name: "PMS Core (Front Office, Front Cash, Night Audit)",
        pricePerMonth: 29,
        sortOrder: 110,
        isPremium: false,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_housekeeping",
        name: "Housekeeping & Room Rack",
        pricePerMonth: 19,
        sortOrder: 111,
        isPremium: false,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_service",
        name: "Service & maintenance",
        pricePerMonth: 19,
        sortOrder: 1115,
        isPremium: false,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_migration_pro",
        name: "Migration PRO (guest registration to migration service)",
        pricePerMonth: 39,
        sortOrder: 1116,
        isPremium: true,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_distribution",
        name: "Channel Manager (OTA & Direct)",
        pricePerMonth: 39,
        sortOrder: 112,
        isPremium: true,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_agency_portal",
        name: "Agency Portal (B2B extranet)",
        pricePerMonth: 39,
        sortOrder: 1125,
        isPremium: true,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_passport_scan",
        name: "Passport MRZ scan",
        pricePerMonth: 19,
        sortOrder: 1126,
        isPremium: true,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_guest_experience",
        name: "Guest Profiles & Tasks",
        pricePerMonth: 29,
        sortOrder: 113,
        isPremium: true,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_spa_scheduling",
        name: "SPA & Procedures",
        pricePerMonth: 29,
        sortOrder: 114,
        isPremium: true,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_transfers",
        name: "Transfers",
        pricePerMonth: 19,
        sortOrder: 115,
        isPremium: false,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_banquets",
        name: "Banquets & BEO",
        pricePerMonth: 29,
        sortOrder: 116,
        isPremium: true,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_medical_sanatorium",
        name: "Medical & Sanatorium",
        pricePerMonth: 39,
        sortOrder: 117,
        isPremium: true,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "hotel_setup_advanced",
        name: "Advanced master data",
        pricePerMonth: 19,
        sortOrder: 118,
        isPremium: false,
        satelliteKey: "industry_hotel_pms",
    },
    {
        key: "clinic_lab",
        name: "Laboratory",
        pricePerMonth: 29,
        sortOrder: 205,
        isPremium: false,
        satelliteKey: "industry_clinic",
        trialEligibleInTrial: true,
    },
    {
        key: "clinic_insurance",
        name: "Insurance / DMS eligibility",
        pricePerMonth: 39,
        sortOrder: 212,
        isPremium: false,
        satelliteKey: "industry_clinic",
        trialEligibleInTrial: true,
    },
    {
        key: "clinic_inpatient",
        name: "Inpatient / bed management",
        pricePerMonth: 39,
        sortOrder: 213,
        isPremium: false,
        satelliteKey: "industry_clinic",
        trialEligibleInTrial: true,
    },
    {
        key: "clinic_telehealth",
        name: "Telehealth",
        pricePerMonth: 39,
        sortOrder: 214,
        isPremium: false,
        satelliteKey: "industry_clinic",
        trialEligibleInTrial: true,
    },
    {
        key: "banking_core",
        name: "Bank Core (kernel)",
        pricePerMonth: 99,
        sortOrder: 120,
        isPremium: false,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_payments",
        name: "Payments hub",
        pricePerMonth: 29,
        sortOrder: 121,
        isPremium: false,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_deposits",
        name: "Deposits",
        pricePerMonth: 19,
        sortOrder: 122,
        isPremium: false,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_loans",
        name: "Lending",
        pricePerMonth: 29,
        sortOrder: 123,
        isPremium: false,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_aml",
        name: "AML / Compliance",
        pricePerMonth: 39,
        sortOrder: 124,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_regreporting",
        name: "Regulatory reporting",
        pricePerMonth: 39,
        sortOrder: 125,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_dbo",
        name: "Digital banking (DBO)",
        pricePerMonth: 19,
        sortOrder: 126,
        isPremium: false,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_cards",
        name: "Cards",
        pricePerMonth: 29,
        sortOrder: 127,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_treasury",
        name: "Treasury / ALM",
        pricePerMonth: 39,
        sortOrder: 128,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_risk",
        name: "Risk management",
        pricePerMonth: 39,
        sortOrder: 129,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_trade",
        name: "Trade finance",
        pricePerMonth: 39,
        sortOrder: 130,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_collections",
        name: "Collections / recovery",
        pricePerMonth: 29,
        sortOrder: 131,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_cash",
        name: "Cash / vault ops",
        pricePerMonth: 19,
        sortOrder: 132,
        isPremium: false,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_islamic",
        name: "Islamic banking window",
        pricePerMonth: 39,
        sortOrder: 133,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_wealth",
        name: "Custody / safekeeping (thin)",
        pricePerMonth: 29,
        sortOrder: 134,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_markets",
        name: "Markets front office (derivatives/bonds)",
        pricePerMonth: 39,
        sortOrder: 135,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_pension",
        name: "Pension / social contributions",
        pricePerMonth: 19,
        sortOrder: 136,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "banking_psa",
        name: "Public sector TSA accounts",
        pricePerMonth: 19,
        sortOrder: 137,
        isPremium: true,
        satelliteKey: "industry_banking",
    },
    {
        key: "fixed_assets",
        name: "Fixed Assets",
        pricePerMonth: 19,
        sortOrder: 5,
        satelliteKey: "finance_core",
        trialEligibleInTrial: true,
    },
    {
        key: "consolidation_pro",
        name: "Holding Consolidation",
        pricePerMonth: 39,
        sortOrder: 16,
        isPremium: false,
        satelliteKey: "finance_core",
    },
    {
        key: "clinic_nurse_roster",
        name: "Nurse roster / procedure post",
        pricePerMonth: 19,
        sortOrder: 215,
        satelliteKey: "industry_clinic",
        trialEligibleInTrial: true,
    },
    {
        key: "clinic_registry_emr",
        name: "EMR / visit protocols",
        pricePerMonth: 39,
        sortOrder: 216,
        satelliteKey: "industry_clinic",
        trialEligibleInTrial: true,
    },
    {
        key: "clinic_sanatorium",
        name: "Sanatorium chart",
        pricePerMonth: 99,
        sortOrder: 217,
        satelliteKey: "industry_clinic",
        trialEligibleInTrial: true,
    },
    {
        key: "fnb_kitchen_kds",
        name: "F&B Kitchen KDS",
        pricePerMonth: 19,
        sortOrder: 300,
        satelliteKey: "industry_fnb_pos",
        trialEligibleInTrial: true,
    },
    {
        key: "fnb_waiter_pin",
        name: "ERA Kafe Zal (5 waiter PINs)",
        pricePerMonth: 19,
        sortOrder: 301,
        satelliteKey: "industry_fnb_pos",
        trialEligibleInTrial: true,
    },
    {
        key: "fnb_qr_menu",
        name: "ERA Kafe QR menu (same prices, no guest order)",
        pricePerMonth: 19,
        sortOrder: 304,
        satelliteKey: "industry_fnb_pos",
        trialEligibleInTrial: true,
    },
    {
        key: "platform_onsite_visit",
        name: "On-site support visit (one-shot)",
        pricePerMonth: 19,
        sortOrder: 40,
        isPremium: false,
    },
    {
        key: "fnb_delivery_hub",
        name: "F&B delivery hub",
        pricePerMonth: 29,
        sortOrder: 302,
        satelliteKey: "industry_fnb_pos",
    },
    {
        key: "fnb_recipes_bom",
        name: "F&B recipes / TTK BOM",
        pricePerMonth: 39,
        sortOrder: 303,
        satelliteKey: "industry_fnb_pos",
    },
    {
        key: "fnb_buffet_planner",
        name: "F&B Buffet Planner",
        pricePerMonth: 39,
        sortOrder: 305,
        satelliteKey: "industry_fnb_pos",
        trialEligibleInTrial: true,
    },
    {
        key: "retail_promotions",
        name: "Retail promotions",
        pricePerMonth: 19,
        sortOrder: 310,
        satelliteKey: "industry_retail",
        trialEligibleInTrial: true,
    },
    {
        key: "retail_presets_pack",
        name: "Retail vertical presets",
        pricePerMonth: 29,
        sortOrder: 311,
        satelliteKey: "industry_retail",
    },
    {
        key: "retail_omni_replenish",
        name: "Retail omni replenish",
        pricePerMonth: 39,
        sortOrder: 312,
        satelliteKey: "industry_retail",
    },
    {
        key: "auto_b2b_parts",
        name: "Auto B2B parts procurement",
        pricePerMonth: 19,
        sortOrder: 320,
        satelliteKey: "industry_auto_service",
        trialEligibleInTrial: true,
    },
    {
        key: "auto_norm_tecdoc",
        name: "Auto norms / TecDoc",
        pricePerMonth: 39,
        sortOrder: 321,
        satelliteKey: "industry_auto_service",
    },
    {
        key: "logistics_fuel_waybills",
        name: "Logistics fuel / waybills",
        pricePerMonth: 19,
        sortOrder: 330,
        satelliteKey: "industry_logistics",
        trialEligibleInTrial: true,
    },
    {
        key: "logistics_driver_mobile",
        name: "Logistics driver mobile + POD",
        pricePerMonth: 29,
        sortOrder: 331,
        satelliteKey: "industry_logistics",
    },
    {
        key: "logistics_tariff_matrix",
        name: "Logistics tariff matrix / COD",
        pricePerMonth: 39,
        sortOrder: 332,
        satelliteKey: "industry_logistics",
    },
    {
        key: "construction_daily_logs",
        name: "Construction daily logs / punch list",
        pricePerMonth: 19,
        sortOrder: 340,
        satelliteKey: "industry_construction",
        trialEligibleInTrial: true,
    },
    {
        key: "construction_machinery",
        name: "Construction machinery hours",
        pricePerMonth: 29,
        sortOrder: 341,
        satelliteKey: "industry_construction",
    },
    {
        key: "construction_boq",
        name: "Construction BOQ (ops estimate)",
        pricePerMonth: 29,
        sortOrder: 342,
        satelliteKey: "industry_construction",
    },
    {
        key: "construction_estimate_hierarchy",
        name: "Construction estimate hierarchy (5-level smeta)",
        pricePerMonth: 39,
        sortOrder: 3425,
        satelliteKey: "industry_construction",
    },
    {
        key: "construction_smeta_rate_engine",
        name: "Construction smeta rate engine (norms)",
        pricePerMonth: 39,
        sortOrder: 3426,
        satelliteKey: "industry_construction",
    },
    {
        key: "construction_schedule",
        name: "Construction schedule / Gantt",
        pricePerMonth: 19,
        sortOrder: 343,
        satelliteKey: "industry_construction",
        trialEligibleInTrial: true,
    },
    {
        key: "construction_cde",
        name: "Construction CDE / drawings",
        pricePerMonth: 29,
        sortOrder: 344,
        satelliteKey: "industry_construction",
    },
    {
        key: "construction_project_depth",
        name: "Construction project depth (RFI / change / parties)",
        pricePerMonth: 29,
        sortOrder: 345,
        satelliteKey: "industry_construction",
    },
    {
        key: "construction_bim_lite",
        name: "Construction BIM lite (element refs)",
        pricePerMonth: 19,
        sortOrder: 346,
        satelliteKey: "industry_construction",
    },
    {
        key: "wholesale_credit_limits",
        name: "Wholesale credit-limit display",
        pricePerMonth: 19,
        sortOrder: 350,
        satelliteKey: "industry_wholesale",
        trialEligibleInTrial: true,
    },
    {
        key: "wholesale_pick_pack",
        name: "Wholesale pick / pack / TTN",
        pricePerMonth: 29,
        sortOrder: 351,
        satelliteKey: "industry_wholesale",
    },
    {
        key: "crm_geo_visits",
        name: "CRM geo visits",
        pricePerMonth: 19,
        sortOrder: 360,
        satelliteKey: "industry_crm",
        trialEligibleInTrial: true,
    },
    {
        key: "crm_omni_inbox",
        name: "CRM omni inbox",
        pricePerMonth: 29,
        sortOrder: 361,
        satelliteKey: "industry_crm",
    },
    {
        key: "crm_selections",
        name: "CRM selections (post-sale)",
        pricePerMonth: 19,
        sortOrder: 362,
        satelliteKey: "industry_crm",
    },
    {
        key: "crm_warranty",
        name: "CRM warranty cases",
        pricePerMonth: 19,
        sortOrder: 363,
        satelliteKey: "industry_crm",
    },
];
async function ensureSatellites(prisma) {
    await prisma.satellite.upsert({
        where: { key: "finance_core" },
        create: {
            key: "finance_core",
            name: "Finance Core",
            verticalSlug: "finance",
            sortOrder: 50,
        },
        update: { name: "Finance Core" },
    });
    const verticalByKey = {
        industry_hotel_pms: "hotel",
        industry_fnb_pos: "fnb",
        industry_retail: "retail",
        industry_logistics: "logistics",
        industry_construction: "construction",
        industry_crm: "crm",
        industry_auto_service: "auto",
        industry_clinic: "clinic",
        industry_wholesale: "wholesale",
        industry_banking: "banking",
    };
    for (const s of INDUSTRY_SATELLITE_SEED) {
        await prisma.satellite.upsert({
            where: { key: s.key },
            create: {
                key: s.key,
                name: s.name,
                verticalSlug: verticalByKey[s.key] ?? s.key.replace("industry_", ""),
                sortOrder: s.sortOrder,
            },
            update: { name: s.name },
        });
    }
    // Site-only product rows (Workforce / Data HUB). Not in INDUSTRY_SATELLITE_KEYS.
    await (0, site_catalog_seed_1.ensurePlatformSiteSatellites)(prisma);
}
function moduleSeedData(m) {
    const catalogKind = (0, hotel_module_keys_1.inferPricingCatalogKind)(m.key);
    let satelliteKey = m.satelliteKey ??
        (0, pricing_catalog_canon_1.inferSatelliteKeyFromModuleKey)(m.key);
    if (!satelliteKey && FINANCE_TRIAL_ELIGIBLE.has(m.key)) {
        satelliteKey = "finance_core";
    }
    if (!satelliteKey && (m.key === "nas" || m.key === "consolidation_pro" || m.key === "fixed_assets")) {
        satelliteKey = "finance_core";
    }
    let trialEligibleInTrial = m.trialEligibleInTrial ?? false;
    if (!trialEligibleInTrial) {
        if (FINANCE_TRIAL_ELIGIBLE.has(m.key))
            trialEligibleInTrial = true;
        if (INDUSTRY_TRIAL_ELIGIBLE.has(m.key)) {
            trialEligibleInTrial = true;
        }
        if (m.key === "hotel_core")
            trialEligibleInTrial = true;
        if (m.key === "nas")
            trialEligibleInTrial = true;
    }
    return {
        key: m.key,
        name: m.name,
        pricePerMonth: new client_1.Prisma.Decimal(m.pricePerMonth),
        sortOrder: m.sortOrder,
        isPremium: m.isPremium ?? false,
        catalogKind,
        satelliteKey,
        trialEligibleInTrial,
    };
}
async function seedPricingModuleIfEmpty(prisma) {
    await ensureSatellites(prisma);
    const n = await prisma.pricingModule.count();
    if (n === 0) {
        for (const m of exports.PRICING_MODULE_SEED_DEFAULTS) {
            await prisma.pricingModule.create({ data: moduleSeedData(m) });
        }
        return;
    }
    await ensureMissingPricingModules(prisma);
    await syncPricingModuleCatalog(prisma);
}
async function ensureMissingPricingModules(prisma) {
    await ensureSatellites(prisma);
    for (const m of exports.PRICING_MODULE_SEED_DEFAULTS) {
        const existing = await prisma.pricingModule.findUnique({
            where: { key: m.key },
            select: { id: true },
        });
        if (existing)
            continue;
        try {
            await prisma.pricingModule.create({ data: moduleSeedData(m) });
        }
        catch (e) {
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError &&
                e.code === "P2002") {
                continue;
            }
            throw e;
        }
    }
}
function sameModuleSet(a, b) {
    if (a.length !== b.length)
        return false;
    const right = new Set(b);
    return a.every((k) => right.has(k));
}
/** Trial / constructor plans entitle from `customConfig.modules`, not only `activeModules`. */
function rewriteCustomConfigModules(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
        return null;
    const base = raw;
    if (!Array.isArray(base.modules))
        return null;
    const modules = base.modules.filter((m) => typeof m === "string");
    const next = (0, pricing_catalog_canon_1.rewriteCatalogActiveModules)(modules);
    if (sameModuleSet(modules, next))
        return null;
    return { ...base, modules: next };
}
async function rewriteCatalogEntitlementArrays(prisma) {
    const retired = [
        ...pricing_catalog_canon_1.RETIRED_CLINIC_MODULE_KEYS,
        ...pricing_catalog_canon_1.RETIRED_CONSTRUCTION_MODULE_KEYS,
    ];
    const orgs = await prisma.organization.findMany({
        where: { activeModules: { hasSome: retired } },
        select: { id: true, activeModules: true },
    });
    for (const row of orgs) {
        const next = (0, pricing_catalog_canon_1.rewriteCatalogActiveModules)(row.activeModules);
        await prisma.organization.update({
            where: { id: row.id },
            data: { activeModules: next },
        });
    }
    const subs = await prisma.organizationSubscription.findMany({
        where: { activeModules: { hasSome: retired } },
        select: { id: true, activeModules: true },
    });
    for (const row of subs) {
        const next = (0, pricing_catalog_canon_1.rewriteCatalogActiveModules)(row.activeModules);
        await prisma.organizationSubscription.update({
            where: { id: row.id },
            data: { activeModules: next },
        });
    }
    const configured = await prisma.organizationSubscription.findMany({
        select: { id: true, customConfig: true },
    });
    for (const row of configured) {
        const customConfig = rewriteCustomConfigModules(row.customConfig);
        if (!customConfig)
            continue;
        await prisma.organizationSubscription.update({
            where: { id: row.id },
            data: { customConfig },
        });
    }
    const bills = await prisma.tenantBilling.findMany({
        where: { activeModules: { hasSome: retired } },
        select: { organizationId: true, activeModules: true },
    });
    for (const row of bills) {
        const next = (0, pricing_catalog_canon_1.rewriteCatalogActiveModules)(row.activeModules);
        await prisma.tenantBilling.update({
            where: { organizationId: row.organizationId },
            data: { activeModules: next },
        });
    }
    const bundles = await prisma.pricingBundle.findMany({
        select: { id: true, moduleKeys: true },
    });
    for (const row of bundles) {
        if (!Array.isArray(row.moduleKeys))
            continue;
        const keys = row.moduleKeys.filter((m) => typeof m === "string");
        const next = (0, pricing_catalog_canon_1.rewriteCatalogActiveModules)(keys);
        if (sameModuleSet(keys, next))
            continue;
        await prisma.pricingBundle.update({
            where: { id: row.id },
            data: { moduleKeys: next },
        });
    }
}
/** Align existing catalog rows to freeze defaults (price, name, premium, satellite). */
async function syncPricingModuleCatalog(prisma) {
    await ensureSatellites(prisma);
    await rewriteCatalogEntitlementArrays(prisma);
    for (const m of exports.PRICING_MODULE_SEED_DEFAULTS) {
        const data = moduleSeedData(m);
        await prisma.pricingModule.upsert({
            where: { key: m.key },
            create: data,
            update: {
                name: data.name,
                pricePerMonth: data.pricePerMonth,
                sortOrder: data.sortOrder,
                isPremium: data.isPremium,
                catalogKind: data.catalogKind,
                satelliteKey: data.satelliteKey,
                trialEligibleInTrial: data.trialEligibleInTrial,
            },
        });
    }
    await prisma.pricingModule.deleteMany({
        where: {
            key: {
                in: [...pricing_catalog_canon_1.RETIRED_CLINIC_MODULE_KEYS, ...pricing_catalog_canon_1.RETIRED_CONSTRUCTION_MODULE_KEYS],
            },
        },
    });
    // Public marketing profiles / industries — idempotent; never wipes human texts.
    await (0, site_catalog_seed_1.seedSiteCatalog)(prisma);
}
