"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { getCalcCopy } from "../../lib/i18n/calc-copy";
import { getCalcWizardCopy, type CalcWizardCopy } from "../../lib/i18n/calc-wizard-copy";
import { getPricingStorefrontUiCopy } from "../../lib/i18n/pricing-storefront-copy";
import { appUrl } from "../../lib/site/site-origins";
import { siteLocalePath } from "../../lib/site/locale-path";
import { serializeCalcState } from "../../lib/pricing/quote-selection";
import type { CalcState, QuoteCapacityDriver, QuoteLine, QuoteResult } from "../../lib/pricing/quote-calculator";
import { displayedLineAmount } from "../../lib/pricing/quote-display";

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
  catalogYearlyPercent,
  capacityDrivers = [],
  copied,
  onShare,
  onYearly,
  wizard = true,
  compact = false,
  className = "",
}: {
  locale: Locale;
  state: CalcState;
  quote: QuoteResult | null;
  catalogYearlyPercent: number;
  capacityDrivers?: QuoteCapacityDriver[];
  copied: boolean;
  onShare: () => void;
  onYearly?: (yearly: boolean) => void;
  wizard?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const wiz = useMemo(() => getCalcWizardCopy(locale), [locale]);
  const calc = useMemo(() => getCalcCopy(locale), [locale]);
  const ui = useMemo(() => getPricingStorefrontUiCopy(locale), [locale]);

  const summaryRows = useMemo(() => {
    if (!quote) return [];
    return summarizeQuoteLines(
      quote,
      state.yearly,
      catalogYearlyPercent,
      state.moduleKeys,
      capacityDrivers,
      wiz,
      calc,
      ui,
    );
  }, [quote, state.yearly, catalogYearlyPercent, state.moduleKeys, capacityDrivers, wiz, calc, ui]);

  const buildHref = useMemo(() => {
    const sp = new URLSearchParams();
    sp.set("mode", "build");
    sp.set("q", serializeCalcState(state));
    return siteLocalePath(locale, `/calculator?${sp.toString()}`);
  }, [locale, state]);

  const demoHref = useMemo(() => {
    const sp = new URLSearchParams();
    sp.set("q", serializeCalcState(state));
    return siteLocalePath(locale, `/demo?${sp.toString()}`);
  }, [locale, state]);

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
      {onYearly && catalogYearlyPercent > 0 ? (
        <label className="mt-2 flex items-center gap-2 text-[13px] text-[#34495E]">
          <input
            type="checkbox"
            checked={state.yearly}
            onChange={(e) => onYearly(e.target.checked)}
          />
          {wiz.yearlyToggle}
        </label>
      ) : null}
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
            buildHref,
            demoHref,
            copied,
            onShare,
            onTrial: () => emitCalcEvent("calc_cta_trial", { place: "calc" }),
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
  buildHref,
  demoHref,
  copied,
  onShare,
  onTrial,
}: {
  wiz: CalcWizardCopy;
  registerHref: string;
  buildHref: string;
  demoHref: string;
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
      <Link href={demoHref} className={`${SECONDARY_BUTTON_CLASS} w-full text-center text-sm no-underline`}>
        {wiz.quoteCta}
      </Link>
      <Link href={buildHref} className={`${SECONDARY_BUTTON_CLASS} w-full text-center text-sm no-underline`}>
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

type SummaryRow = { id: string; label: string; amount: number };

function summarizeQuoteLines(
  quote: QuoteResult,
  yearly: boolean,
  yearlyDiscountPercent: number,
  moduleKeys: string[],
  capacityDrivers: QuoteCapacityDriver[],
  wiz: CalcWizardCopy,
  calc: ReturnType<typeof getCalcCopy>,
  ui: ReturnType<typeof getPricingStorefrontUiCopy>,
): SummaryRow[] {
  const rows: SummaryRow[] = [];
  for (const line of quote.lines) {
    if (line.group === "once") continue;
    const label = humanLineLabel(line, moduleKeys, capacityDrivers, wiz, calc, ui);
    if (!label) continue;
    const amount = displayedLineAmount(line, yearly, yearlyDiscountPercent);
    rows.push({ id: line.id, label, amount });
  }
  const usageTotal = quote.usageMonthlyAzn;
  if (usageTotal > 0) {
    rows.push({
      id: "usage-estimate",
      label: wiz.usageEstimateTitle,
      amount: usageTotal,
    });
  }
  return rows;
}

function workforceTierLabel(keys: readonly string[], calc: ReturnType<typeof getCalcCopy>): string {
  if (keys.includes("platform_workforce_premium")) return calc.workforcePremium;
  if (keys.includes("platform_workforce_pro")) return calc.workforcePro;
  if (keys.includes("platform_workforce_base") || keys.includes("platform_workforce")) {
    return calc.workforceEssential;
  }
  return "Workforce";
}

function humanLineLabel(
  line: QuoteLine,
  moduleKeys: string[],
  capacityDrivers: QuoteCapacityDriver[],
  wiz: CalcWizardCopy,
  calc: ReturnType<typeof getCalcCopy>,
  ui: ReturnType<typeof getPricingStorefrontUiCopy>,
): string {
  if (line.kind === "foundation") return wiz.lineCore;
  if (line.kind === "bundle") return line.name ?? wiz.lineBundle;
  if (line.kind === "module" && line.key?.startsWith("industry_")) {
    const title = line.key ? ui.industryCopy[line.key]?.title ?? line.name : line.name;
    const meta = line.key ? ui.industryCopy[line.key] : undefined;
    const driver = line.key ? capacityDrivers.find((d) => d.satelliteKey === line.key) : undefined;
    const gatePrice = line.amountAzn;
    if (title && driver) {
      const unitOne = meta?.capacityUnit ?? driver.unit;
      return wiz.gateLine(
        title,
        fmtAzn(gatePrice),
        driver.includedInGate,
        fmtAzn(driver.unitAzn),
        unitOne,
      );
    }
    return title ? `${wiz.lineAccess} ${title} — ${fmtAzn(gatePrice)}` : wiz.lineAccess;
  }
  if (line.kind === "workforce" && line.headcount && line.rate != null) {
    return wiz.workforceLine(
      workforceTierLabel(moduleKeys, calc),
      line.headcount,
      fmtAzn(line.rate),
      fmtAzn(line.amountAzn),
    );
  }
  if (line.kind === "module" || line.kind === "oneShot") {
    return line.key
      ? ui.hospitalityModuleNames[line.key] ??
          ui.industryModuleNames[line.key] ??
          ui.platformAddonNames[line.key] ??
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