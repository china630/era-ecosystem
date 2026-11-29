import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { getLandingHomeV3Copy } from "../../lib/i18n/landing-home-v3-copy";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";
import { siteLocalePath } from "../../lib/site/locale-path";

export function LandingPricingValue({
  locale,
  foundationAzn,
  industryGateAzn,
}: {
  locale: Locale;
  foundationAzn?: number;
  industryGateAzn?: number;
}) {
  const copy = getLandingHomeV3Copy(locale);
  const foundation = foundationAzn ?? 29;
  const industry = industryGateAzn ?? 29;

  return (
    <section className="border-t border-[#D5DADF]/80 bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-6xl">
        <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
          {copy.pricingValue.kicker}
        </p>
        <h2 className="mt-2 text-2xl font-bold text-[#34495E] md:text-3xl">{copy.pricingValue.title}</h2>
        <p className="mt-3 m-0 max-w-2xl text-base text-[#5A6A75]">{copy.pricingValue.body}</p>
        <ul className="mt-6 m-0 list-none space-y-2 p-0 text-base text-[#34495E]">
          <li>{copy.pricingValue.foundationFrom.replace("{n}", String(foundation))}</li>
          <li>{copy.pricingValue.industryFrom.replace("{n}", String(industry))}</li>
        </ul>
        <p className="mt-4 m-0 text-sm leading-relaxed text-[#5A6A75]">{copy.pricingValue.trialNote}</p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href={calcWizardHref(locale, { mode: "pick" })}
            className={`${PRIMARY_BUTTON_CLASS} w-full justify-center text-center text-sm no-underline sm:w-auto`}
          >
            {copy.pricingValue.calcCta}
          </Link>
          <Link
            href={siteLocalePath(locale, "/pricing")}
            className={`${SECONDARY_BUTTON_CLASS} w-full justify-center text-center text-sm no-underline sm:w-auto`}
          >
            {copy.pricingValue.pricingCta}
          </Link>
        </div>
      </div>
    </section>
  );
}