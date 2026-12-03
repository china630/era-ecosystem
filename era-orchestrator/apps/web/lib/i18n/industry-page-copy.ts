import type { Locale } from "@era/i18n-common";

export type IndustryPageCopy = {
  breadcrumbHome: string;
  breadcrumbIndustries: string;
  statusProd: string;
  statusPilot: string;
  statusSoon: string;
  ctaPickCalc: string;
  ctaDemo: string;
  ctaTrial: string;
  painsTitle: string;
  solutionsTitle: string;
  productsTitle: string;
  businessTypesTitle: string;
  exampleTitle: string;
  pricingToday: string;
  pricingAfterTrial: string;
  faqTitle: string;
  showOnMap: string;
  hideMap: string;
  finalCtaHeadline: string;
  servedNowTitle: string;
  servedNowCta: string;
  similarTitle: string;
  goToProduct: string;
  roleCore: string;
  roleOptional: string;
  perMonthShort: string;
  accessFrom: string;
  indexFilterAll: string;
  indexFilterWorks: string;
  indexFilterPilot: string;
  indexSoonSection: string;
  indexCtaMissing: string;
  indexCtaMissingBody: string;
  indexFromPrice: string;
  inDevPresetHint: string;
};

const RU: IndustryPageCopy = {
  breadcrumbHome: "ERA 365",
  breadcrumbIndustries: "Отрасли",
  statusProd: "Работает",
  statusPilot: "Пилот",
  statusSoon: "Скоро",
  ctaPickCalc: "Подобрать под мой бизнес",
  ctaDemo: "Демо",
  ctaTrial: "3 месяца бесплатно",
  painsTitle: "Что мешает сегодня",
  solutionsTitle: "Как это решает ERA 365",
  productsTitle: "Продукты и модули",
  businessTypesTitle: "Типы бизнеса",
  exampleTitle: "Пример",
  pricingToday: "Сегодня",
  pricingAfterTrial: "После триала",
  faqTitle: "Частые вопросы",
  showOnMap: "Показать на схеме",
  hideMap: "Скрыть схему",
  finalCtaHeadline: "Начните с триала или запросите демо",
  servedNowTitle: "Что можно уже сейчас",
  servedNowCta: "Нужна эта отрасль",
  similarTitle: "Похожие отрасли",
  goToProduct: "Перейти к продукту",
  roleCore: "Основа",
  roleOptional: "Дополнительно",
  perMonthShort: "AZN/мес",
  accessFrom: "от {price} {unit}",
  indexFilterAll: "Все",
  indexFilterWorks: "Работает",
  indexFilterPilot: "Пилот",
  indexSoonSection: "Скоро",
  indexCtaMissing: "Нужной отрасли нет в списке?",
  indexCtaMissingBody: "Расскажите о бизнесе — подберём решение или добавим в roadmap.",
  indexFromPrice: "от {price} AZN/мес",
  inDevPresetHint: "В разработке — оставьте заявку",
};

const AZ: IndustryPageCopy = {
  breadcrumbHome: "ERA 365",
  breadcrumbIndustries: "Sənayələr",
  statusProd: "İşləyir",
  statusPilot: "Pilot",
  statusSoon: "Tezliklə",
  ctaPickCalc: "Biznesimə uyğun seç",
  ctaDemo: "Demo",
  ctaTrial: "3 ay pulsuz",
  painsTitle: "Bu gün nə mane olur",
  solutionsTitle: "ERA 365 bunu necə həll edir",
  productsTitle: "Məhsullar və modullar",
  businessTypesTitle: "Biznes növləri",
  exampleTitle: "Nümunə",
  pricingToday: "Bu gün",
  pricingAfterTrial: "Sınaqdan sonra",
  faqTitle: "Tez-tez verilən suallar",
  showOnMap: "Sxemdə göstər",
  hideMap: "Sxemi gizlət",
  finalCtaHeadline: "Sınaqla başlayın və ya demo sifariş edin",
  servedNowTitle: "Artıq indi nə mümkündür",
  servedNowCta: "Bu sənaye lazımdır",
  similarTitle: "Oxşar sənayələr",
  goToProduct: "Məhsula keç",
  roleCore: "Əsas",
  roleOptional: "Əlavə",
  perMonthShort: "AZN/ay",
  accessFrom: "{price} {unit}-dan",
  indexFilterAll: "Hamısı",
  indexFilterWorks: "İşləyir",
  indexFilterPilot: "Pilot",
  indexSoonSection: "Tezliklə",
  indexCtaMissing: "Siyahıda lazım sənaye yoxdur?",
  indexCtaMissingBody: "Biznesinizi danışın — həll seçək və ya plana əlavə edək.",
  indexFromPrice: "{price} AZN/ay-dan",
  inDevPresetHint: "İnkişafdadır — sorğu buraxın",
};

const EN: IndustryPageCopy = {
  breadcrumbHome: "ERA 365",
  breadcrumbIndustries: "Industries",
  statusProd: "Live",
  statusPilot: "Pilot",
  statusSoon: "Coming soon",
  ctaPickCalc: "Match my business",
  ctaDemo: "Request demo",
  ctaTrial: "3 months free",
  painsTitle: "What gets in the way today",
  solutionsTitle: "How ERA 365 solves it",
  productsTitle: "Products and modules",
  businessTypesTitle: "Business types",
  exampleTitle: "Example",
  pricingToday: "Today",
  pricingAfterTrial: "After trial",
  faqTitle: "FAQ",
  showOnMap: "Show on diagram",
  hideMap: "Hide diagram",
  finalCtaHeadline: "Start with a trial or request a demo",
  servedNowTitle: "What you can use already",
  servedNowCta: "I need this industry",
  similarTitle: "Related industries",
  goToProduct: "View product",
  roleCore: "Core",
  roleOptional: "Add-on",
  perMonthShort: "AZN/mo",
  accessFrom: "from {price} {unit}",
  indexFilterAll: "All",
  indexFilterWorks: "Live",
  indexFilterPilot: "Pilot",
  indexSoonSection: "Coming soon",
  indexCtaMissing: "Industry not listed?",
  indexCtaMissingBody: "Tell us about your business — we will suggest a fit or add it to the roadmap.",
  indexFromPrice: "from {price} AZN/mo",
  inDevPresetHint: "In development — leave a request",
};

export function getIndustryPageCopy(locale: Locale): IndustryPageCopy {
  if (locale === "ru") return RU;
  if (locale === "en") return EN;
  return AZ;
}