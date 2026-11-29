import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import type { LegalPageCopy } from "../../lib/i18n/site-legal-pages-copy";
import { siteLocalePath } from "../../lib/site/locale-path";

export function LocaleLegalArticle({
  locale,
  copy,
}: {
  locale: Locale;
  copy: LegalPageCopy;
}) {
  return (
    <article className="max-w-3xl">
      <h1 className="m-0 text-2xl font-bold text-[#34495E]">{copy.title}</h1>
      <p className="mt-4 text-base leading-relaxed text-[#5A6A75]">{copy.intro}</p>
      <div className="mt-8 space-y-6">
        {copy.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="m-0 text-lg font-semibold text-[#34495E]">{section.heading}</h2>
            <p className="mt-2 mb-0 text-base leading-relaxed text-[#5A6A75]">{section.body}</p>
          </section>
        ))}
      </div>
      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href={siteLocalePath(locale, "/demo")}
          className={`${PRIMARY_BUTTON_CLASS} text-sm no-underline`}
        >
          {copy.ctaDemo}
        </Link>
        <Link
          href={siteLocalePath(locale, "/contact")}
          className={`${SECONDARY_BUTTON_CLASS} text-sm text-[#2980B9] no-underline`}
        >
          {copy.ctaContact}
        </Link>
      </div>
    </article>
  );
}