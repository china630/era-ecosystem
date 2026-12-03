"use client";

import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { ERA_I18N_COOKIE, uiLang, type Locale } from "@era/i18n-common";
import { azTranslation } from "@erafinance/i18n/generated/az-translation";
import {
  loadLocaleTranslation,
  type UiLocale,
} from "@erafinance/i18n/load-locale";

const LANG_STORAGE_KEY = ERA_I18N_COOKIE;
const LEGACY_STORAGE_KEY = "erafinance_i18n_lang";

const loadedLocales = new Set<string>(["az"]);
const loadInflight = new Map<string, Promise<void>>();

function migrateLegacyStorage() {
  try {
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy && !localStorage.getItem(LANG_STORAGE_KEY)) {
      localStorage.setItem(LANG_STORAGE_KEY, legacy.trim().toLowerCase());
    }
    const v = localStorage.getItem(LANG_STORAGE_KEY);
    if (v) {
      const norm = v.trim().toLowerCase();
      if (norm && norm !== v) localStorage.setItem(LANG_STORAGE_KEY, norm);
    }
  } catch {
    /* ignore */
  }
}

function readInitialLocale(): Locale {
  try {
    const stored = localStorage.getItem(LANG_STORAGE_KEY);
    if (stored) return uiLang(stored);
  } catch {
    /* ignore */
  }
  return "az";
}

function persistLanguage(lng: Locale) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lng);
    localStorage.setItem(LEGACY_STORAGE_KEY, lng);
    document.cookie = `${ERA_I18N_COOKIE}=${lng};path=/;max-age=31536000;SameSite=Lax`;
  } catch {
    /* ignore */
  }
}

/** Ensure locale dictionary is in the i18n store (AZ is static; RU/EN are code-split). */
export async function ensureLocaleLoaded(lng: string): Promise<Locale> {
  const fixed = uiLang(lng) as UiLocale;
  if (loadedLocales.has(fixed) && i18n.hasResourceBundle(fixed, "translation")) {
    return fixed;
  }
  if (fixed === "az") {
    i18n.addResourceBundle(
      "az",
      "translation",
      azTranslation as unknown as Record<string, unknown>,
      true,
      true,
    );
    loadedLocales.add("az");
    return "az";
  }
  const existing = loadInflight.get(fixed);
  if (existing) {
    await existing;
    return fixed;
  }
  const p = (async () => {
    const tree = await loadLocaleTranslation(fixed);
    i18n.addResourceBundle(fixed, "translation", tree, true, true);
    loadedLocales.add(fixed);
  })();
  loadInflight.set(fixed, p);
  try {
    await p;
  } finally {
    loadInflight.delete(fixed);
  }
  return fixed;
}

/** changeLanguage after ensuring the locale chunk is loaded. */
export async function changeUiLanguage(lng: string): Promise<Locale> {
  const fixed = await ensureLocaleLoaded(lng);
  persistLanguage(fixed);
  await i18n.changeLanguage(fixed);
  return fixed;
}

migrateLegacyStorage();

const initialLng = typeof window !== "undefined" ? readInitialLocale() : "az";

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // AZ always in the entry chunk (default + fallback). RU/EN load on demand.
    resources: {
      az: {
        translation: azTranslation as unknown as Record<string, unknown>,
      },
    },
    lng: initialLng === "az" ? "az" : "az",
    partialBundledLanguages: true,
    react: {
      bindI18nStore: "added updated",
    },
    fallbackLng: { en: ["az"], ru: ["az"], default: ["az"] },
    supportedLngs: ["az", "ru", "en"],
    cleanCode: true,
    load: "languageOnly",
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: LANG_STORAGE_KEY,
    },
  })
  .then(() => {
    if (initialLng !== "az") {
      void changeUiLanguage(initialLng);
    } else {
      persistLanguage("az");
    }
  });

function ensureSupportedLanguage() {
  const fixed = uiLang(i18n.language);
  persistLanguage(fixed);
  if (i18n.language !== fixed) {
    void changeUiLanguage(fixed);
    return;
  }
  if (!i18n.hasResourceBundle(fixed, "translation")) {
    void ensureLocaleLoaded(fixed).then(() => {
      if (i18n.language !== fixed) void i18n.changeLanguage(fixed);
    });
  }
}

i18n.on("initialized", ensureSupportedLanguage);
i18n.on("languageChanged", ensureSupportedLanguage);

export default i18n;
