"use client";

import { useEffect, useMemo } from "react";

/**
 * App Router `global-error` must not use `next/error` (`NextError`) — that is for the Pages Router
 * and can throw "Objects are not valid as a React child" (#31) during static prerender of /500.
 *
 * Без `@sentry/nextjs` здесь: иначе в клиентский чанк попадает `@sentry/node` → prisma-instrumentation.
 * Outside i18next provider — tiny cookie-based copy (same keys as resources.globalError).
 */
const COPY = {
  az: {
    title: "Xəta baş verdi",
    tryAgain: "Təkrar cəhd",
  },
  ru: {
    title: "Что-то пошло не так",
    tryAgain: "Повторить",
  },
  en: {
    title: "Something went wrong",
    tryAgain: "Try again",
  },
} as const;

function readUiLang(): keyof typeof COPY {
  try {
    const m = document.cookie.match(/(?:^|;\s*)era_i18n_lang=([^;]+)/);
    const raw = (m?.[1] ?? localStorage.getItem("era_i18n_lang") ?? "az")
      .trim()
      .toLowerCase();
    if (raw.startsWith("ru")) return "ru";
    if (raw.startsWith("en")) return "en";
    return "az";
  } catch {
    return "az";
  }
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const lang = useMemo(() => readUiLang(), []);
  const copy = COPY[lang];
  const message = typeof error?.message === "string" ? error.message : "";
  const digest = error?.digest != null ? String(error.digest) : "";

  return (
    <html lang={lang}>
      <body className="m-0 min-h-screen bg-white p-8 font-sans text-slate-900">
        <h1 className="text-xl font-semibold">{copy.title}</h1>
        {message ? <p className="mt-2 text-sm text-slate-600">{message}</p> : null}
        {digest ? (
          <p className="mt-1 text-xs text-slate-500">{`Digest: ${digest}`}</p>
        ) : null}
        <button
          type="button"
          className="mt-4 rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          onClick={() => reset?.()}
        >
          {copy.tryAgain}
        </button>
      </body>
    </html>
  );
}
