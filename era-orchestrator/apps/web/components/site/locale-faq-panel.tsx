"use client";

import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { FaqSection } from "@era/satellite-kit/ui";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";

export function LocaleFaqPanel({
  locale,
  title,
  calcLinkLabel,
  items,
}: {
  locale: Locale;
  title: string;
  calcLinkLabel: string;
  items: Array<{ id: string; question: string; answer: string }>;
}) {
  return (
    <>
      <h1 className="m-0 text-2xl font-bold text-[#34495E]">{title}</h1>
      <p className="mb-4 mt-4">
        <Link
          href={calcWizardHref(locale, { mode: "pick" })}
          className="text-sm font-semibold text-[#2980B9] no-underline"
        >
          {calcLinkLabel}
        </Link>
      </p>
      <FaqSection title={locale === "ru" ? "Вопросы" : locale === "en" ? "Questions" : "Suallar"} items={items} />
    </>
  );
}
