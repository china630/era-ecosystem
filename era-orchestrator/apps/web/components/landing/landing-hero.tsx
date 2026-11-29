import Link from "next/link";
import dynamic from "next/dynamic";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { getLandingHomeV3Copy } from "../../lib/i18n/landing-home-v3-copy";
import { siteLocalePath } from "../../lib/site/locale-path";
import { appUrl } from "../../lib/site/site-origins";
import type { SiteCatalogResponse } from "../../lib/site/site-catalog-types";

const ArchitectureMap = dynamic(
  () =>
    import("../site/architecture-map/ArchitectureMap").then((m) => ({
      default: m.ArchitectureMap,
    })),
  {
    ssr: false,
    loading: () => (
      <div
        className="aspect-[1200/640] w-full max-w-full rounded-2xl border border-[#D5DADF] bg-[#F7F9FA]"
        aria-hidden
      />
    ),
  },
);

export function LandingHero({
  locale,
  catalog,
}: {
  locale: Locale;
  catalog?: SiteCatalogResponse;
}) {
  const copy = getLandingHomeV3Copy(locale);

  return (
    <section className="bg-[#F7F9FA] px-4 pb-10 pt-8 md:pb-14 md:pt-12">
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,0.95fr)_1.25fr] lg:items-center">
        <div className="min-w-0 max-w-full">
          <h1 className="m-0 text-3xl font-bold leading-tight tracking-tight text-[#34495E] md:text-4xl lg:text-[2.65rem]">
            {copy.hero.title}
          </h1>
          <p className="mt-4 m-0 max-w-xl text-base leading-relaxed text-[#5A6A75] md:text-lg">
            {copy.hero.subtitle}
          </p>
          <div className="mt-7 flex w-full max-w-full flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href={appUrl("/register-org")}
              className={`${PRIMARY_BUTTON_CLASS} w-full justify-center text-center text-sm no-underline sm:w-auto`}
            >
              {copy.hero.ctaPrimary}
            </a>
            <Link
              href={siteLocalePath(locale, "/calculator")}
              className={`${SECONDARY_BUTTON_CLASS} w-full justify-center border-[#2980B9] text-center text-sm text-[#2980B9] no-underline sm:w-auto`}
            >
              {copy.hero.ctaSecondary}
            </Link>
          </div>
          <p className="mt-3 m-0 text-sm text-[#5A6A75]">{copy.hero.ctaMicrocopy}</p>
        </div>
        {catalog ? (
          <div className="w-full min-w-0 max-w-full overflow-x-auto lg:overflow-visible">
            <ArchitectureMap catalog={catalog} locale={locale} variant="home" hidePrices />
          </div>
        ) : null}
      </div>
    </section>
  );
}