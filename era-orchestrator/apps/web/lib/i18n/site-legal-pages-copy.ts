import type { Locale } from "@era/i18n-common";

export type LegalPageCopy = {
  title: string;
  intro: string;
  sections: Array<{ heading: string; body: string }>;
  ctaDemo: string;
  ctaContact: string;
};

const PRIVACY: Record<Locale, LegalPageCopy> = {
  ru: {
    title: "Конфиденциальность",
    intro:
      "ERA 365 обрабатывает данные организации только для предоставления сервиса и поддержки. Мы не продаём персональные данные третьим лицам.",
    sections: [
      {
        heading: "Что собираем",
        body: "Учётные данные, контакты организации, данные подписки и журналы доступа — в объёме, нужном для работы платформы.",
      },
      {
        heading: "Где храним",
        body: "Данные размещаются в инфраструктуре, выбранной для вашей организации. PII персон может храниться в MDM с шифрованием.",
      },
      {
        heading: "Вопросы",
        body: "По запросам на доступ или удаление данных: chingiz@era-365.online, телефон +994 77 350 70 70.",
      },
    ],
    ctaDemo: "Запросить демо",
    ctaContact: "Контакты",
  },
  en: {
    title: "Privacy",
    intro:
      "ERA 365 processes organization data only to deliver the service and support. We do not sell personal data to third parties.",
    sections: [
      {
        heading: "What we collect",
        body: "Account details, organization contacts, subscription data, and access logs — only what the platform needs to operate.",
      },
      {
        heading: "Where it lives",
        body: "Data is hosted in infrastructure chosen for your organization. Person PII may live in MDM with encryption.",
      },
      {
        heading: "Questions",
        body: "For access or deletion requests: chingiz@era-365.online, phone +994 77 350 70 70.",
      },
    ],
    ctaDemo: "Request a demo",
    ctaContact: "Contact",
  },
  az: {
    title: "Məxfilik",
    intro:
      "ERA 365 təşkilat məlumatlarını yalnız xidmət və dəstək üçün emal edir. Şəxsi məlumatları üçüncü tərəflərə satmırıq.",
    sections: [
      {
        heading: "Nə toplayırıq",
        body: "Hesab məlumatları, təşkilat əlaqələri, abunəlik və giriş jurnalları — platformanın işləməsi üçün lazım olan həcmdə.",
      },
      {
        heading: "Harada saxlanılır",
        body: "Məlumatlar təşkilatınız üçün seçilmiş infrastrukturda yerləşir. Şəxs PII şifrələmə ilə MDM-də ola bilər.",
      },
      {
        heading: "Suallar",
        body: "Giriş və ya silinmə sorğuları üçün: chingiz@era-365.online, telefon +994 77 350 70 70.",
      },
    ],
    ctaDemo: "Demo sorğusu",
    ctaContact: "Əlaqə",
  },
};

const STATUS: Record<Locale, LegalPageCopy> = {
  ru: {
    title: "Статус сервиса",
    intro:
      "Краткий статус публичных сервисов ERA 365. Детальные инциденты публикуем по мере необходимости.",
    sections: [
      {
        heading: "Сайт era-365.online",
        body: "Маркетинг, калькулятор и каталог — штатный режим. При сбое обновите страницу или напишите на chingiz@era-365.online.",
      },
      {
        heading: "Кабинет app.era-365.online",
        body: "Регистрация организаций и launcher — основной вход для клиентов. Следите за объявлениями команды поддержки.",
      },
      {
        heading: "API",
        body: "Публичные каталоги: /api/public/site-catalog и /api/public/pricing. При 5xx — свяжитесь с нами.",
      },
    ],
    ctaDemo: "Запросить демо",
    ctaContact: "Контакты",
  },
  en: {
    title: "Service status",
    intro:
      "Short status of ERA 365 public services. We publish incident notes when needed.",
    sections: [
      {
        heading: "era-365.online",
        body: "Marketing, calculator, and catalog — normal operation. On errors, refresh or email chingiz@era-365.online.",
      },
      {
        heading: "app.era-365.online",
        body: "Org registration and launcher — main client entry. Watch for support announcements.",
      },
      {
        heading: "API",
        body: "Public catalogs: /api/public/site-catalog and /api/public/pricing. On 5xx — contact us.",
      },
    ],
    ctaDemo: "Request a demo",
    ctaContact: "Contact",
  },
  az: {
    title: "Xidmət statusu",
    intro:
      "ERA 365 ictimai xidmətlərinin qısa statusu. Lazım olanda insident qeydlərini paylaşırıq.",
    sections: [
      {
        heading: "era-365.online",
        body: "Marketinq, kalkulyator və kataloq — normal rejim. Xəta olanda səhifəni yeniləyin və ya chingiz@era-365.online yazın.",
      },
      {
        heading: "app.era-365.online",
        body: "Təşkilat qeydiyyatı və launcher — əsas müştəri girişi. Dəstək elanlarına baxın.",
      },
      {
        heading: "API",
        body: "İctimai kataloqlar: /api/public/site-catalog və /api/public/pricing. 5xx olanda bizimlə əlaqə.",
      },
    ],
    ctaDemo: "Demo sorğusu",
    ctaContact: "Əlaqə",
  },
};

