export type EcosystemModuleStatus = "trial" | "beta" | "premium";

export type EcosystemModuleCopy = {
  slug: string;
  title: string;
  tasks: string[];
  status: EcosystemModuleStatus;
  /** pricing_modules.key or "foundation" — live price overlay on the landing grid */
  pricingKey?: string;
  priceLabel?: string;
};

export type EcosystemSectionCopy = {
  id: string;
  title: string;
  modules: EcosystemModuleCopy[];
};

export type LandingEcosystemCopy = {
  statusTrial: string;
  statusBeta: string;
  statusPremium: string;
  premiumGlowBadge: string;
  sections: EcosystemSectionCopy[];
  disclaimer: string;
};

export const landingEcosystemRu: LandingEcosystemCopy = {
  statusTrial: "Включено в trial",
  statusBeta: "Продукт",
  statusPremium: "Premium plug-in",
  premiumGlowBadge: "AI / RPA",
  disclaimer:
    "*Палитра SKU 19 / 29 / 39 / 99 AZN. Банк CBS в списке — Sandbox / Pilot; production — Custom Quote. Счета входят в документы NAS (1000/мес, далее 5 AZN / 1000).",
  sections: [
    {
      id: "operational",
      title: "ERA Core — учёт (3 месяца trial)",
      modules: [
        {
          slug: "core_accounting",
          pricingKey: "foundation",
          priceLabel: "29 AZN / мес",
          title: "ERA Core / NAS",
          status: "trial",
          tasks: [
            "Двойная запись NAS / MMUS и IFRS / MHBS",
            "Главная книга, ОСВ, закрытие периода",
            "1 ERP-логин и 1 юрлицо; 50 стр. OCR",
          ],
        },
        {
          slug: "cash_bank",
          pricingKey: "cash_bank_pro",
          priceLabel: "39 AZN / мес",
          title: "Касса и банк",
          status: "trial",
          tasks: [
            "Касса KMO/KSO, POS и банк",
            "Выписки и сверка",
            "Платёжный календарь (казначейство)",
          ],
        },
        {
          slug: "warehouse",
          pricingKey: "inventory",
          priceLabel: "19 AZN / мес",
          title: "Склад",
          status: "trial",
          tasks: ["Остатки в реальном времени", "FIFO и себестоимость", "Инвентаризация"],
        },
        {
          slug: "manufacturing",
          pricingKey: "manufacturing",
          priceLabel: "29 AZN / мес",
          title: "Производство и НЗП",
          status: "trial",
          tasks: ["Производственные заказы", "BOM / рецепты", "Счета 201 → 203 → 204"],
        },
        {
          slug: "fixed_assets",
          pricingKey: "fixed_assets",
          priceLabel: "19 AZN / мес",
          title: "Основные средства",
          status: "trial",
          tasks: ["Реестр ОС", "Амортизация NAS", "Выбытие и перемещения"],
        },
        {
          slug: "hr_payroll",
          pricingKey: "hr_full",
          priceLabel: "29 AZN / мес",
          title: "Кадры и зарплата",
          status: "trial",
          tasks: ["Штат и табель", "Начисления и налоги с ФОТ", "payroll / GL (не путать с Workforce 2/4 AZN)"],
        },
      ],
    },
    {
      id: "vertical",
      title: "Отраслевые спутники (Базовый доступ + ядра)",
      modules: [
        {
          slug: "hotel",
          pricingKey: "industry_hotel_pms",
          priceLabel: "Base access 29 AZN",
          title: "Hotel PMS",
          status: "beta",
          tasks: [
            "Base access: приложение + 5 номеров, далее 4 AZN/номер",
            "Core FO / HK / channel — отдельные SKU",
            "Resort-пакет: 197.20 AZN / мес",
          ],
        },
        {
          slug: "clinic",
          pricingKey: "industry_clinic",
          priceLabel: "Base access 29 AZN",
          title: "Clinic",
          status: "beta",
          tasks: [
            "Base access: расписание, приёмы, касса — без квоты кабинетов",
            "EMR 39 · лаборатория 29 · санаторий 99",
            "Санаторий 99 — вместе с hotel_medical_sanatorium; 5 кабинетов в модуле",
          ],
        },
        {
          slug: "fnb",
          pricingKey: "industry_fnb_pos",
          priceLabel: "Base access 29 AZN",
          title: "F&B POS",
          status: "beta",
          tasks: ["1 касса в базовом доступе, далее 19 AZN", "KDS и PIN официанта", "XOR delivery vs F&B hub"],
        },
        {
          slug: "retail",
          pricingKey: "industry_retail",
          priceLabel: "Base access 29 AZN",
          title: "Retail POS",
          status: "beta",
          tasks: ["1 касса в базовом доступе", "Промо XOR platform_loyalty", "Omni replenish"],
        },
        {
          slug: "auto",
          pricingKey: "industry_auto_service",
          priceLabel: "Base access 29 AZN",
          title: "Auto Service",
          status: "beta",
          tasks: ["1 пост в базовом доступе", "B2B запчасти", "Нормы / TecDoc"],
        },
        {
          slug: "logistics",
          pricingKey: "industry_logistics",
          priceLabel: "Base access 29 AZN",
          title: "Logistics",
          status: "beta",
          tasks: ["2 ТС в базовом доступе, далее 5 AZN", "Путевые и топливо", "Мобильный водитель / POD"],
        },
        {
          slug: "construction",
          pricingKey: "industry_construction",
          priceLabel: "Base access 29 AZN",
          title: "Construction",
          status: "beta",
          tasks: ["1 объект в базовом доступе, далее 29 AZN", "Сметы и акты", "Субподряд"],
        },
        {
          slug: "wholesale",
          pricingKey: "industry_wholesale",
          priceLabel: "Base access 29 AZN",
          title: "Wholesale",
          status: "beta",
          tasks: ["1 склад в базовом доступе", "Дистрибуция", "Опт на одном VÖEN"],
        },
        {
          slug: "crm",
          pricingKey: "industry_crm",
          priceLabel: "Base access 29 AZN",
          title: "CRM",
          status: "beta",
          tasks: ["1 место в базовом доступе, далее 5 AZN", "Полевые продажи", "Не путать с Notifications Pack"],
        },
        {
          slug: "banking",
          pricingKey: "industry_banking",
          priceLabel: "Base access 99 AZN",
          title: "Bank CBS",
          status: "beta",
          tasks: [
            "Sandbox / Pilot, 1 филиал",
            "Не коммерческий ABS",
            "Production — Custom Quote от 25 000 AZN",
          ],
        },
      ],
    },
    {
      id: "premium",
      title: "Премиальные расширения Finance",
      modules: [
        {
          slug: "tax_pro",
          pricingKey: "tax_pro",
          priceLabel: "39 AZN / мес",
          title: "Tax Pro (e-taxes)",
          status: "premium",
          tasks: ["Синхронизация e-taxes", "Декларации без ручного копирования", "Контроль лимита НДС"],
        },
        {
          slug: "trade_pro",
          pricingKey: "trade_pro",
          priceLabel: "39 AZN / мес",
          title: "Trade Pro (таможня)",
          status: "premium",
          tasks: ["e-customs / BGD", "HS и пошлины", "Связка с закупками"],
        },
        {
          slug: "compliance_pro",
          pricingKey: "compliance_pro",
          priceLabel: "99 AZN / мес",
          title: "Compliance Pro",
          status: "premium",
          tasks: ["AI-консилиум рисков", "ƏMAS из ERP", "ERM-журнал"],
        },
      ],
    },
  ],
};

