"use client";

import { useState } from "react";
import { LocaleToggle } from "@era/satellite-kit/ui";
import { uiLang, type Locale } from "@era/i18n-common";
import { useTranslation } from "react-i18next";
import { changeUiLanguage } from "../lib/i18n/client-i18n";

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const locale = uiLang(i18n.language);
  const [busy, setBusy] = useState(false);

  return (
    <LocaleToggle
      locale={locale}
      labels={{
        groupAria: t("language"),
        az: t("az"),
        ru: t("ru"),
        en: "EN",
      }}
      onChange={(next: Locale) => {
        if (busy || next === locale) return;
        setBusy(true);
        void changeUiLanguage(next).finally(() => setBusy(false));
      }}
    />
  );
}
