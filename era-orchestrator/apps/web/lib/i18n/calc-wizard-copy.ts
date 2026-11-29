import type { Locale } from "@era/i18n-common";

export type CalcWizardCopy = {
  kicker: string;
  title: string;
  lead: string;
  modePick: string;
  modeBuild: string;
  stepIndustry: string;
  stepType: string;
  stepScale: string;
  stepNeeds: string;
  industryTitle: string;
  moreIndustries: string;
  typeTitle: string;
  typeHint: string;
  sanatoriumLink: string;
  scaleTitle: string;
  scaleHint: string;
  needsTitle: string;
  recommendedTitle: string;
  recommendedEmpty: string;
  buildLead: string;
  productTitle: string;
  modulesTitle: string;
  limitsTitle: string;
  limitsExpand: string;
  limitsCollapse: string;
  selectedCount: (n: number, total: number) => string;
  gateLine: (name: string, price: string, included: number, unitPrice: string) => string;
  todayLabel: string;
  todayZero: string;
  afterTrialLabel: string;
  perMonth: string;
  trialCta: string;
  quoteCta: string;
  expertCta: string;
  copyLink: string;
  copied: string;
  quoteFootnote: string;
  unavailable: string;
  lineCore: string;
  lineAccess: string;
  lineBundle: string;
  lineCapacity: (extra: number) => string;
  requestQuoteTitle: string;
  requestQuoteName: string;
  requestQuoteEmail: string;
  requestQuoteSend: string;
  requestQuoteThanks: string;
  fixedModel: string;
  premiumModel: string;
  /** Capacity helper under limits: "{included} included, then {unitPrice}". */
  capacityIncluded: (included: number, unitPrice: string) => string;
};

const ru: CalcWizardCopy = {
  kicker: "Калькулятор",
  title: "Соберите подписку под свой объект",
  lead: "Два входа, один расчёт. Смета справа всегда показывает «сегодня 0, после триала — X».",
  modePick: "Подобрать за меня",
  modeBuild: "Собрать самому",
  stepIndustry: "1. Отрасль",
  stepType: "2. Тип",
  stepScale: "3. Масштаб",
  stepNeeds: "4. Нужды",
  industryTitle: "Отрасль",
  moreIndustries: "Ещё отрасли…",
  typeTitle: "Тип бизнеса",
  typeHint: "Пресеты из каталога. «Санаторий» — отдельная отрасль.",
  sanatoriumLink: "Санаторий →",
  scaleTitle: "Масштаб",
  scaleHint:
    "Для отеля считаются номера (5 входят в доступ, каждый следующий — 4 AZN/мес).",
  needsTitle: "Что нужно, кроме базы",
  recommendedTitle: "Рекомендуемый набор",
  recommendedEmpty: "Выберите отрасль и тип объекта — состав подставится автоматически.",
  buildLead:
    "Прямой выбор продукта и модулей. Лимиты свёрнуты в блок «Лимиты».",
  productTitle: "Продукт",
  modulesTitle: "Модули",
  limitsTitle: "Лимиты",
  limitsExpand: "Развернуть",
  limitsCollapse: "Свернуть",
  selectedCount: (n, total) => `· выбрано ${n} из ${total}`,
  gateLine: (name, price, included, unitPrice) =>
    `${name} · ${price}/мес · приложение и ${included} включено, далее ${unitPrice}`,
  todayLabel: "Сегодня",
  todayZero: "0 AZN",
  afterTrialLabel: "После триала",
  perMonth: "AZN/мес",
  trialCta: "3 месяца бесплатно",
  quoteCta: "Получить предложение",
  expertCta: "Настроить детально",
  copyLink: "Скопировать ссылку",
  copied: "Скопировано",
  quoteFootnote: "Тот же расчёт, что и в экспертном калькуляторе. PDF и письмо — позже.",
  unavailable: "Прайс временно недоступен. Попробуйте позже.",
  lineCore: "ERA Core",
  lineAccess: "Доступ",
  lineBundle: "Пакет",
  lineCapacity: (extra) => `Номера сверх лимита (${extra})`,
  requestQuoteTitle: "Получить предложение",
  requestQuoteName: "Имя",
  requestQuoteEmail: "Email",
  requestQuoteSend: "Отправить",
  requestQuoteThanks: "Спасибо — мы свяжемся с вами.",
  fixedModel: "фикс",
  premiumModel: "расширенный",
  capacityIncluded: (included, unitPrice) =>
    `${included} включено, далее ${unitPrice}`,
};

