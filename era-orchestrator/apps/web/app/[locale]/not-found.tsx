import type { Metadata } from "next";
import Link from "next/link";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { isLocale, type Locale } from "@era/i18n-common";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";
import { siteLocalePath } from "../../lib/site/locale-path";

const COPY: Record<
  Locale,
  { h1: string; body: string; home: string; calc: string; contact: string; nav: string }
> = {
  az: {
    h1: "Səhifə tapılmadı",
    body: "Bu ünvan mövcud deyil və ya köçürülüb. Əsas səhifəyə qayıdın və ya abunə kalkulyatorunu açın.",
    home: "Əsas səhifə",
    calc: "Kalkulyator",
    contact: "Əlaqə",
    nav: "Naviqasiya",
  },
  ru: {
    h1: "Страница не найдена",
    body: "Запрошенный адрес не существует или был перенесён. Вернитесь на главную или откройте калькулятор подписки.",
    home: "На главную",
    calc: "Калькулятор",
    contact: "Контакты",
    nav: "Навигация",
  },
  en: {
    h1: "Page not found",
    body: "The URL does not exist or was moved. Return home or open the subscription calculator.",
    home: "Home",
    calc: "Calculator",
    contact: "Contact",
    nav: "Navigation",
  },
};

export const metadata: Metadata = {
  title: "404 | ERA 365",
  robots: { index: false, follow: true },
};

export default async function LocaleNotFound({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "az";
  const copy = COPY[locale];

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16 text-[#34495E]">
      <p className="m-0 text-sm font-semibold uppercase tracking-wide text-[#5A6A75]">ERA 365</p>
      <h1 className="mt-2 text-2xl font-bold">{copy.h1}</h1>
      <p className="mt-3 text-base leading-relaxed text-[#5A6A75]">{copy.body}</p>
      <nav className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap" aria-label={copy.nav}>
        <Link
          href={siteLocalePath(locale, "/")}
          className={`${PRIMARY_BUTTON_CLASS} text-center text-sm no-underline`}
        >
          {copy.home}
        </Link>
        <Link
          href={calcWizardHref(locale, { mode: "pick" })}
          className={`${SECONDARY_BUTTON_CLASS} text-center text-sm text-[#2980B9] no-underline`}
        >
          {copy.calc}
        </Link>
        <Link
          href={siteLocalePath(locale, "/contact")}
          className="text-center text-sm font-medium text-[#2980B9] no-underline hover:text-[#2471A3]"
        >
          {copy.contact}
        </Link>
      </nav>
    </main>
  );
}