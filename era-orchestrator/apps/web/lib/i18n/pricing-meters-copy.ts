import type { Locale } from "@era/i18n-common";

export type PricingMeterRow = {
  id: string;
  label: string;
  included: string;
  overage: string;
};

export type PricingMetersCopy = {
  tocTitle: string;
  tocCore: string;
  tocBundles: string;
  tocIndustries: string;
  tocAddons: string;
  tocPremium: string;
  tocMeters: string;
  tocSpend: string;
  metersTitle: string;
  metersHint: string;
  metersCanonNote: string;
  includedCol: string;
  overageCol: string;
  spendTitle: string;
  spendHint: string;
  unavailableBanner: string;
  unavailableSkuNote: string;
  rows: PricingMeterRow[];
};

const ru: PricingMetersCopy = {
  tocTitle: "Содержание",
  tocCore: "ERA Core",
  tocBundles: "Пакеты",
  tocIndustries: "Продукты",
  tocAddons: "Add-on",
  tocPremium: "Premium",
  tocMeters: "Метры",
  tocSpend: "Потолок расхода",
  metersTitle: "Метры и ёмкость",
  metersHint:
    "После включённого лимита — постоплата. Счета входят в документы. Workforce 2/4/6 AZN — XOR, не путать с ERP-логином ERA Core.",
  metersCanonNote: "Таблица канона каталога. Живые SKU модулей — в секциях выше, когда API отвечает.",
  includedCol: "Включено",
  overageCol: "Сверх лимита",
  spendTitle: "Потолок расхода (вторично)",
  spendHint:
    "Spend tier — страховка постоплаты, не продукт. SKU и метры выше важнее T0–T3.",
  unavailableBanner: "Живой список SKU временно недоступен. Ниже — канон метров; конструктор модулей появится, когда API ответит.",
  unavailableSkuNote: "Секции Core / продукты / add-on скрыты, пока GET /v1/public/pricing не вернёт каталог.",
  rows: [
    { id: "ocr", label: "OCR", included: "50 стр. в ERA Core", overage: "0.02 AZN / стр." },
    { id: "docs", label: "Документы (вкл. счета)", included: "1000 / мес в NAS", overage: "5 AZN / 1000" },
    { id: "storage", label: "Хранение", included: "20 GB в SKU Storage 19 AZN", overage: "0.50 AZN / GB" },
    { id: "sms", label: "SMS", included: "Оператор + платформа", overage: "оператор + 0.01 AZN" },
    { id: "wa", label: "WhatsApp", included: "По факту", overage: "0.05 AZN / сообщение" },
    { id: "erp", label: "ERP-логин ERA Core", included: "1 в ERA Core", overage: "2 AZN / логин" },
    { id: "legal", label: "Юрлицо", included: "1 в ERA Core", overage: "19 AZN / VÖEN" },
    { id: "headcount", label: "Headcount Workforce", included: "нет (XOR Essential/Pro/Premium)", overage: "2 / 4 / 6 AZN за человека" },
    { id: "rooms", label: "Номера (Hotel)", included: "5 в базовом доступе", overage: "4 AZN / номер" },
    { id: "cabinet", label: "Кабинет (Clinic)", included: "5 в EMR или санатории", overage: "19 AZN / кабинет" },
    { id: "bed", label: "Койка (Clinic)", included: "5 в стационаре", overage: "19 AZN / койка" },
    { id: "pos", label: "POS / касса / пост", included: "1 в базовом доступе (F&B, Retail, Auto)", overage: "19 AZN / единица" },
    { id: "vehicle", label: "ТС (Logistics)", included: "2 в базовом доступе", overage: "5 AZN / машина" },
    { id: "site", label: "Площадка (Construction)", included: "1 в базовом доступе", overage: "29 AZN / объект" },
    { id: "wh", label: "Склад (Wholesale)", included: "1 в базовом доступе", overage: "19 AZN / склад" },
    { id: "crm", label: "CRM seat", included: "1 в базовом доступе", overage: "5 AZN / место" },
    { id: "branch", label: "Филиал (Bank)", included: "1 в базовом доступе", overage: "39 AZN / филиал" },
    { id: "outlet", label: "Outlet (общий)", included: "по Базовый доступ вертикали", overage: "19 AZN" },
    { id: "acq", label: "Эквайринг", included: "—", overage: "1.5%" },
  ],
};

