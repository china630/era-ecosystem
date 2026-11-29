import type { Locale } from "@era/i18n-common";
import { getLandingHomeV3Copy } from "../../lib/i18n/landing-home-v3-copy";

export function LandingProofPlaceholder({ locale }: { locale: Locale }) {
  const copy = getLandingHomeV3Copy(locale);

  return (
    <section className="px-4 py-12 md:py-16">
      <div className="mx-auto max-w-6xl">
        <h2 className="m-0 text-2xl font-bold text-[#34495E] md:text-3xl">{copy.proof.title}</h2>
        <div
          className="mt-8 rounded-2xl border border-dashed border-[#C5CDD3] bg-white px-6 py-12 text-center"
          role="note"
        >
          <p className="m-0 text-base text-[#5A6A75]">{copy.proof.placeholder}</p>
        </div>
      </div>
    </section>
  );
}