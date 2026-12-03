import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ERA_I18N_COOKIE, isLocale, type Locale } from "@era/i18n-common";

export const dynamic = "force-dynamic";

/** Legacy `/calc` → locale calculator build mode (preserves `?q=`). */
export default async function PublicCalcRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(ERA_I18N_COOKIE)?.value;
  const locale: Locale = fromCookie && isLocale(fromCookie) ? fromCookie : "az";
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const params = new URLSearchParams();
  params.set("mode", "build");
  if (q) params.set("q", q);
  const qs = params.toString();
  redirect(`/${locale}/calculator${qs ? `?${qs}` : ""}`);
}