const PARTNERS: Record<Locale, LegalPageCopy> = {
  ru: {
    title: "Партнёрам ERA 365",
    intro:
      "Публичная страница для интеграторов и реселлеров. Личный кабинет партнёра открывается после согласования условий — не требует входа с этой страницы.",
    sections: [
      {
        heading: "Что предлагаем",
        body: "Внедрение отраслевых продуктов ERA 365: отели, клиники, F&B, розница и учёт ERA Core. Пилоты и поэтапный запуск.",
      },
      {
        heading: "Как начать",
        body: "Оставьте заявку на демо или напишите на chingiz@era-365.online. Мы согласуем модель сотрудничества и доступ в кабинет.",
      },
      {
        heading: "Контакты",
        body: "+994 77 350 70 70, WhatsApp, chingiz@era-365.online.",
      },
    ],
    ctaDemo: "Запросить демо",
    ctaContact: "Связаться",
  },
  en: {
    title: "ERA 365 partners",
    intro:
      "Public page for integrators and resellers. The partner workspace is enabled after terms are agreed — no login required here.",
    sections: [
      {
        heading: "What we offer",
        body: "ERA 365 industry products: hotels, clinics, F&B, retail, and ERA Core accounting. Pilots and phased rollouts.",
      },
      {
        heading: "How to start",
        body: "Send a demo request or email chingiz@era-365.online. We align the partnership model and workspace access.",
      },
      {
        heading: "Contacts",
        body: "+994 77 350 70 70, WhatsApp, chingiz@era-365.online.",
      },
    ],
    ctaDemo: "Request a demo",
    ctaContact: "Contact us",
  },
  az: {
    title: "ERA 365 tərəfdaşları",
    intro:
      "İnteqratorlar və reselər üçün ictimai səhifə. Tərəfdaş kabineti şərtlər razılaşdırılandan sonra açılır — burada giriş tələb olunmur.",
    sections: [
      {
        heading: "Nə təklif edirik",
        body: "ERA 365 sənaye məhsulları: otel, klinika, F&B, retail və ERA Core uçotu. Pilotlar və mərhələli işə salma.",
      },
      {
        heading: "Necə başlamaq",
        body: "Demo sorğusu göndərin və ya chingiz@era-365.online yazın. Əməkdaşlıq modelini və kabinet girişini razılaşdırırıq.",
      },
      {
        heading: "Əlaqə",
        body: "+994 77 350 70 70, WhatsApp, chingiz@era-365.online.",
      },
    ],
    ctaDemo: "Demo sorğusu",
    ctaContact: "Əlaqə",
  },
};

export function getPrivacyCopy(locale: Locale): LegalPageCopy {
  return PRIVACY[locale] ?? PRIVACY.az;
}

export function getStatusCopy(locale: Locale): LegalPageCopy {
  return STATUS[locale] ?? STATUS.az;
}

export function getPartnersCopy(locale: Locale): LegalPageCopy {
  return PARTNERS[locale] ?? PARTNERS.az;
}