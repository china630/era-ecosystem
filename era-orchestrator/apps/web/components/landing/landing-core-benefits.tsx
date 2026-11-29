import type { Locale } from "@era/i18n-common";
import { getLandingHomeV3Copy } from "../../lib/i18n/landing-home-v3-copy";

export function LandingCoreBenefits({ locale }: { locale: Locale }) {
  const copy = getLandingHomeV3Copy(locale);

  return (
    <section className="border-t border-[#D5DADF]/80 bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-6xl">
        <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
          {copy.coreBenefits.kicker}
        </p>
        <h2 className="mt-2 text-2xl font-bold text-[#34495E] md:text-3xl">{copy.coreBenefits.title}</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {copy.coreBenefits.cards.map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-[#D5DADF] bg-[#F7F9FA] p-5"
            >
              <h3 className="m-0 text-base font-semibold text-[#34495E]">{card.title}</h3>
              <p className="mt-2 m-0 text-sm leading-relaxed text-[#5A6A75]">{card.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}