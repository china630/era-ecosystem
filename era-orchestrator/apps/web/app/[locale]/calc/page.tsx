import { notFound, redirect } from "next/navigation";
import { isLocale, type Locale } from "@era/i18n-common";

/** `/{locale}/calc` → `/{locale}/calculator?mode=build` (preserves `?q=`). */
export default async function LocaleCalcRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const paramsOut = new URLSearchParams();
  paramsOut.set("mode", "build");
  if (q) paramsOut.set("q", q);
  redirect(`/${locale}/calculator?${paramsOut.toString()}`);
}