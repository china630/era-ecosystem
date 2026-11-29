import type { Locale } from "@era/i18n-common";

export type LandingHomeV3Copy = {
  hero: {
    title: string;
    subtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    ctaMicrocopy: string;
  };
  industries: {
    kicker: string;
    title: string;
  };
  howItWorks: {
    kicker: string;
    title: string;
    steps: { title: string; body: string }[];
  };
  coreBenefits: {
    kicker: string;
    title: string;
    cards: { title: string; body: string }[];
  };
  proof: {
    title: string;
    placeholder: string;
  };
  pricingValue: {
    kicker: string;
    title: string;
    body: string;
    foundationFrom: string;
    industryFrom: string;
    trialNote: string;
    calcCta: string;
    pricingCta: string;
  };
  pilotQuiet: string;
};

const RU: LandingHomeV3Copy = {
  hero: {
    title: "Учёт и отраслевые продукты — одна платформа",
    subtitle:
      "Ядро ERA Core, отель, клиника, POS и смежные модули. Подключайте только то, что нужно вашему бизнесу.",
    ctaPrimary: "3 месяца бесплатно",
    ctaSecondary: "Подобрать под мою отрасль",
    ctaMicrocopy: "от 29 AZN/мес · карта не нужна · без карты на старте",
  },
  industries: {
    kicker: "Для кого",
    title: "Отрасли и форматы бизнеса",
  },
  howItWorks: {
    kicker: "Как это устроено",
    title: "Три шага к рабочей системе",
    steps: [
      {
        title: "Ядро учёта",
        body: "ERA Core — GL, документы, склад и налоги. Общая финансовая правда для всех продуктов.",
      },
      {
        title: "Продукт вашей отрасли",
        body: "Отель, клиника, ресторан или розница — операционные данные в своём модуле, связанном с учётом.",
      },
      {
        title: "Остальное по мере роста",
        body: "Каналы продаж, персонал, аналитика — добавляйте модули и соседние продукты без смены платформы.",
      },
    ],
  },
  coreBenefits: {
    kicker: "Что внутри ядра",
    title: "ERA Core — база экосистемы",
    cards: [
      { title: "Двойная запись", body: "NAS и международные стандарты в одном контуре." },
      { title: "Документы и склад", body: "Первичка, остатки и себестоимость без разрозненных таблиц." },
      { title: "Кадры и зарплата", body: "Штат и начисления с проводками в GL." },
      { title: "Контрагенты", body: "Единый справочник для счетов и договоров." },
      { title: "Мультитенантность", body: "Несколько юрлиц и филиалов в одной подписке." },
      { title: "Связь с продуктами", body: "События из отеля, клиники и POS попадают в учёт автоматически." },
    ],
  },
  proof: {
    title: "Кто уже с нами",
    placeholder: "Нужны реальные данные от Чингиза",
  },
  pricingValue: {
    kicker: "Цены",
    title: "Платите за то, что используете",
    body: "Ядро и отраслевой продукт оплачиваются отдельно. Модули и номера сверх лимита — по факту выбора.",
    foundationFrom: "Ядро ERA Core — от {n} AZN/мес",
    industryFrom: "Отраслевой продукт — от {n} AZN/мес (пример: Hotel PMS)",
    trialNote:
      "Пробный период 3 месяца — 0 AZN по составу, входящему в триал. Расширенные налоговые, торговые и боевой контур банка — по прайсу.",
    calcCta: "Рассчитать подписку",
    pricingCta: "Открыть прайс",
  },
  pilotQuiet: "пилот",
};

