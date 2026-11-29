import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { getLandingHomeV3Copy } from "../../lib/i18n/landing-home-v3-copy";
import { siteLocalePath } from "../../lib/site/locale-path";
import type { PublicSiteIndustry } from "../../lib/site/site-catalog-types";

const MUTED = "text-[#5A6A75]";

function industryLine(ind: PublicSiteIndustry): string {
  const t = (ind.description ?? "").trim().replace(/\s+/g, " ");
  if (!t) return "";
  return t.length > 88 ? `${t.slice(0, 85)}…` : t;
}

export function LandingIndustryTiles({
  locale,
  industries,
}: {
  locale: Locale;
  industries: PublicSiteIndustry[];
}) {
  const copy = getLandingHomeV3Copy(locale);
  const sorted = [...industries].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <section id="industries" className="border-t border-[#D5DADF]/80 bg-white px-4 py-12 md:py-16">
      <div className="mx-auto max-w-6xl">
        <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
          {copy.industries.kicker}
        </p>
        <h2 className="mt-2 text-2xl font-bold text-[#34495E] md:text-3xl">{copy.industries.title}</h2>
        <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {sorted.map((ind) => {
            const line = industryLine(ind);
            const quietPilot =
              ind.maturity === "pilot" || ind.maturity === "in_development";
            return (
              <Link
                key={ind.slug}
                href={siteLocalePath(locale, `/industries/${ind.slug}`)}
                className="block rounded-2xl border border-[#D5DADF] bg-[#F7F9FA] p-4 no-underline transition-colors hover:border-[#2980B9]/45 hover:bg-white"
              >
                <p className="m-0 flex flex-wrap items-center gap-2 text-base font-semibold text-[#34495E]">
                  {ind.name}
                  {quietPilot ? (
                    <span className={`text-[11px] font-semibold tracking-wide ${MUTED}`}>
                      {copy.pilotQuiet}
                    </span>
                  ) : null}
                </p>
                {line ? (
                  <p className={`mt-1 m-0 text-sm leading-snug ${MUTED}`}>{line}</p>
                ) : (
                  <p className={`mt-1 m-0 text-sm leading-snug ${MUTED}`}>—</p>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}