const az: PricingMetersCopy = {
  tocTitle: "Mündəricat",
  tocCore: "ERA Core",
  tocBundles: "Paketlər",
  tocIndustries: "Məhsullar",
  tocAddons: "Add-on",
  tocPremium: "Premium",
  tocMeters: "Metrlər",
  tocSpend: "Xərc tavanı",
  metersTitle: "Metrlər və tutum",
  metersHint:
    "Daxil limitdən sonra post-ödəniş. Qaimələr sənədlərə daxildir. Workforce 2/4/6 AZN XOR-dur, ERA Core ERP login deyil.",
  metersCanonNote: "Kataloq kanonu. Canlı SKU-lar API cavab verəndə yuxarı bölmələrdədir.",
  includedCol: "Daxildir",
  overageCol: "Limitdən artıq",
  spendTitle: "Xərc tavanı (ikinci dərəcəli)",
  spendHint: "Spend tier post-ödəniş sığortasıdır, məhsul deyil. SKU və metrlər T0–T3-dən vacibdir.",
  unavailableBanner:
    "Canlı SKU siyahısı müvəqqəti əlçatan deyil. Aşağıda metr kanonu var; API cavab verəndə konstruktor görünəcək.",
  unavailableSkuNote: "Core / məhsul / add-on bölmələri GET /v1/public/pricing kataloqu qaytarana qədər gizlidir.",
  rows: [
    { id: "ocr", label: "OCR", included: "ERA Core-da 50 səhifə", overage: "0.02 AZN / səh." },
    { id: "docs", label: "Sənədlər (qaimələr daxil)", included: "NAS-da 1000 / ay", overage: "5 AZN / 1000" },
    { id: "storage", label: "Yaddaş", included: "Storage SKU 19 AZN-də 20 GB", overage: "0.50 AZN / GB" },
    { id: "sms", label: "SMS", included: "Operator + platforma", overage: "operator + 0.01 AZN" },
    { id: "wa", label: "WhatsApp", included: "Fakt üzrə", overage: "0.05 AZN / mesaj" },
    { id: "erp", label: "ERA Core ERP login", included: "ERA Core-da 1", overage: "2 AZN / login" },
    { id: "legal", label: "Hüquqi şəxs", included: "ERA Core-da 1", overage: "19 AZN / VÖEN" },
    { id: "headcount", label: "Workforce headcount", included: "yox (XOR Essential/Pro/Premium)", overage: "2 / 4 / 6 AZN / nəfər" },
    { id: "rooms", label: "Otaq (Hotel)", included: "əsas girişdə 5", overage: "4 AZN / otaq" },
    { id: "cabinet", label: "Kabinet (Clinic)", included: "EMR və ya sanatoriyada 5", overage: "19 AZN / kabinet" },
    { id: "bed", label: "Çarpayı (Clinic)", included: "Stasionarda 5", overage: "19 AZN / çarpayı" },
    { id: "pos", label: "POS / kassa / post", included: "əsas girişdə 1 (F&B, Retail, Auto)", overage: "19 AZN / vahid" },
    { id: "vehicle", label: "NQ (Logistics)", included: "əsas girişdə 2", overage: "5 AZN / maşın" },
    { id: "site", label: "Sahə (Construction)", included: "əsas girişdə 1", overage: "29 AZN / obyekt" },
    { id: "wh", label: "Anbar (Wholesale)", included: "əsas girişdə 1", overage: "19 AZN / anbar" },
    { id: "crm", label: "CRM yer", included: "əsas girişdə 1", overage: "5 AZN / yer" },
    { id: "branch", label: "Filial (Bank)", included: "əsas girişdə 1", overage: "39 AZN / filial" },
    { id: "outlet", label: "Outlet (ümumi)", included: "vertikal Əsas giriş üzrə", overage: "19 AZN" },
    { id: "acq", label: "Ekvarinq", included: "—", overage: "1.5%" },
  ],
};

