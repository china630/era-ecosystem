import { redirect } from "next/navigation";
import { isLocale, type Locale } from "@era/i18n-common";
import { appUrl } from "../../../lib/site/site-origins";

/** Marketing `/{locale}/register-org` → cabinet app host with locale query. */
export default async function LocaleRegisterOrgRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale: raw } = await params;
  const sp = await searchParams;
  const locale: Locale = isLocale(raw) ? raw : "az";
  const qs = new URLSearchParams();
  qs.set("locale", locale);
  for (const [key, value] of Object.entries(sp)) {
    if (key === "locale") continue;
    if (typeof value === "string") qs.set(key, value);
    else if (Array.isArray(value)) {
      for (const v of value) qs.append(key, v);
    }
  }
  const suffix = qs.toString();
  redirect(`${appUrl("/register-org")}${suffix ? `?${suffix}` : ""}`);
}