const AZ: LandingHomeV3Copy = {
  hero: {
    title: "Uçot və sənaye məhsulları — bir platforma",
    subtitle:
      "ERA Core, otel, klinika, POS və əlaqəli modullar. Biznesinizə lazım olanı qoşun.",
    ctaPrimary: "3 ay pulsuz",
    ctaSecondary: "Sənəyimə uyğun seç",
    ctaMicrocopy: "29 AZN-dan / ay · kart tələb olunmur",
  },
  industries: { kicker: "Kim üçün", title: "Sənayələr və biznes formatları" },
  howItWorks: {
    kicker: "Necə işləyir",
    title: "İşlək sistemə üç addım",
    steps: [
      { title: "Uçot nüvəsi", body: "ERA Core — GL, sənədlər, anbar və vergi." },
      { title: "Sənaye məhsulu", body: "Otel, klinika, restoran — əməliyyat məlumatları uçotla əlaqəlidir." },
      { title: "Böyüdükcə genişlənin", body: "Kanallar, işçi heyəti, analitika — ehtiyac olduqca modul əlavə edin." },
    ],
  },
  coreBenefits: {
    kicker: "Nüvədə nə var",
    title: "ERA Core — ekosistemin bazası",
    cards: [
      { title: "İkili yazılış", body: "NAS və beynəlxalq standartlar." },
      { title: "Sənədlər və anbar", body: "Sənədləşmə və qalıqlar bir yerdə." },
      { title: "Kadr və maaş", body: "Heyət və hesablamalar GL-ə ötürülür." },
      { title: "Kontragentlər", body: "Vahid soraq kitabı." },
      { title: "Multi-tenant", body: "Bir abunəlikdə bir neçə hüquqi şəxs." },
      { title: "Məhsul bağlantısı", body: "Otel və POS hadisələri uçota düşür." },
    ],
  },
  proof: { title: "Bizimlə kimlər", placeholder: "Çingizdən real məlumat lazımdır" },
  pricingValue: {
    kicker: "Qiymət",
    title: "İstifadə etdiyinizə görə ödəyin",
    body: "Nüvə və sənaye məhsulu ayrıca. Modullar və limitdən artıq həcm — seçiminizə görə.",
    foundationFrom: "ERA Core — {n} AZN-dan / ay",
    industryFrom: "Sənaye məhsulu — {n} AZN-dan / ay (məs: Hotel PMS)",
    trialNote: "3 aylıq sınaq — triala daxil olan tərkib üçün 0 AZN.",
    calcCta: "Abunəliyə hesabla",
    pricingCta: "Qiymət kataloqu",
  },
  pilotQuiet: "pilot",
};

const EN: LandingHomeV3Copy = {
  hero: {
    title: "Accounting and industry products — one platform",
    subtitle:
      "ERA Core, hotel, clinic, POS, and related modules. Turn on only what your business needs.",
    ctaPrimary: "3 months free",
    ctaSecondary: "Match my industry",
    ctaMicrocopy: "from 29 AZN/mo · no card to start",
  },
  industries: { kicker: "Who it's for", title: "Industries and business types" },
  howItWorks: {
    kicker: "How it works",
    title: "Three steps to a live stack",
    steps: [
      { title: "Accounting core", body: "ERA Core — GL, documents, inventory, and tax." },
      { title: "Your industry product", body: "Hotel, clinic, or POS — ops data linked to finance." },
      { title: "Grow as you need", body: "Add channels, workforce, and analytics without switching platforms." },
    ],
  },
  coreBenefits: {
    kicker: "Inside the core",
    title: "ERA Core — ecosystem base",
    cards: [
      { title: "Double entry", body: "NAS and international standards in one contour." },
      { title: "Documents & stock", body: "Primary docs and balances in one place." },
      { title: "HR & payroll", body: "Staff and payroll postings to GL." },
      { title: "Counterparties", body: "Single directory for invoices and contracts." },
      { title: "Multi-tenant", body: "Multiple legal entities in one subscription." },
      { title: "Product links", body: "Events from satellites flow into accounting." },
    ],
  },
  proof: { title: "Who works with us", placeholder: "Real customer data needed from Chingiz" },
  pricingValue: {
    kicker: "Pricing",
    title: "Pay for what you use",
    body: "Core and industry product are billed separately. Modules and capacity beyond included limits follow your selection.",
    foundationFrom: "ERA Core — from {n} AZN/mo",
    industryFrom: "Industry product — from {n} AZN/mo (e.g. Hotel PMS)",
    trialNote: "3-month trial — 0 AZN for trial-eligible composition. Premium tax, trade, and live bank — list price.",
    calcCta: "Build subscription",
    pricingCta: "Open pricing",
  },
  pilotQuiet: "pilot",
};

export function getLandingHomeV3Copy(locale: Locale): LandingHomeV3Copy {
  if (locale === "ru") return RU;
  if (locale === "en") return EN;
  return AZ;
}