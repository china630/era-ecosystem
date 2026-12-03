/**
 * Build packages/database/prisma/data/site-content-v4.json from park draft + quick i18n hints.
 * Run from era-orchestrator: node scripts/build-site-content-v4.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MONOREPO = path.resolve(ROOT, "..");
const DRAFT_PATH = path.join(
  MONOREPO,
  "data/_park_site_docs/era-site-v4-content-seed-draft.json",
);
const OUT_PATH = path.join(
  ROOT,
  "packages/database/prisma/data/site-content-v4.json",
);
const MESSAGES_DIR = path.join(ROOT, "apps/web/messages");

const UNSOURCED_NOTE = "seed-draft, источник не найден";

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function localeMapEmpty(m) {
  if (!m || typeof m !== "object" || Array.isArray(m)) return true;
  return !m.az && !m.ru && !m.en;
}

function mergeSources(entry, defaults = []) {
  if (Array.isArray(entry?.contentSources) && entry.contentSources.length > 0) {
    return entry.contentSources;
  }
  const tag = String(entry?.source ?? "").toLowerCase();
  if (tag.includes("adr")) {
    return [{ path: "docs/MODULES_CATALOG.md", note: "draft source tag adr" }];
  }
  if (tag === "site" || tag.includes("site")) {
    return [{ path: "apps/web/lib/i18n/satellite-page-copy.ts" }];
  }
  if (tag === "catalog") {
    return [{ path: "docs/MODULES_CATALOG.md" }];
  }
  if (Array.isArray(entry?.sources) && entry.sources.length > 0) {
    return entry.sources.map((p) => ({ path: p }));
  }
  if (defaults.length > 0) return defaults;
  return [{ note: UNSOURCED_NOTE }];
}

function reviewFromSources(sources) {
  return sources.some((s) => s.note === UNSOURCED_NOTE) ? "unsourced" : "draft";
}

function wrapServedNow(raw) {
  if (!raw) return {};
  if (typeof raw === "string") {
    return {
      ru: raw,
      az: raw,
      en: raw,
    };
  }
  return raw;
}

function summaryFromDescriptions(desc) {
  if (!desc || localeMapEmpty(desc)) return {};
  return { az: desc.az, ru: desc.ru, en: desc.en };
}

function loadMessageSeo() {
  const locales = ["az", "ru", "en"];
  const byLocale = {};
  for (const loc of locales) {
    byLocale[loc] = readJson(path.join(MESSAGES_DIR, `${loc}.json`));
  }
  const pages = [
    "home",
    "satellites",
    "pricing",
    "industries",
    "calculator",
    "contact",
    "demo",
    "help",
    "partners",
    "status",
    "terms",
    "privacy",
  ];
  const meta = {};
  for (const pageKey of pages) {
    meta[pageKey] = {};
    for (const loc of locales) {
      const ns =
        pageKey === "home"
          ? byLocale[loc].site?.home
          : byLocale[loc].site?.[pageKey] ?? byLocale[loc].site?.pages?.[pageKey];
      const title = ns?.seoTitle?.trim() ?? "";
      const description = (ns?.seoDescription ?? "").replace(
        /control plane/gi,
        "platform",
      );
      meta[pageKey][loc] = {
        title: title ? (title.includes("ERA 365") ? title : `${title} | ERA 365`) : "",
        description,
        contentSources: title
          ? [{ path: `apps/web/messages/${loc}.json`, heading: `site.${pageKey}` }]
          : [{ note: UNSOURCED_NOTE }],
      };
    }
  }
  const fallbacks = {
    calculator: {
      az: {
        title: "Abunə kalkulyatoru | ERA 365",
        description:
          "Özünüz üçün modul və ölçüləri seçin — aylıq abunə smetasını görün.",
      },
      ru: {
        title: "Калькулятор подписки | ERA 365",
        description:
          "Подберите модули и масштаб — увидите ежемесячную смету подписки.",
      },
      en: {
        title: "Subscription calculator | ERA 365",
        description: "Pick modules and scale — see your monthly subscription quote.",
      },
    },
    help: {
      az: {
        title: "Kömək və tez-tez verilən suallar | ERA 365",
        description: "ERA 365 platforması haqqında cavablar və dəstək əlaqələri.",
      },
      ru: {
        title: "Помощь и частые вопросы | ERA 365",
        description: "Ответы о платформе ERA 365 и контакты поддержки.",
      },
      en: {
        title: "Help and FAQ | ERA 365",
        description: "Answers about the ERA 365 platform and support contacts.",
      },
    },
    contact: {
      az: {
        title: "Əlaqə | ERA 365",
        description: "Satış, demo və texniki dəstək üçün bizimlə əlaqə saxlayın.",
      },
      ru: {
        title: "Контакты | ERA 365",
        description: "Свяжитесь с нами по продажам, демо и технической поддержке.",
      },
      en: {
        title: "Contact | ERA 365",
        description: "Reach us for sales, demos, and technical support.",
      },
    },
    demo: {
      az: {
        title: "Demo sorğusu | ERA 365",
        description: "ERA 365 üçün demo və pilot müzakirəsi üçün müraciət edin.",
      },
      ru: {
        title: "Запрос демо | ERA 365",
        description: "Оставьте заявку на демо и обсуждение пилота ERA 365.",
      },
      en: {
        title: "Request a demo | ERA 365",
        description: "Request a demo and pilot discussion for ERA 365.",
      },
    },
    partners: {
      az: {
        title: "Tərəfdaşlar | ERA 365",
        description: "ERA 365 tərəfdaşlıq və inteqrasiya imkanları.",
      },
      ru: {
        title: "Партнёрам | ERA 365",
        description: "Партнёрство и интеграции с экосистемой ERA 365.",
      },
      en: {
        title: "Partners | ERA 365",
        description: "Partnership and integration options with ERA 365.",
      },
    },
    status: {
      az: {
        title: "Xidmət statusu | ERA 365",
        description: "ERA 365 xidmətlərinin cari əlçatanlıq və işləmə vəziyyəti.",
      },
      ru: {
        title: "Статус сервисов | ERA 365",
        description: "Текущая доступность и работоспособность сервисов ERA 365.",
      },
      en: {
        title: "Service status | ERA 365",
        description: "Current availability of ERA 365 services.",
      },
    },
    terms: {
      az: {
        title: "İstifadə şərtləri | ERA 365",
        description: "ERA 365 platformasından istifadə qaydaları.",
      },
      ru: {
        title: "Условия использования | ERA 365",
        description: "Правила использования платформы ERA 365.",
      },
      en: {
        title: "Terms of use | ERA 365",
        description: "Terms for using the ERA 365 platform.",
      },
    },
    privacy: {
      az: {
        title: "Məxfilik | ERA 365",
        description: "ERA 365 məxfilik siyasəti və şəxsi məlumatların emalı.",
      },
      ru: {
        title: "Конфиденциальность | ERA 365",
        description: "Политика конфиденциальности и обработки данных ERA 365.",
      },
      en: {
        title: "Privacy | ERA 365",
        description: "ERA 365 privacy policy and personal data handling.",
      },
    },
    industries: {
      az: {
        title: "Sənayələr | ERA 365",
        description: "Sektorunuza uyğun ERA 365 məhsul paketləri.",
      },
      ru: {
        title: "Отрасли | ERA 365",
        description: "Готовые наборы продуктов ERA 365 под ваш сектор.",
      },
      en: {
        title: "Industries | ERA 365",
        description: "ERA 365 product bundles tailored to your sector.",
      },
    },
  };

  for (const [pageKey, locMap] of Object.entries(fallbacks)) {
    for (const [loc, row] of Object.entries(locMap)) {
      const cur = meta[pageKey]?.[loc];
      if (!cur?.title) {
        meta[pageKey][loc] = {
          ...row,
          contentSources: [
            { path: "era-orchestrator/scripts/build-site-content-v4.mjs", note: "fallback titles" },
          ],
        };
      }
    }
  }

  return meta;
}

function buildProducts(draft) {
  const out = {};
  for (const [slug, row] of Object.entries(draft.products)) {
    const contentSources = mergeSources(row, [
      { path: "data/_park_site_docs/era-site-v4-content-seed-draft.json", heading: `products.${slug}` },
    ]);
    out[slug] = {
      satelliteKey: row.satelliteKey,
      publicSlug: slug,
      tagline: row.tagline ?? {},
      summary: row.summary ?? {},
      descriptions: row.descriptions ?? row.tagline ?? {},
      features: row.whatItDoes ?? {},
      audience: row.audience ?? {},
      faq: row.faq ?? [],
      seo: row.seo ?? {},
      contentStatus: "draft",
      contentSources,
      review: reviewFromSources(contentSources),
    };
  }
  return out;
}

function buildModules(draft) {
  const out = {};
  for (const [moduleKey, row] of Object.entries(draft.modules)) {
    const contentSources = mergeSources(row);
    const entry = {
      moduleKey,
      names: row.names ?? {},
      descriptions: row.descriptions ?? {},
      priceModel: row.priceModel ?? "fixed",
      priceUnit: row.priceUnit ?? {},
      priceNote: row.priceNote ?? {},
      features: row.features ?? {},
      contentStatus: "draft",
      contentSources,
      review: reviewFromSources(contentSources),
    };
    out[moduleKey] = entry;
  }
  return out;
}

function buildGroups(draft) {
  return draft.taxonomy.groups.map((g) => {
    const contentSources = [
      {
        path: "data/_park_site_docs/era-site-industry-taxonomy.md",
        heading: "§3 Groups",
      },
    ];
    return {
      slug: g.slug,
      sortOrder: g.sortOrder ?? 0,
      names: g.names ?? {},
      descriptions: g.descriptions ?? {},
      visibility: "VISIBLE",
      contentStatus: "draft",
      contentSources,
      review: "draft",
    };
  });
}

function buildIndustries(draft) {
  const legacy = draft.industries ?? {};
  const legacyPainsLeasing = legacy["leasing-nbco"];
  const out = {};

  for (const row of draft.taxonomy.industries) {
    const leg = legacy[row.slug] ?? (row.slug === "leasing" || row.slug === "nbco-mfi" ? legacyPainsLeasing : undefined);
    const contentSources =
      Array.isArray(row.sources) && row.sources.length > 0
        ? row.sources.map((p) => ({ path: p }))
        : mergeSources(leg ?? row, [
            {
              path: "data/_park_site_docs/era-site-industry-taxonomy.md",
              heading: `§5 ${row.slug}`,
            },
          ]);

    const slugAliases = [];
    if (row.slug === "nbco-mfi") slugAliases.push("leasing-nbco");

    const pains = leg?.pains ?? [];
    const solutions = leg?.solutions ?? [];
    const faq = leg?.faq ?? [];
    const seo = leg?.seo ?? {};

    if ((pains.length === 0 || solutions.length === 0) && row.maturity === "in_development") {
      contentSources.push({ note: UNSOURCED_NOTE });
    }

    out[row.slug] = {
      slug: row.slug,
      groupSlug: row.groupSlug ?? null,
      alsoGroupSlugs: row.alsoGroupSlugs ?? [],
      sortOrder: row.sortOrder ?? 0,
      maturityOverride: row.maturity ?? null,
      names: row.names ?? leg?.names ?? {},
      descriptions: row.descriptions ?? leg?.descriptions ?? {},
      tagline: {},
      body: {},
      summary: summaryFromDescriptions(row.descriptions ?? leg?.descriptions),
      pains,
      solutions,
      faq,
      seo,
      servedNow: wrapServedNow(row.servedNow),
      slugAliases,
      visibility: row.maturity === "in_development" ? "VISIBLE" : "VISIBLE",
      contentStatus: "draft",
      contentSources,
      review: reviewFromSources(contentSources),
    };
  }

  return out;
}

function buildPresets(draft) {
  const out = [];
  for (const ind of draft.taxonomy.industries) {
    for (const p of ind.presets ?? []) {
      const contentSources =
        ind.sources?.length > 0
          ? ind.sources.map((path) => ({ path, heading: `preset ${p.slug}` }))
          : [{ note: UNSOURCED_NOTE }];
      out.push({
        slug: p.slug,
        industrySlug: ind.slug,
        names: p.names ?? {},
        descriptions: p.descriptions ?? {},
        maturity: p.maturity ?? null,
        sortOrder: p.sortOrder ?? 0,
        isDefault: Boolean(p.isDefault),
        calcPrefill: {
          moduleKeys: p.calcModuleKeys ?? [],
        },
        contentStatus: "draft",
        contentSources,
        review: reviewFromSources(contentSources),
      });
    }
  }
  return out;
}

function main() {
  const draft = readJson(DRAFT_PATH);
  const payload = {
    _meta: {
      version: "4.1",
      contentStatus: "draft",
      generated: new Date().toISOString().slice(0, 10),
      sourceDraft: "data/_park_site_docs/era-site-v4-content-seed-draft.json",
    },
    taxonomy: {
      groups: buildGroups(draft),
    },
    products: buildProducts(draft),
    modules: buildModules(draft),
    industries: buildIndustries(draft),
    presets: buildPresets(draft),
    pageMeta: loadMessageSeo(),
    catalogOps: {
      hideIndustrySlugs: ["leasing-nbco"],
      ensureIndustries: [
        {
          slug: "leasing",
          slugAliases: [],
          visibility: "VISIBLE",
        },
        {
          slug: "nbco-mfi",
          slugAliases: ["leasing-nbco"],
          visibility: "VISIBLE",
        },
      ],
    },
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

  const stats = {
    products: Object.keys(payload.products).length,
    modules: Object.keys(payload.modules).length,
    industries: Object.keys(payload.industries).length,
    presets: payload.presets.length,
    groups: payload.taxonomy.groups.length,
    unsourced: 0,
  };

  const countUnsourced = (obj) => {
    let n = 0;
    const walk = (x) => {
      if (!x || typeof x !== "object") return;
      if (Array.isArray(x)) {
        for (const item of x) walk(item);
        return;
      }
      if (x.review === "unsourced") n += 1;
      if (
        Array.isArray(x.contentSources) &&
        x.contentSources.some((s) => s.note === UNSOURCED_NOTE)
      ) {
        n += 1;
      }
      for (const v of Object.values(x)) walk(v);
    };
    walk(obj);
    return n;
  };

  stats.unsourced = countUnsourced(payload);
  console.log(JSON.stringify({ out: OUT_PATH, ...stats }, null, 2));
}

main();