"use client";

import dynamic from "next/dynamic";
import type { Locale } from "@era/i18n-common";
import type { SiteCatalogResponse } from "../../lib/site/site-catalog-types";

const ArchitectureMap = dynamic(
  () =>
    import("./architecture-map/ArchitectureMap").then((mod) => ({
      default: mod.ArchitectureMap,
    })),
  {
    ssr: false,
    loading: () => (
      <div
        className="mt-8 min-h-[280px] rounded-2xl border border-[#D5DADF]/80 bg-[#F7F9FA]/60"
        aria-hidden
      />
    ),
  },
);

export function IndustryArchitectureMapLazy({
  catalog,
  locale,
  highlightKeys,
}: {
  catalog: SiteCatalogResponse;
  locale: Locale;
  highlightKeys: string[];
}) {
  return (
    <ArchitectureMap
      catalog={catalog}
      locale={locale}
      variant="industry"
      highlightKeys={highlightKeys}
    />
  );
}