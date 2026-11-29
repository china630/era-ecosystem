"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { getCalcCopy } from "../../lib/i18n/calc-copy";
import { getCalcWizardCopy, type CalcWizardCopy } from "../../lib/i18n/calc-wizard-copy";
import { getPricingStorefrontUiCopy } from "../../lib/i18n/pricing-storefront-copy";
import { appUrl } from "../../lib/site/site-origins";
import type { CalcState, QuoteLine, QuoteResult } from "../../lib/pricing/quote-calculator";
import { serializeCalcState } from "../../lib/pricing/quote-selection";

export function fmtAzn(n: number): string {
  const digits = Math.abs(n - Math.round(n)) < 0.001 ? 0 : 2;
  return `${n.toFixed(digits)} AZN`;
}

function emitCalcEvent(name: string, detail?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function CalcStickyQuote({
  locale,
  state,
  quote,
  copied,
  onShare,
  wizard = true,
  compact = false,
  className = "",
}: {
  locale: Locale;
  state: CalcState;
  quote: QuoteResult | null;
  copied: boolean;
  onShare: () => void;
  wizard?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const wiz = useMemo(() => getCalcWizardCopy(locale), [locale]);
  const calc = useMemo(() => getCalcCopy(locale), [locale]);
  const ui = useMemo(() => getPricingStorefrontUiCopy(locale), [locale]);

  const summaryRows = useMemo(() => {
    if (!quote) return [];
    return summarizeQuoteLines(quote, wiz, ui);
  }, [quote, wiz, ui]);

  const expertHref = `/calc?q=${encodeURIComponent(serializeCalcState(state))}`;
  const registerHref = `${appUrl(`/register-org?locale=${locale}&q=${encodeURIComponent(serializeCalcState(state))}`)}`;

  const inner = (
    <>
      <p className="m-0 text-[13px] text-[#5A6A75]">{wiz.todayLabel}</p>
      <p className="quote-zero m-0 text-[15px] font-semibold text-[#1E7A45]">{wiz.todayZero}</p>
      <p className="m-0 mt-3 text-[13px] text-[#5A6A75]">{wiz.afterTrialLabel}</p>
      <p className="quote-x m-0 text-[28px] font-bold tracking-tight text-[#34495E]">
        {quote ? (
          <>
            {fmtAzn(quote.monthlyTotalAzn)}
            <span className="text-[15px] font-semibold text-[#5A6A75]">/{wiz.perMonth.split("/").pop() ?? "mo"}</span>
          </>
        ) : (
          "—"
        )}
      </p>
      {!compact && summaryRows.length > 0 ? (
        <div className="mt-3 space-y-0 border-t border-[#D5DADF] pt-2">
          {summaryRows.map((row) => (
            <div
              key={row.id}
              className="grid grid-cols-[1fr_auto] gap-3 border-b border-[#D5DADF] py-1.5 text-[14px] last:border-b-0"
            >
              <span className="text-[#34495E]">{row.label}</span>
              <span className="tabular-nums font-medium text-[#34495E]">{fmtAzn(row.amount)}</span>
            </div>
          ))}
        </div>
      ) : null}
      {!compact ? (
        <>
          {quoteActionsBlock({
            wiz,
            registerHref,
            expertHref,
            copied,
            onShare,
            onTrial: () => emitCalcEvent("cta_trial_click", { place: "calc" }),
          })}
          <p className="m-0 mt-2 text-[12px] leading-snug text-[#5A6A75]">{wiz.quoteFootnote}</p>
        </>
      ) : null}
    </>
  );

  if (compact) {
    return (
      <p className={`m-0 flex items-center justify-between gap-3 text-[13px] ${className}`}>
        <span className="font-semibold text-[#1E7A45]">{wiz.todayZero}</span>
        <span className="text-[#5A6A75]">·</span>
        <span className="text-[#34495E]">
          {wiz.afterTrialLabel}{" "}
          <strong className="tabular-nums text-[#2980B9]">
            {quote ? fmtAzn(quote.monthlyTotalAzn) : "—"}
          </strong>
        </span>
      </p>
    );
  }

  return (
    <aside
      id="calc-quote"
      className={`rounded-2xl border border-[#D5DADF] bg-white p-[18px] shadow-[0_10px_32px_rgba(52,73,94,0.08)] lg:sticky lg:top-[88px] ${className}`}
      aria-label={wizard ? wiz.recommendedTitle : calc.quoteTitle}
    >
      {inner}
    </aside>
  );
}

function quoteActionsBlock({
  wiz,
  registerHref,
  expertHref,
  copied,
  onShare,
  onTrial,
}: {
  wiz: CalcWizardCopy;
  registerHref: string;
  expertHref: string;
  copied: boolean;
  onShare: () => void;
  onTrial: () => void;
}) {
  return (
    <div className="quote-actions mt-3 flex flex-col gap-2">
      <a
        href={registerHref}
        className={`${PRIMARY_BUTTON_CLASS} w-full text-center text-sm no-underline`}
        onClick={onTrial}
      >
        {wiz.trialCta}
      </a>
      <RequestQuoteStub wiz={wiz} />
      <Link href={expertHref} className={`${SECONDARY_BUTTON_CLASS} w-full text-center text-sm no-underline`}>
        {wiz.expertCta}
      </Link>
      <button
        type="button"
        className="w-full rounded-[10px] border border-[#D5DADF] bg-transparent px-4 py-2.5 text-sm font-semibold text-[#34495E]"
        onClick={() => {
          emitCalcEvent("calc_copy_link");
          onShare();
        }}
      >
        {copied ? wiz.copied : wiz.copyLink}
      </button>
    </div>
  );
}

function RequestQuoteStub({ wiz }: { wiz: CalcWizardCopy }) {
  return (
    <details className="rounded-[10px] border border-[#2980B9]/35 bg-[#EBF5FB]/40 px-3 py-2">
      <summary className="cursor-pointer text-sm font-semibold text-[#2471A3]">{wiz.quoteCta}</summary>
      <form
        className="mt-2 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          alert(wiz.requestQuoteThanks);
        }}
      >
        <label className="block text-[13px] text-[#34495E]">
          {wiz.requestQuoteName}
          <input
            type="text"
            name="name"
            className="mt-1 w-full rounded-lg border border-[#D5DADF] bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-[13px] text-[#34495E]">
          {wiz.requestQuoteEmail}
          <input
            type="email"
            name="email"
            className="mt-1 w-full rounded-lg border border-[#D5DADF] bg-white px-3 py-2 text-sm"
          />
        </label>
        <button type="submit" className={`${SECONDARY_BUTTON_CLASS} w-full text-sm`}>
          {wiz.requestQuoteSend}
        </button>
      </form>
    </details>
  );
}

