"use client";

import { useState } from "react";
import type { Locale } from "@era/i18n-common";
import type { SiteCatalogResponse } from "../../lib/site/site-catalog-types";
import { ArchitectureMap } from "../site/architecture-map/ArchitectureMap";
import { industryBundleKeys } from "../site/architecture-map/architecture-map-layout";
import { getIndustryPageCopy } from "../../lib/i18n/industry-page-copy";
import type { PublicSiteIndustry } from "../../lib/site/site-catalog-types";

export function IndustryArchitectureSection({
  locale,
  catalog,
  industry,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
  industry: PublicSiteIndustry;
}) {
  const copy = getIndustryPageCopy(locale);
  const [open, setOpen] = useState(false);

  return (
    <section className="mt-12">
      <button
        type="button"
        className="inline-flex min-h-[44px] items-center rounded-xl border border-[#D5DADF] bg-white px-4 py-2 text-sm font-semibold text-[#2980B9] hover:border-[#2980B9]/45"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? copy.hideMap : copy.showOnMap}
      </button>
      {open ? (
        <div className="mt-4">
          <ArchitectureMap
            catalog={catalog}
            locale={locale}
            variant="industry"
            highlightKeys={industryBundleKeys(industry.slug, industry.items)}
          />
        </div>
      ) : null}
    </section>
  );
}