const en: PricingMetersCopy = {
  tocTitle: "Contents",
  tocCore: "ERA Core",
  tocBundles: "Bundles",
  tocIndustries: "Products",
  tocAddons: "Add-on",
  tocPremium: "Premium",
  tocMeters: "Meters",
  tocSpend: "Spend ceiling",
  metersTitle: "Meters and capacity",
  metersHint:
    "After the included limit — postpaid. Invoices count as documents. Workforce 2/4/6 AZN is XOR; do not mix with ERA Core ERP login.",
  metersCanonNote: "Catalog canon table. Live module SKUs appear in sections above when the API responds.",
  includedCol: "Included",
  overageCol: "Above limit",
  spendTitle: "Spend ceiling (secondary)",
  spendHint: "Spend tier is postpaid insurance, not a product. SKUs and meters above matter more than T0–T3.",
  unavailableBanner:
    "Live SKU list is temporarily unavailable. Meter canon below; the module builder appears when the API responds.",
  unavailableSkuNote: "Core / satellite / add-on sections are hidden until GET /v1/public/pricing returns the catalog.",
  rows: [
    { id: "ocr", label: "OCR", included: "50 pages in ERA Core", overage: "0.02 AZN / page" },
    { id: "docs", label: "Documents (incl. invoices)", included: "1000 / mo in NAS", overage: "5 AZN / 1000" },
    { id: "storage", label: "Storage", included: "20 GB in Storage SKU 19 AZN", overage: "0.50 AZN / GB" },
    { id: "sms", label: "SMS", included: "Carrier + platform", overage: "carrier + 0.01 AZN" },
    { id: "wa", label: "WhatsApp", included: "As used", overage: "0.05 AZN / message" },
    { id: "erp", label: "ERA Core ERP login", included: "1 in ERA Core", overage: "2 AZN / login" },
    { id: "legal", label: "Legal entity", included: "1 in ERA Core", overage: "19 AZN / VÖEN" },
    {
      id: "headcount",
      label: "Workforce headcount",
      included: "none (XOR Essential/Pro/Premium)",
      overage: "2 / 4 / 6 AZN per person",
    },
    { id: "rooms", label: "Room (Hotel)", included: "5 in Base access", overage: "4 AZN / room" },
    { id: "cabinet", label: "Cabinet (Clinic)", included: "5 in EMR or sanatorium", overage: "19 AZN / cabinet" },
    { id: "bed", label: "Bed (Clinic)", included: "5 in inpatient", overage: "19 AZN / bed" },
    { id: "pos", label: "POS / register / bay", included: "1 in Base access (F&B, Retail, Auto)", overage: "19 AZN / unit" },
    { id: "vehicle", label: "Vehicle (Logistics)", included: "2 in Base access", overage: "5 AZN / vehicle" },
    { id: "site", label: "Site (Construction)", included: "1 in Base access", overage: "29 AZN / site" },
    { id: "wh", label: "Warehouse (Wholesale)", included: "1 in Base access", overage: "19 AZN / warehouse" },
    { id: "crm", label: "CRM seat", included: "1 in Base access", overage: "5 AZN / seat" },
    { id: "branch", label: "Branch (Bank)", included: "1 in Base access", overage: "39 AZN / branch" },
    { id: "outlet", label: "Outlet (generic)", included: "per vertical Base access", overage: "19 AZN" },
    { id: "acq", label: "Acquiring", included: "—", overage: "1.5%" },
  ],
};

export function getPricingMetersCopy(locale: Locale): PricingMetersCopy {
  if (locale === "ru") return ru;
  if (locale === "en") return en;
  return az;
}
