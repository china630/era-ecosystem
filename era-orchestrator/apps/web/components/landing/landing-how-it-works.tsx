import dynamic from "next/dynamic";
import type { Locale } from "@era/i18n-common";
import { getLandingHomeV3Copy } from "../../lib/i18n/landing-home-v3-copy";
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
        className="flex min-h-[200px] items-center justify-center rounded-2xl border border-[#D5DADF] bg-[#F7F9FA] text-sm text-[#5A6A75]"
        aria-hidden
      >
        …
      </div>
    ),
  },
);

export function LandingHowItWorks({
  locale,
  catalog,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
}) {
  const copy = getLandingHomeV3Copy(locale);

  return (
    <section className="px-4 py-12 md:py-16">
      <div className="mx-auto max-w-6xl">
        <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
          {copy.howItWorks.kicker}
        </p>
        <h2 className="mt-2 text-2xl font-bold text-[#34495E] md:text-3xl">{copy.howItWorks.title}</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {copy.howItWorks.steps.map((step, i) => (
            <HowItWorksStep index={i} key={step.title} title={step.title} body={step.body} />
          ))}
        </div>
        <div className="mt-10 w-full max-w-full overflow-x-auto">
          <ArchitectureMap catalog={catalog} locale={locale} variant="home" hidePrices />
        </div>
      </div>
    </section>
  );
}

function HowItWorksStep({
  index,
  title,
  body,
}: {
  index: number;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-2xl border border-[#D5DADF] bg-white p-5">
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#2980B9] text-sm font-bold text-white"
        aria-hidden
      >
        {index + 1}
      </span>
      <h3 className="mt-3 m-0 text-base font-semibold text-[#34495E]">{title}</h3>
      <p className="mt-2 m-0 text-sm leading-relaxed text-[#5A6A75]">{body}</p>
    </div>
  );
}