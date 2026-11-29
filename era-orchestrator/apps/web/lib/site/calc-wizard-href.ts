import type { Locale } from "@era/i18n-common";
import { siteLocalePath } from "./locale-path";

export type CalcWizardQuery = {
  mode?: "pick" | "build";
  industry?: string;
  preset?: string;
  product?: string;
  q?: string;
};

/** Locale-aware marketing wizard entry (`/[locale]/calculator`). */
export function calcWizardHref(locale: Locale, params: CalcWizardQuery = {}): string {
  const sp = new URLSearchParams();
  if (params.mode) sp.set("mode", params.mode);
  if (params.industry) sp.set("industry", params.industry);
  if (params.preset) sp.set("preset", params.preset);
  if (params.product) sp.set("product", params.product);
  if (params.q) sp.set("q", params.q);
  const qs = sp.toString();
  return `${siteLocalePath(locale, "/calculator")}${qs ? `?${qs}` : ""}`;
}