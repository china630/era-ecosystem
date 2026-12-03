export type UiLocale = "az" | "ru" | "en";

export type LocaleTranslationTree = Record<string, unknown>;

/**
 * Dynamic import so Next/webpack can code-split each locale into its own chunk.
 * Call before i18n.changeLanguage when the locale is not yet in the store.
 */
export async function loadLocaleTranslation(
  lng: UiLocale,
): Promise<LocaleTranslationTree> {
  switch (lng) {
    case "az": {
      const m = await import("./generated/az-translation");
      return m.azTranslation as unknown as LocaleTranslationTree;
    }
    case "ru": {
      const m = await import("./generated/ru-translation");
      return m.ruTranslation as unknown as LocaleTranslationTree;
    }
    case "en": {
      const m = await import("./generated/en-translation");
      return m.enTranslation as unknown as LocaleTranslationTree;
    }
    default: {
      const _exhaustive: never = lng;
      throw new Error(`Unsupported locale: ${String(_exhaustive)}`);
    }
  }
}