export const landingEcosystemAz: LandingEcosystemCopy = {
  statusTrial: "Trial-da daxildir",
  statusBeta: "Məhsul",
  statusPremium: "Premium plug-in",
  premiumGlowBadge: "AI / RPA",
  disclaimer:
    "*SKU palitrası 19 / 29 / 39 / 99 AZN. Bank CBS siyahıda Sandbox / Pilot-dur; production — Custom Quote. Qaimələr NAS sənədlərinə daxildir (1000/ay, sonra 5 AZN / 1000).",
  sections: [
    {
      id: "operational",
      title: "ERA Core — uçot (3 aylıq trial)",
      modules: [
        {
          slug: "core_accounting",
          pricingKey: "foundation",
          priceLabel: "29 AZN / ay",
          title: "ERA Core / NAS",
          status: "trial",
          tasks: [
            "NAS / MMUS və IFRS / MHBS ikiqat yazılış",
            "Baş kitab, OSV, dövr bağlanması",
            "1 ERP login və 1 hüquqi şəxs; 50 OCR səhifə",
          ],
        },
        {
          slug: "cash_bank",
          pricingKey: "cash_bank_pro",
          priceLabel: "39 AZN / ay",
          title: "Kassa və bank",
          status: "trial",
          tasks: ["KMO/KSO kassa, POS və bank", "Çıxarış və üzləşmə", "Ödəniş təqvimi"],
        },
        {
          slug: "warehouse",
          pricingKey: "inventory",
          priceLabel: "19 AZN / ay",
          title: "Anbar",
          status: "trial",
          tasks: ["Real vaxt qalıqları", "FIFO maya dəyəri", "İnventar"],
        },
        {
          slug: "manufacturing",
          pricingKey: "manufacturing",
          priceLabel: "29 AZN / ay",
          title: "İstehsalat və NAT",
          status: "trial",
          tasks: ["İstehsalat sifarişləri", "BOM / reseptlər", "201 → 203 → 204"],
        },
        {
          slug: "fixed_assets",
          pricingKey: "fixed_assets",
          priceLabel: "19 AZN / ay",
          title: "Əsas vəsaitlər",
          status: "trial",
          tasks: ["ƏV reyestri", "NAS amortizasiya", "Köçürmə və çıxarış"],
        },
        {
          slug: "hr_payroll",
          pricingKey: "hr_full",
          priceLabel: "29 AZN / ay",
          title: "Kadr və əməkhaqqı",
          status: "trial",
          tasks: ["Ştat və tabel", "FOT vergiləri", "payroll / GL (Workforce 2/4 AZN deyil)"],
        },
      ],
    },
    {
      id: "vertical",
      title: "Sənaye məhsulları (Əsas giriş + nüvə)",
      modules: [
        {
          slug: "hotel",
          pricingKey: "industry_hotel_pms",
          priceLabel: "Base access 29 AZN",
          title: "Hotel PMS",
          status: "beta",
          tasks: [
            "Base access: tətbiq + 5 otaq, sonra 4 AZN/otaq",
            "Core FO / HK / channel — ayrıca SKU",
            "Resort paket: 197.20 AZN / ay",
          ],
        },
        {
          slug: "clinic",
          pricingKey: "industry_clinic",
          priceLabel: "Base access 29 AZN",
          title: "Clinic",
          status: "beta",
          tasks: [
            "Base access: cədvəl, qəbul, kassa — kabinet kvotası yoxdur",
            "EMR 39 · laboratoriya 29 · sanatoriya 99",
            "Sanatoriya 99 — hotel_medical_sanatorium ilə birlikdə; modulda 5 kabinet",
          ],
        },
        {
          slug: "fnb",
          pricingKey: "industry_fnb_pos",
          priceLabel: "Base access 29 AZN",
          title: "F&B POS",
          status: "beta",
          tasks: ["əsas girişdə 1 kassa, sonra 19 AZN", "KDS və ofisiant PIN", "XOR delivery vs F&B hub"],
        },
        {
          slug: "retail",
          pricingKey: "industry_retail",
          priceLabel: "Base access 29 AZN",
          title: "Retail POS",
          status: "beta",
          tasks: ["əsas girişdə 1 kassa", "Promo XOR platform_loyalty", "Omni replenish"],
        },
        {
          slug: "auto",
          pricingKey: "industry_auto_service",
          priceLabel: "Base access 29 AZN",
          title: "Auto Service",
          status: "beta",
          tasks: ["əsas girişdə 1 post", "B2B ehtiyat hissələri", "TecDoc normaları"],
        },
        {
          slug: "logistics",
          pricingKey: "industry_logistics",
          priceLabel: "Base access 29 AZN",
          title: "Logistics",
          status: "beta",
          tasks: ["əsas girişdə 2 NQ, sonra 5 AZN", "Yol vərəqəsi və yanacaq", "Sürücü mobil / POD"],
        },
        {
          slug: "construction",
          pricingKey: "industry_construction",
          priceLabel: "Base access 29 AZN",
          title: "Construction",
          status: "beta",
          tasks: ["əsas girişdə 1 obyekt, sonra 29 AZN", "Smeta və aktlar", "Subpodrat"],
        },
        {
          slug: "wholesale",
          pricingKey: "industry_wholesale",
          priceLabel: "Base access 29 AZN",
          title: "Wholesale",
          status: "beta",
          tasks: ["əsas girişdə 1 anbar", "Distribusiya", "Eyni VÖEN üzrə topdan"],
        },
        {
          slug: "crm",
          pricingKey: "industry_crm",
          priceLabel: "Base access 29 AZN",
          title: "CRM",
          status: "beta",
          tasks: ["əsas girişdə 1 yer, sonra 5 AZN", "Sahə satışları", "Notifications Pack deyil"],
        },
        {
          slug: "banking",
          pricingKey: "industry_banking",
          priceLabel: "Base access 99 AZN",
          title: "Bank CBS",
          status: "beta",
          tasks: [
            "Sandbox / Pilot, 1 filial",
            "Kommersiya ABS deyil",
            "Production — Custom Quote 25 000 AZN-dən",
          ],
        },
      ],
    },
    {
      id: "premium",
      title: "Finance premium genişləndirmələri",
      modules: [
        {
          slug: "tax_pro",
          pricingKey: "tax_pro",
          priceLabel: "39 AZN / ay",
          title: "Tax Pro (e-taxes)",
          status: "premium",
          tasks: ["e-taxes sinxron", "Bəyannamə əl ilə köçürmə olmadan", "ƏDV limiti"],
        },
        {
          slug: "trade_pro",
          pricingKey: "trade_pro",
          priceLabel: "39 AZN / ay",
          title: "Trade Pro (gömrük)",
          status: "premium",
          tasks: ["e-customs / BGD", "HS və rüsum", "Alışlarla əlaqə"],
        },
        {
          slug: "compliance_pro",
          pricingKey: "compliance_pro",
          priceLabel: "99 AZN / ay",
          title: "Compliance Pro",
          status: "premium",
          tasks: ["AI risk konsiliumu", "ƏMAS ERP-dən", "ERM jurnalı"],
        },
      ],
    },
  ],
};