const az: CalcWizardCopy = {
  ...ru,
  kicker: "Kalkulyator",
  title: "Obyektiniz üçün abunəni yığın",
  lead: "İki giriş, bir hesab. Sağda həmişə «bu gün 0, sınaqdan sonra — X».",
  modePick: "Mənim üçün seç",
  modeBuild: "Özüm yığıram",
  stepIndustry: "1. Sənaye",
  stepType: "2. Növ",
  stepScale: "3. Miqyas",
  stepNeeds: "4. Ehtiyaclar",
  industryTitle: "Sənaye",
  moreIndustries: "Digər sənayələr…",
  typeTitle: "Biznes növü",
  typeHint: "Kataloqdan preseti. «Sanatoriya» ayrı sənayədir.",
  sanatoriumLink: "Sanatoriya →",
  scaleTitle: "Miqyas",
  scaleHint: "Otel üçün otaqlar sayılır (5 girişdə, hər əlavə — 4 AZN/ay).",
  needsTitle: "Bazadan əlavə nə lazımdır",
  recommendedTitle: "Tövsiyə olunan dəst",
  recommendedEmpty: "Sənaye və növ seçin — tərkib avtomatik dolacaq.",
  buildLead: "Birbaşa məhsul və modul seçimi. Limitlər «Limitlər» blokundadır.",
  productTitle: "Məhsul",
  modulesTitle: "Modullar",
  limitsTitle: "Limitlər",
  limitsExpand: "Aç",
  limitsCollapse: "Bağla",
  todayLabel: "Bu gün",
  todayZero: "0 AZN",
  afterTrialLabel: "Sınaqdan sonra",
  perMonth: "AZN/ay",
  trialCta: "3 ay pulsuz",
  quoteCta: "Təklif al",
  expertCta: "Ətraflı tənzimlə",
  copyLink: "Linki kopyala",
  copied: "Kopyalandı",
  quoteFootnote: "Ekspert kalkulyatoru ilə eyni hesab. PDF və məktub — sonra.",
  unavailable: "Qiymət müvəqqəti əlçatan deyil.",
  lineCore: "ERA Core",
  lineAccess: "Giriş",
  lineBundle: "Paket",
  lineCapacity: (extra) => `Limitdən artıq otaqlar (${extra})`,
  requestQuoteTitle: "Təklif al",
  requestQuoteName: "Ad",
  requestQuoteEmail: "Email",
  requestQuoteSend: "Göndər",
  requestQuoteThanks: "Təşəkkür — əlaqə saxlayacağıq.",
  fixedModel: "sabit",
  premiumModel: "genişləndirilmiş",
  capacityIncluded: (included, unitPrice) =>
    `${included} daxildir, sonra ${unitPrice}`,
};

const en: CalcWizardCopy = {
  ...ru,
  kicker: "Calculator",
  title: "Build a subscription for your property",
  lead: "Two entry paths, one engine. The quote always shows today 0, after trial — X.",
  modePick: "Recommend for me",
  modeBuild: "Build myself",
  stepIndustry: "1. Industry",
  stepType: "2. Type",
  stepScale: "3. Scale",
  stepNeeds: "4. Needs",
  industryTitle: "Industry",
  moreIndustries: "More industries…",
  typeTitle: "Business type",
  typeHint: "Presets from the catalog. Sanatorium is a separate industry.",
  sanatoriumLink: "Sanatorium →",
  scaleTitle: "Scale",
  scaleHint: "For hotels, rooms count (5 included in access, then 4 AZN/month each).",
  needsTitle: "Beyond the baseline",
  recommendedTitle: "Recommended stack",
  recommendedEmpty: "Pick industry and type — composition fills in automatically.",
  buildLead: "Pick products and modules directly. Limits live under “Limits”.",
  productTitle: "Product",
  modulesTitle: "Modules",
  limitsTitle: "Limits",
  limitsExpand: "Expand",
  limitsCollapse: "Collapse",
  todayLabel: "Today",
  todayZero: "0 AZN",
  afterTrialLabel: "After trial",
  perMonth: "AZN/mo",
  trialCta: "3 months free",
  quoteCta: "Get a quote",
  expertCta: "Advanced setup",
  copyLink: "Copy link",
  copied: "Copied",
  quoteFootnote: "Same math as the expert calculator. PDF and email — later.",
  unavailable: "Pricing is temporarily unavailable.",
  lineCore: "ERA Core",
  lineAccess: "Access",
  lineBundle: "Bundle",
  lineCapacity: (extra) => `Rooms above included (${extra})`,
  requestQuoteTitle: "Get a quote",
  requestQuoteName: "Name",
  requestQuoteEmail: "Email",
  requestQuoteSend: "Send",
  requestQuoteThanks: "Thanks — we will get back to you.",
  fixedModel: "fixed",
  premiumModel: "extended",
  selectedCount: (n, total) => `· ${n} of ${total} selected`,
  gateLine: (name, price, included, unitPrice) =>
    `${name} · ${price}/mo · app and ${included} included, then ${unitPrice}`,
  capacityIncluded: (included, unitPrice) =>
    `${included} included, then ${unitPrice}`,
};

const BY_LOCALE: Record<Locale, CalcWizardCopy> = { az, ru, en };

export function getCalcWizardCopy(locale: Locale): CalcWizardCopy {
  return BY_LOCALE[locale] ?? ru;
}