import { azTranslation } from "./generated/az-translation";
import { enTranslation } from "./generated/en-translation";
import { ruTranslation } from "./generated/ru-translation";

/**
 * Full locale bundle for Node / i18n:audit / db sync.
 * Web client lazy-loads via `loadLocaleTranslation` — avoid importing this
 * whole object into the browser entry.
 */
export const resources = {
  az: {
    translation: azTranslation as unknown as Record<string, unknown>,
  },
  ru: {
    translation: ruTranslation as unknown as Record<string, unknown>,
  },
  en: {
    translation: enTranslation as unknown as Record<string, unknown>,
  },
} as const;