type SummaryRow = { id: string; label: string; amount: number };

function summarizeQuoteLines(
  quote: QuoteResult,
  wiz: CalcWizardCopy,
  ui: ReturnType<typeof getPricingStorefrontUiCopy>,
): SummaryRow[] {
  const rows: SummaryRow[] = [];
  for (const line of quote.lines) {
    if (line.group === "usage" || line.group === "once" || line.group === "people") continue;
    const label = humanLineLabel(line, wiz, ui);
    if (!label) continue;
    rows.push({ id: line.id, label, amount: line.amountAzn });
  }
  return rows;
}

function humanLineLabel(
  line: QuoteLine,
  wiz: CalcWizardCopy,
  ui: ReturnType<typeof getPricingStorefrontUiCopy>,
): string {
  if (line.kind === "foundation") return wiz.lineCore;
  if (line.kind === "bundle") return line.name ?? wiz.lineBundle;
  if (line.kind === "module" && line.key?.startsWith("industry_")) {
    const title = line.key ? ui.industryCopy[line.key]?.title ?? line.name : line.name;
    return title ? `${wiz.lineAccess} ${title}` : wiz.lineAccess;
  }
  if (line.kind === "module" || line.kind === "oneShot") {
    return line.key
      ? ui.hospitalityModuleNames[line.key] ??
          ui.industryModuleNames[line.key] ??
          line.name ??
          line.key
      : (line.name ?? "");
  }
  if (line.kind === "capacity" && line.extra != null) {
    return wiz.lineCapacity(line.extra);
  }
  if (line.name) return line.name;
  return "";
}