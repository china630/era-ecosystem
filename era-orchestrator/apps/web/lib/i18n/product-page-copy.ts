import type { Locale } from "@era/i18n-common";

export type ProductPageCopy = {
  featuresTitle: string;
  audienceTitle: string;
  baseAccessTitle: string;
  modulesTitle: string;
  pricingTitle: string;
  pricingToday: string;
  pricingAfterTrial: string;
  integrationsTitle: string;
  faqTitle: string;
  ctaTrial: string;
  ctaCalc: string;
  ctaDemo: string;
  finalCtaHeadline: string;
  gateLineFoundation: string;
  gateLineProduct: string;
  gateLineProductRooms: string;
  gateLineModuleCore: string;
  modelFixed: string;
  modelPremium: string;
  modelPilot: string;
  perMonth: string;
  perMonthShort: string;
  perEmployeeMonth: string;
  perUnitMonth: string;
  takeRate: string;
  payPerUse: string;
  oneOff: string;
  included: string;
  accessPricePrefix: string;
  priceCompositionFootnote: string;
  exampleTitle: string;
  statusLive: string;
  statusPartial: string;
  statusPlanned: string;
  goToProduct: string;
  expand: string;
  collapse: string;
  minCardHint: string;
  capacityOverage: string;
  yearlyDiscount: string;
};

const RU: ProductPageCopy = {
  featuresTitle: "Что делает",
  audienceTitle: "Для кого",
  baseAccessTitle: "Из чего складывается цена",
  modulesTitle: "Модули",
  pricingTitle: "Пример расчёта",
  pricingToday: "Сегодня",
  pricingAfterTrial: "После триала",
  integrationsTitle: "Интеграции с продуктами ERA",
  faqTitle: "Частые вопросы",
  ctaTrial: "3 месяца бесплатно",
  ctaCalc: "Рассчитать для себя",
  ctaDemo: "Демо",
  finalCtaHeadline: "Начните с триала или запросите демо",
  gateLineFoundation: "Учёт ERA Core",
  gateLineProduct: "Доступ — {name}",
  gateLineProductRooms:
    "{included} {unit} включено, далее {price} AZN/мес за {unitOne}",
  gateLineModuleCore: "Модуль «Ядро PMS» (стойка, касса стойки, ночной аудит)",
  modelFixed: "фиксированная плата",
  modelPremium: "Расширенный",
  modelPilot: "Пилот",
  perMonth: "AZN/мес",
  perMonthShort: "AZN/мес",
  perEmployeeMonth: "{price} AZN за сотрудника/мес",
  perUnitMonth: "{price} AZN/мес за {unit}",
  takeRate: "{rate}% от оборота",
  payPerUse: "по факту",
  oneOff: "{price} AZN разово",
  included: "без доплаты",
  accessPricePrefix: "Доступ",
  priceCompositionFootnote: "Сегодня 0 AZN, 3 месяца бесплатно. Годовая оплата −{pct}%.",
  exampleTitle: "Пример",
  statusLive: "работает",
  statusPartial: "частично",
  statusPlanned: "в разработке",
  goToProduct: "Перейти к продукту",
  expand: "Развернуть",
  collapse: "Свернуть",
  minCardHint: "Описание скоро появится в каталоге.",
  capacityOverage: "Сверх лимита ({unit})",
  yearlyDiscount: "Годовая скидка",
};

const AZ: ProductPageCopy = {
  featuresTitle: "Nə edir",
  audienceTitle: "Kim üçündür",
  baseAccessTitle: "Qiymət nədən ibarətdir",
  modulesTitle: "Modullar",
  pricingTitle: "Hesablama nümunəsi",
  pricingToday: "Bu gün",
  pricingAfterTrial: "Sınaqdan sonra",
  integrationsTitle: "ERA məhsulları ilə inteqrasiya",
  faqTitle: "Tez-tez verilən suallar",
  ctaTrial: "3 ay pulsuz",
  ctaCalc: "Özün üçün hesabla",
  ctaDemo: "Demo",
  finalCtaHeadline: "Sınaqla başlayın və ya demo tələb edin",
  gateLineFoundation: "ERA Core uçot",
  gateLineProduct: "Giriş — {name}",
  gateLineProductRooms:
    "{included} {unit} daxildir, əlavə hər biri — {price} AZN/ay ({unitOne})",
  gateLineModuleCore: "«PMS nüvəsi» modulu (resepsiya, kassa, gecə auditi)",
  modelFixed: "sabit ödəniş",
  modelPremium: "Genişləndirilmiş",
  modelPilot: "Pilot",
  perMonth: "AZN/ay",
  perMonthShort: "AZN/ay",
  perEmployeeMonth: "hər işçi {price} AZN/ay",
  perUnitMonth: "{price} AZN/ay — {unit}",
  takeRate: "dövriyyənin {rate}%-i",
  payPerUse: "istifadəyə görə",
  oneOff: "{price} AZN birdəfəlik",
  included: "əlavə ödənişsiz",
  accessPricePrefix: "Giriş",
  priceCompositionFootnote: "Bu gün 0 AZN, 3 ay pulsuz. İllik ödəniş −{pct}%.",
  exampleTitle: "Nümunə",
  statusLive: "işləyir",
  statusPartial: "qismən",
  statusPlanned: "hazırlanır",
  goToProduct: "Məhsula keç",
  expand: "Aç",
  collapse: "Bağla",
  minCardHint: "Təsvir tezliklə kataloqda.",
  capacityOverage: "Limitdən artıq ({unit})",
  yearlyDiscount: "İllik endirim",
};

const EN: ProductPageCopy = {
  featuresTitle: "What it does",
  audienceTitle: "Who it's for",
  baseAccessTitle: "How price is composed",
  modulesTitle: "Modules",
  pricingTitle: "Example quote",
  pricingToday: "Today",
  pricingAfterTrial: "After trial",
  integrationsTitle: "Integrations with ERA products",
  faqTitle: "FAQ",
  ctaTrial: "3 months free",
  ctaCalc: "Calculate for yourself",
  ctaDemo: "Demo",
  finalCtaHeadline: "Start with a trial or request a demo",
  gateLineFoundation: "ERA Core accounting",
  gateLineProduct: "Access — {name}",
  gateLineProductRooms:
    "{included} {unit} included, then {price} AZN/mo per {unitOne}",
  gateLineModuleCore: "PMS Core module (front desk, front cash, night audit)",
  modelFixed: "fixed monthly fee",
  modelPremium: "Premium",
  modelPilot: "Pilot",
  perMonth: "AZN/mo",
  perMonthShort: "AZN/mo",
  perEmployeeMonth: "{price} AZN per employee/mo",
  perUnitMonth: "{price} AZN/mo per {unit}",
  takeRate: "{rate}% of turnover",
  payPerUse: "pay per use",
  oneOff: "{price} AZN one-off",
  included: "no extra charge",
  accessPricePrefix: "Access",
  priceCompositionFootnote: "Today 0 AZN, 3 months free. Annual billing −{pct}%.",
  exampleTitle: "Example",
  statusLive: "live",
  statusPartial: "partial",
  statusPlanned: "planned",
  goToProduct: "Open product",
  expand: "Expand",
  collapse: "Collapse",
  minCardHint: "Description coming to the catalog soon.",
  capacityOverage: "Over limit ({unit})",
  yearlyDiscount: "Annual discount",
};

export function getProductPageCopy(locale: Locale): ProductPageCopy {
  if (locale === "ru") return RU;
  if (locale === "en") return EN;
  return AZ;
}