export const landingEcosystemEn: LandingEcosystemCopy = {
  statusTrial: "Included in trial",
  statusBeta: "Product",
  statusPremium: "Premium plug-in",
  premiumGlowBadge: "AI / RPA",
  disclaimer:
    "*SKU palette 19 / 29 / 39 / 99 AZN. Bank CBS in the list is Sandbox / Pilot; production — Custom Quote. Invoices count as NAS documents (1000/mo, then 5 AZN / 1000).",
  sections: [
    {
      id: "operational",
      title: "ERA Core — accounting (3-month trial)",
      modules: [
        {
          slug: "core_accounting",
          pricingKey: "foundation",
          priceLabel: "29 AZN / mo",
          title: "ERA Core / NAS",
          status: "trial",
          tasks: [
            "Double-entry NAS / MMUS and IFRS / MHBS",
            "General ledger, trial balance, period close",
            "1 ERP login and 1 legal entity; 50 OCR pages",
          ],
        },
        {
          slug: "cash_bank",
          pricingKey: "cash_bank_pro",
          priceLabel: "39 AZN / mo",
          title: "Cash and bank",
          status: "trial",
          tasks: ["KMO/KSO cash, POS and bank", "Statements and reconciliation", "Payment calendar"],
        },
        {
          slug: "warehouse",
          pricingKey: "inventory",
          priceLabel: "19 AZN / mo",
          title: "Warehouse",
          status: "trial",
          tasks: ["Real-time stock", "FIFO costing", "Inventory counts"],
        },
        {
          slug: "manufacturing",
          pricingKey: "manufacturing",
          priceLabel: "29 AZN / mo",
          title: "Manufacturing and WIP",
          status: "trial",
          tasks: ["Production orders", "BOM / recipes", "201 → 203 → 204"],
        },
        {
          slug: "fixed_assets",
          pricingKey: "fixed_assets",
          priceLabel: "19 AZN / mo",
          title: "Fixed assets",
          status: "trial",
          tasks: ["FA register", "NAS depreciation", "Transfers and disposal"],
        },
        {
          slug: "hr_payroll",
          pricingKey: "hr_full",
          priceLabel: "29 AZN / mo",
          title: "HR and payroll",
          status: "trial",
          tasks: ["Staff and timesheet", "Payroll taxes", "payroll / GL (not Workforce 2/4 AZN)"],
        },
      ],
    },
    {
      id: "vertical",
      title: "Industry products (Əsas giriş + cores)",
      modules: [
        {
          slug: "hotel",
          pricingKey: "industry_hotel_pms",
          priceLabel: "Base access 29 AZN",
          title: "Hotel PMS",
          status: "beta",
          tasks: [
            "Base access: app + 5 rooms, then 4 AZN/room",
            "Core FO / HK / channel — separate SKUs",
            "Resort bundle: 197.20 AZN / mo",
          ],
        },
        {
          slug: "clinic",
          pricingKey: "industry_clinic",
          priceLabel: "Base access 29 AZN",
          title: "Clinic",
          status: "beta",
          tasks: [
            "Base access: schedule, visits, POS — no cabinet quota on Base access",
            "EMR 39 · lab 29 · sanatorium 99",
            "Sanatorium 99 — with hotel_medical_sanatorium; 5 cabinets in module",
          ],
        },
        {
          slug: "fnb",
          pricingKey: "industry_fnb_pos",
          priceLabel: "Base access 29 AZN",
          title: "F&B POS",
          status: "beta",
          tasks: ["1 POS in Base access, then 19 AZN", "KDS and waiter PIN", "XOR delivery vs F&B hub"],
        },
        {
          slug: "retail",
          pricingKey: "industry_retail",
          priceLabel: "Base access 29 AZN",
          title: "Retail POS",
          status: "beta",
          tasks: ["1 POS in Base access", "Promo XOR platform_loyalty", "Omni replenish"],
        },
        {
          slug: "auto",
          pricingKey: "industry_auto_service",
          priceLabel: "Base access 29 AZN",
          title: "Auto Service",
          status: "beta",
          tasks: ["1 bay in Base access", "B2B parts", "TecDoc norms"],
        },
        {
          slug: "logistics",
          pricingKey: "industry_logistics",
          priceLabel: "Base access 29 AZN",
          title: "Logistics",
          status: "beta",
          tasks: ["2 vehicles in Base access, then 5 AZN", "Trip sheets and fuel", "Driver mobile / POD"],
        },
        {
          slug: "construction",
          pricingKey: "industry_construction",
          priceLabel: "Base access 29 AZN",
          title: "Construction",
          status: "beta",
          tasks: ["1 site in Base access, then 29 AZN", "Estimates and acts", "Subcontractors"],
        },
        {
          slug: "wholesale",
          pricingKey: "industry_wholesale",
          priceLabel: "Base access 29 AZN",
          title: "Wholesale",
          status: "beta",
          tasks: ["1 warehouse in Base access", "Distribution", "Wholesale on one VÖEN"],
        },
        {
          slug: "crm",
          pricingKey: "industry_crm",
          priceLabel: "Base access 29 AZN",
          title: "CRM",
          status: "beta",
          tasks: ["1 seat in Base access, then 5 AZN", "Field sales", "Not the Notifications Pack"],
        },
        {
          slug: "banking",
          pricingKey: "industry_banking",
          priceLabel: "Base access 99 AZN",
          title: "Bank CBS",
          status: "beta",
          tasks: [
            "Sandbox / Pilot, 1 branch",
            "Not a commercial ABS",
            "Production — Custom Quote from 25 000 AZN",
          ],
        },
      ],
    },
    {
      id: "premium",
      title: "Finance premium extensions",
      modules: [
        {
          slug: "tax_pro",
          pricingKey: "tax_pro",
          priceLabel: "39 AZN / mo",
          title: "Tax Pro (e-taxes)",
          status: "premium",
          tasks: ["e-taxes sync", "Declarations without copy-paste", "VAT threshold control"],
        },
        {
          slug: "trade_pro",
          pricingKey: "trade_pro",
          priceLabel: "39 AZN / mo",
          title: "Trade Pro (customs)",
          status: "premium",
          tasks: ["e-customs / BGD", "HS and duties", "Procurement linkage"],
        },
        {
          slug: "compliance_pro",
          pricingKey: "compliance_pro",
          priceLabel: "99 AZN / mo",
          title: "Compliance Pro",
          status: "premium",
          tasks: ["AI risk council", "ƏMAS from ERP", "ERM journal"],
        },
      ],
    },
  ],
};
