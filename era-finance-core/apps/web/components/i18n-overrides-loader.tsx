"use client";

import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { applyTranslationOverrides } from "../lib/i18n/apply-db-overrides";

/**
 * Post-mount only — does not block first paint.
 * Skips network when UI language is `en` (bundle-only; see applyTranslationOverrides).
 */
export function I18nOverridesLoader() {
  const { i18n } = useTranslation();

  useEffect(() => {
    const ac = new AbortController();
    void applyTranslationOverrides(i18n, ac.signal);
    return () => ac.abort();
  }, [i18n, i18n.language]);

  return null;
}
