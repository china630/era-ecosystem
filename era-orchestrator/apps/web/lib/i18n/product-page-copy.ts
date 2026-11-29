import type { Locale } from "@era/i18n-common";

export type ProductPageCopy = {
  baseAccessTitle: string;
  modulesTitle: string;
  pricingTitle: string;
  pricingToday: string;
  pricingAfterTrial: string;
  integrationsTitle: string;
  mapNeighborsTitle: string;
  faqTitle: string;
  ctaTrial: string;
  ctaCalc: string;
  ctaCalcMode: string;
  gateLineFoundation: string;
  gateLineProduct: string;
  gateLineProductRooms: string;
  gateLineModuleCore: string;
  modelFixed: string;
  modelPremium: string;
  perMonth: string;
  exampleTitle: string;
  exampleRooms: string;
  statusLive: string;
  statusPartial: string;
  statusPlanned: string;
  goToProduct: string;
  expand: string;
  collapse: string;
  minCardHint: string;
  benefitsFallback: [string, string, string];
  hotelPmsCoreModuleName: string;
};

const RU: ProductPageCopy = {
  baseAccessTitle: "Что входит в базу и сколько она стоит",
  modulesTitle: "Модули",
  pricingTitle: "Как считается цена",
  pricingToday: "Сегодня",
  pricingAfterTrial: "После триала",
  integrationsTitle: "Интеграции с продуктами ERA",
  mapNeighborsTitle: "Соседи на схеме",
  faqTitle: "Частые вопросы",
  ctaTrial: "3 месяца бесплатно",
  ctaCalc: "Рассчитать этот продукт",
  ctaCalcMode: "Режим «Собрать самому»",
  gateLineFoundation: "Учёт ERA Core",
  gateLineProduct: "Базовый доступ {name}",
  gateLineProductRooms:
    "Включено {included} {unit}; каждый следующий — {price} AZN/мес",
  gateLineModuleCore: "Модуль «Ядро PMS» (стойка, касса стойки, ночной аудит)",
  modelFixed: "фиксированная плата",
  modelPremium: "расширенный модуль",
  perMonth: "AZN/мес",
  exampleTitle: "Пример расчёта",
  exampleRooms: "Городской отель, 20 номеров, пакет City + учёт",
  statusLive: "работает",
  statusPartial: "частично",
  statusPlanned: "в разработке",
  goToProduct: "Перейти к продукту",
  expand: "Развернуть",
  collapse: "Свернуть",
  minCardHint: "Описание скоро появится в каталоге.",
  benefitsFallback: [
    "Операции и учёт в одной экосистеме",
    "Модули по мере роста — без смены платформы",
    "Триал 3 месяца на базовый состав",
  ],
  hotelPmsCoreModuleName: "Ядро PMS",
};

const AZ: ProductPageCopy = {
  baseAccessTitle: "Bazaya nə daxildir və qiyməti",
  modulesTitle: "Modullar",
  pricingTitle: "Qiymət necə hesablanır",
  pricingToday: "Bu gün",
  pricingAfterTrial: "Sınaqdan sonra",
  integrationsTitle: "ERA məhsulları ilə inteqrasiya",
  mapNeighborsTitle: "Sxemdə qonşular",
  faqTitle: "Tez-tez verilən suallar",
  ctaTrial: "3 ay pulsuz",
  ctaCalc: "Bu məhsulu hesabla",
  ctaCalcMode: "«Özüm yığ» rejimi",
  gateLineFoundation: "ERA Core uçot",
  gateLineProduct: "{name} baza girişi",
  gateLineProductRooms:
    "{included} {unit} daxildir; hər əlavə — {price} AZN/ay",
  gateLineModuleCore: "«PMS nüvəsi» modulu (resepsiya, kassa, gecə auditi)",
  modelFixed: "sabit ödəniş",
  modelPremium: "genişləndirilmiş modul",
  perMonth: "AZN/ay",
  exampleTitle: "Hesablama nümunəsi",
  exampleRooms: "Şəhər oteli, 20 otaq, City paketi + uçot",
  statusLive: "işləyir",
  statusPartial: "qismən",
  statusPlanned: "hazırlanır",
  goToProduct: "Məhsula keç",
  expand: "Aç",
  collapse: "Bağla",
  minCardHint: "Təsvir tezliklə kataloqda.",
  benefitsFallback: [
    "Əməliyyatlar və uçot bir ekosistemdə",
    "Böyüdükcə modullar",
    "3 aylıq sınaq",
  ],
  hotelPmsCoreModuleName: "PMS nüvəsi",
};

const EN: ProductPageCopy = {
  baseAccessTitle: "What base access includes and costs",
  modulesTitle: "Modules",
  pricingTitle: "How price is calculated",
  pricingToday: "Today",
  pricingAfterTrial: "After trial",
  integrationsTitle: "Integrations with ERA products",
  mapNeighborsTitle: "Neighbors on the map",
  faqTitle: "FAQ",
  ctaTrial: "3 months free",
  ctaCalc: "Calculate this product",
  ctaCalcMode: "Build it yourself mode",
  gateLineFoundation: "ERA Core accounting",
  gateLineProduct: "Base access — {name}",
  gateLineProductRooms:
    "{included} {unit} included; each extra — {price} AZN/mo",
  gateLineModuleCore: "PMS Core module (front desk, front cash, night audit)",
  modelFixed: "fixed monthly fee",
  modelPremium: "premium add-on",
  perMonth: "AZN/mo",
  exampleTitle: "Example",
  exampleRooms: "City hotel, 20 rooms, City package + accounting",
  statusLive: "live",
  statusPartial: "partial",
  statusPlanned: "planned",
  goToProduct: "Open product",
  expand: "Expand",
  collapse: "Collapse",
  minCardHint: "Description coming to the catalog soon.",
  benefitsFallback: [
    "Ops and accounting in one ecosystem",
    "Add modules as you grow",
    "3-month trial on base composition",
  ],
  hotelPmsCoreModuleName: "PMS Core",
};

export function getProductPageCopy(locale: Locale): ProductPageCopy {
  if (locale === "ru") return RU;
  if (locale === "en") return EN;
  return AZ;
}