import Link from "next/link";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { calcWizardHref } from "../lib/site/calc-wizard-href";

export const metadata = {
  title: "404 | ERA 365",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16 text-[#34495E]">
      <p className="m-0 text-sm font-semibold uppercase tracking-wide text-[#5A6A75]">ERA 365</p>
      <h1 className="mt-2 text-2xl font-bold">Страница не найдена</h1>
      <p className="mt-3 text-base leading-relaxed text-[#5A6A75]">
        Запрошенный адрес не существует или был перенесён. Вернитесь на главную или откройте
        калькулятор подписки.
      </p>
      <nav className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap" aria-label="Навигация">
        <Link href="/ru" className={`${PRIMARY_BUTTON_CLASS} text-center text-sm no-underline`}>
          На главную
        </Link>
        <Link
          href={calcWizardHref("ru", { mode: "pick" })}
          className={`${SECONDARY_BUTTON_CLASS} text-center text-sm text-[#2980B9] no-underline`}
        >
          Калькулятор
        </Link>
        <Link
          href="/ru/contact"
          className="text-center text-sm font-medium text-[#2980B9] no-underline hover:text-[#2471A3]"
        >
          Контакты
        </Link>
      </nav>
    </main>
  );
}