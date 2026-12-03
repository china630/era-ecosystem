import type { Locale } from "@era/i18n-common";
import type { PublicPricingResponse } from "../public-pricing-types";
import type { SiteCatalogResponse } from "./site-catalog-types";
import { pickSiteLocale } from "./site-catalog-types";
import type { SiteSeoRuntimeConfig } from "./fetch-site-seo-config";
import { satelliteGateAccessLabel } from "./satellite-gate-price";
import { siteUrl } from "./site-origins";

function line(title: string, url: string, summary: string): string {
  const s = summary.trim().replace(/\s+/g, " ");
  return `- [${title}](${url}): ${s}`;
}

function pickSummary(
  summary: string | undefined,
  description: string | undefined,
  tagline: string | undefined,
  name: string,
): string {
  const t = (summary || description || tagline || name).trim();
  return t.replace(/\s+/g, " ");
}

export function buildLlmsTxt(
  locale: Locale,
  catalog: SiteCatalogResponse,
  pricing: PublicPricingResponse,
  seo: SiteSeoRuntimeConfig,
  variant: "compact" | "full",
): string {
  const intro = pickSiteLocale(seo.llmsIntro, locale) || pickSiteLocale(seo.llmsIntro, "en");
  const lines: string[] = ["# ERA 365", `> ${intro}`, ""];

  const liveProducts = catalog.satellites.filter((s) => s.maturity !== "in_development");
  const liveIndustries = catalog.industries.filter((i) => i.maturity !== "in_development");
  const soonIndustries = catalog.industries.filter((i) => i.maturity === "in_development");

  lines.push("## Products");
  for (const p of liveProducts) {
    const url = siteUrl(`/satellites/${p.publicSlug}`, locale);
    const summary = pickSummary(p.summary, p.description, p.tagline, p.name);
    const gate = satelliteGateAccessLabel(pricing, p.satelliteKey, locale);
    const priceBit = gate ? ` Access ${gate}.` : "";
    lines.push(line(p.name, url, `${summary}${priceBit}`));
    if (variant === "full") {
      if (p.features?.length) {
        for (const f of p.features.slice(0, 5)) {
          lines.push(`  - ${f}`);
        }
      }
      if (p.audience) lines.push(`  - Audience: ${p.audience}`);
      for (const mod of p.modules.slice(0, 12)) {
        const desc = mod.description?.trim();
        const price =
          mod.priceModel === "included"
            ? "included"
            : pricing.pricingModules.find((m) => m.key === mod.key)?.pricePerMonth;
        const priceLabel =
          typeof price === "number" ? `${price} AZN/mo` : undefined;
        lines.push(
          `  - ${mod.name}${desc ? ` — ${desc}` : ""}${priceLabel ? ` — ${priceLabel}` : ""}`,
        );
      }
      if (p.faq?.length) {
        for (const item of p.faq.slice(0, 6)) {
          const q = pickSiteLocale(item.q, locale);
          const a = pickSiteLocale(item.a, locale);
          if (q && a) lines.push(`  - Q: ${q} A: ${a}`);
        }
      }
    }
  }
  lines.push("");

  lines.push("## Industries");
  for (const ind of liveIndustries) {
    const url = siteUrl(`/industries/${ind.slug}`, locale);
    const summary = pickSummary(ind.summary, ind.description, undefined, ind.name);
    lines.push(line(ind.name, url, summary));
    if (variant === "full") {
      const pains = Array.isArray(ind.pains)
        ? ind.pains
            .map((p) => (typeof p === "object" && p ? pickSiteLocale(p as { az?: string; ru?: string; en?: string }, locale) : ""))
            .filter(Boolean)
        : [];
      for (const pain of pains.slice(0, 3)) lines.push(`  - Pain: ${pain}`);
      for (const item of ind.items.slice(0, 8)) {
        if (item.publicSlug) {
          lines.push(`  - Product: ${item.name}`);
        }
      }
      const presets = catalog.industryPresets.filter((p) => p.industrySlug === ind.slug);
      for (const preset of presets.slice(0, 6)) {
        const desc = preset.description?.trim() || pickSiteLocale(preset.descriptions, locale);
        lines.push(`  - Business type: ${preset.name}${desc ? ` — ${desc}` : ""}`);
      }
    }
  }
  lines.push("");

  if (soonIndustries.length) {
    lines.push("## In development");
    for (const ind of soonIndustries) {
      const url = siteUrl(`/industries/${ind.slug}`, locale);
      const summary = pickSummary(ind.summary, ind.description, undefined, ind.name);
      lines.push(line(ind.name, url, summary));
    }
    lines.push("");
  }

  lines.push("## Pricing");
  lines.push(
    line(
      locale === "ru" ? "Тарифы" : locale === "en" ? "Pricing" : "Tariflər",
      siteUrl("/pricing", locale),
      locale === "ru"
        ? `ERA Core ${pricing.foundationMonthlyAzn} AZN/мес; триал 3 месяца; годовая оплата −${pricing.yearlyDiscountPercent || 20}%.`
        : locale === "en"
          ? `ERA Core ${pricing.foundationMonthlyAzn} AZN/mo; 3-month trial; yearly −${pricing.yearlyDiscountPercent || 20}%.`
          : `ERA Core ${pricing.foundationMonthlyAzn} AZN/ay; 3 ay trial; illik −${pricing.yearlyDiscountPercent || 20}%.`,
    ),
  );
  lines.push("");

  lines.push("## Docs");
  lines.push(line("Help / FAQ", siteUrl("/help", locale), intro));
  lines.push(line("Contact", siteUrl("/contact", locale), pickSiteLocale(seo.llmsIntro, locale)));
  lines.push("");

  return `${lines.join("\n").trim()}\n`;
}