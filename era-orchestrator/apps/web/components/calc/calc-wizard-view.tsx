"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Locale } from "@era/i18n-common";
import { getCalcWizardCopy } from "../../lib/i18n/calc-wizard-copy";
import { getPricingStorefrontUiCopy } from "../../lib/i18n/pricing-storefront-copy";
import type { PublicPricingResponse } from "../../lib/public-pricing-types";
import {
  emptyCalcState,
  quoteMonthly,
  type CalcState,
} from "../../lib/pricing/quote-calculator";
import {
  applyCatalogPreset,
  catalogFromSnapshot,
  parseCalcState,
  serializeCalcState,
  toggleModule,
} from "../../lib/pricing/quote-selection";
import { presetsForIndustry } from "../../lib/site/calc-wizard-fallback-presets";
import type {
  PublicSiteIndustryPreset,
  PublicSiteSatellite,
  SiteCatalogResponse,
} from "../../lib/site/site-catalog-types";
import { siteLocalePath } from "../../lib/site/locale-path";
import { CalcStickyQuote, fmtAzn } from "./calc-sticky-quote";

type WizardMode = "pick" | "build";

function emitCalcEvent(name: string, detail?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

function presetLabel(p: PublicSiteIndustryPreset, locale: Locale): string {
  return p.names[locale] ?? p.names.ru ?? p.names.en ?? p.name;
}

function scaleLabel(
  preset: PublicSiteIndustryPreset,
  key: string,
  locale: Locale,
): string {
  const row = preset.scalePresets.find((s) => s.key === key);
  return row?.names[locale] ?? row?.names.ru ?? row?.name ?? key;
}

export function CalcWizardView({
  locale,
  catalog,
  snapshot,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
  snapshot: PublicPricingResponse;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? siteLocalePath(locale, "/calculator");
  const searchParams = useSearchParams();
  const copy = useMemo(() => getCalcWizardCopy(locale), [locale]);
  const ui = useMemo(() => getPricingStorefrontUiCopy(locale), [locale]);
  const quoteCatalog = useMemo(() => catalogFromSnapshot(snapshot), [snapshot]);
  const blocked = snapshot.unavailable === true || (snapshot.pricingModules ?? []).length === 0;

  const initialMode = (searchParams.get("mode") === "build" ? "build" : "pick") as WizardMode;
  const [mode, setMode] = useState<WizardMode>(initialMode);
  const [state, setState] = useState<CalcState>(emptyCalcState);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);

  const [industrySlug, setIndustrySlug] = useState(
    () => searchParams.get("industry") ?? catalog.industries[0]?.slug ?? "hotels",
  );
  const [presetSlug, setPresetSlug] = useState(() => searchParams.get("preset") ?? "");
  const [scaleKey, setScaleKey] = useState("");
  const [productSlug, setProductSlug] = useState(() => searchParams.get("product") ?? "");

  const industryPresets = useMemo(
    () => presetsForIndustry(industrySlug, catalog.industryPresets ?? []),
    [catalog.industryPresets, industrySlug],
  );

  const activePreset = useMemo(() => {
    if (!presetSlug) return industryPresets.find((p) => p.isDefault) ?? industryPresets[0] ?? null;
    return industryPresets.find((p) => p.slug === presetSlug) ?? industryPresets[0] ?? null;
  }, [industryPresets, presetSlug]);

  const selectedProduct = useMemo(() => {
    if (!productSlug) return null;
    return catalog.satellites.find((s) => s.publicSlug === productSlug) ?? null;
  }, [catalog.satellites, productSlug]);

  const quote = useMemo(
    () => (blocked ? null : quoteMonthly(quoteCatalog, state)),
    [blocked, quoteCatalog, state],
  );

  const syncUrl = useCallback(
    (nextMode: WizardMode, nextState: CalcState) => {
      const sp = new URLSearchParams();
      sp.set("mode", nextMode);
      if (industrySlug) sp.set("industry", industrySlug);
      if (presetSlug) sp.set("preset", presetSlug);
      if (productSlug) sp.set("product", productSlug);
      const q = serializeCalcState(nextState);
      if (q !== JSON.stringify(emptyCalcState())) sp.set("q", q);
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
    },
    [industrySlug, pathname, presetSlug, productSlug, router],
  );

  useEffect(() => {
    const q = searchParams.get("q");
    const urlMode = searchParams.get("mode") === "build" ? "build" : "pick";
    setMode(urlMode);
    if (q) {
      const parsed = parseCalcState(q);
      if (parsed) setState(parsed);
    } else if (urlMode === "build" && selectedProduct) {
      let next = emptyCalcState();
      next = toggleModule({ ...next, foundation: true }, selectedProduct.satelliteKey, quoteCatalog);
      setState(next);
    } else if (activePreset) {
      const next = applyCatalogPreset(activePreset.calcPrefill, quoteCatalog);
      const presetScale =
        activePreset.scalePresets.find((s) => s.key === searchParams.get("scale")) ??
        activePreset.scalePresets.find((s) => s.key === "rooms_20") ??
        activePreset.scalePresets[0];
      if (presetScale) {
        setScaleKey(presetScale.key);
        setState({ ...next, capacity: { ...next.capacity, ...presetScale.capacity } });
      } else {
        setState(next);
      }
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bootstrap once from URL
  }, []);

  useEffect(() => {
    if (!ready) return;
    syncUrl(mode, state);
  }, [ready, mode, state, syncUrl]);

  const patch = (next: CalcState) => setState(next);

  const applyPresetFlow = useCallback(
    (preset: PublicSiteIndustryPreset, scale?: string) => {
      let next = applyCatalogPreset(preset.calcPrefill, quoteCatalog);
      const scaleRow = scale
        ? preset.scalePresets.find((s) => s.key === scale)
        : preset.scalePresets.find((s) => s.key === scaleKey) ??
          preset.scalePresets.find((s) => s.key === "rooms_20") ??
          preset.scalePresets[0];
      if (scaleRow) {
        next = { ...next, capacity: { ...next.capacity, ...scaleRow.capacity } };
        setScaleKey(scaleRow.key);
      } else if (scale) {
        setScaleKey(scale);
      }
      setPresetSlug(preset.slug);
      patch(next);
      emitCalcEvent("calc_step", { step: "preset", preset: preset.slug });
    },
    [quoteCatalog, scaleKey],
  );

  const optionalModules = useMemo(() => {
    const presetKeys = new Set(activePreset?.calcPrefill.moduleKeys ?? []);
    const group = snapshot.industryGroups?.find((g) => g.satelliteKey === "industry_hotel_pms");
    if (!group || industrySlug !== "hotels") return [];
    return (group.modules ?? []).filter((m) => !presetKeys.has(m.key));
  }, [activePreset, industrySlug, snapshot.industryGroups]);

  async function share() {
    const url = `${window.location.origin}${pathname}?${new URLSearchParams({
      mode,
      ...(industrySlug ? { industry: industrySlug } : {}),
      q: serializeCalcState(state),
    }).toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      emitCalcEvent("calc_copy_link");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function switchMode(next: WizardMode) {
    setMode(next);
    emitCalcEvent("calc_mode_change", { mode: next });
    if (next === "build" && selectedProduct) {
      patch(toggleModule({ ...state, foundation: true }, selectedProduct.satelliteKey, quoteCatalog));
    }
  }

  const industryGroup = useMemo(() => {
    const sat = selectedProduct?.satelliteKey;
    if (!sat) return null;
    return snapshot.industryGroups?.find((g) => g.satelliteKey === sat) ?? null;
  }, [selectedProduct, snapshot.industryGroups]);

  const modulesOn = new Set(quote?.activeKeys ?? state.moduleKeys);

  return (
    <section className="pb-16 pt-10 md:pt-12">
      <div className="mx-auto max-w-[1120px] px-4 md:px-6">
        <p className="m-0 text-[12px] font-semibold uppercase tracking-wider text-[#2980B9]">{copy.kicker}</p>
        <h1 className="m-0 mt-2 text-[30px] font-bold tracking-tight text-[#34495E] md:text-[36px]">{copy.title}</h1>
        <p className="m-0 mt-3 max-w-[38rem] text-[16px] leading-relaxed text-[#5A6A75]">{copy.lead}</p>

        {blocked ? (
          <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {copy.unavailable}
          </p>
        ) : (
          <>
            <ModeSwitch mode={mode} copy={copy} onPick={() => switchMode("pick")} onBuild={() => switchMode("build")} />

            <div className="mt-6 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div id="calc-form" className="min-w-0 space-y-5">
                {mode === "pick" ? (
                  <PickMode
                    locale={locale}
                    copy={copy}
                    catalog={catalog}
                    industrySlug={industrySlug}
                    onIndustry={(slug) => {
                      setIndustrySlug(slug);
                      setScaleKey("");
                      emitCalcEvent("calc_step", { step: "industry", industry: slug });
                      const nextPresets = presetsForIndustry(
                        slug,
                        catalog.industryPresets ?? [],
                      );
                      const def =
                        nextPresets.find((p) => p.isDefault) ?? nextPresets[0] ?? null;
                      if (def) applyPresetFlow(def);
                      else {
                        setPresetSlug("");
                        patch(emptyCalcState());
                      }
                    }}
                    presets={industryPresets}
                    activePreset={activePreset}
                    onPreset={(p) => applyPresetFlow(p)}
                    scaleKey={scaleKey}
                    onScale={(key) => {
                      if (activePreset) applyPresetFlow(activePreset, key);
                    }}
                    optionalModules={optionalModules}
                    modulesOn={modulesOn}
                    onToggleModule={(key) => patch(toggleModule(state, key, quoteCatalog))}
                    recommendedText={
                      activePreset
                        ? `${presetLabel(activePreset, locale)}${scaleKey ? `, ${scaleLabel(activePreset, scaleKey, locale)}` : ""}`
                        : copy.recommendedEmpty
                    }
                  />
                ) : (
                  <BuildMode
                    copy={copy}
                    ui={ui}
                    catalog={catalog}
                    state={state}
                    quoteCatalog={quoteCatalog}
                    productSlug={productSlug}
                    onProduct={(slug, sat) => {
                      setProductSlug(slug);
                      let next = { ...state, foundation: true };
                      next = toggleModule(next, sat.satelliteKey, quoteCatalog);
                      patch(next);
                      emitCalcEvent("calc_step", { step: "product", product: slug });
                    }}
                    industryGroup={industryGroup}
                    modulesOn={modulesOn}
                    onChange={patch}
                  />
                )}

                <div className="lg:hidden">
                  <CalcStickyQuote
                    locale={locale}
                    state={state}
                    quote={quote}
                    copied={copied}
                    onShare={() => void share()}
                  />
                </div>
              </div>

              <div className="hidden lg:block">
                <CalcStickyQuote
                  locale={locale}
                  state={state}
                  quote={quote}
                  copied={copied}
                  onShare={() => void share()}
                />
              </div>
            </div>
          </>
        )}

        {quote ? (
          <div
            id="calc-mobile-bar"
            className="fixed inset-x-0 bottom-0 z-20 border-t border-[#D5DADF] bg-white/95 px-4 py-3 backdrop-blur lg:hidden"
          >
            <a href="#calc-quote" className="block no-underline">
              <CalcStickyQuote
                locale={locale}
                state={state}
                quote={quote}
                copied={copied}
                onShare={() => void share()}
                compact
              />
            </a>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function ModeSwitch({
  mode,
  copy,
  onPick,
  onBuild,
}: {
  mode: WizardMode;
  copy: ReturnType<typeof getCalcWizardCopy>;
  onPick: () => void;
  onBuild: () => void;
}) {
  return (
    <div
      className="mt-6 inline-flex rounded-xl border border-[#D5DADF] bg-white p-1"
      role="tablist"
      aria-label={copy.kicker}
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === "pick"}
        className={`rounded-lg px-4 py-2 text-sm font-semibold ${
          mode === "pick" ? "bg-[#2980B9] text-white" : "text-[#34495E]"
        }`}
        onClick={onPick}
      >
        {copy.modePick}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === "build"}
        className={`rounded-lg px-4 py-2 text-sm font-semibold ${
          mode === "build" ? "bg-[#2980B9] text-white" : "text-[#34495E]"
        }`}
        onClick={onBuild}
      >
        {copy.modeBuild}
      </button>
    </div>
  );
}

function PickMode({
  locale,
  copy,
  catalog,
  industrySlug,
  onIndustry,
  presets,
  activePreset,
  onPreset,
  scaleKey,
  onScale,
  optionalModules,
  modulesOn,
  onToggleModule,
  recommendedText,
}: {
  locale: Locale;
  copy: ReturnType<typeof getCalcWizardCopy>;
  catalog: SiteCatalogResponse;
  industrySlug: string;
  onIndustry: (slug: string) => void;
  presets: PublicSiteIndustryPreset[];
  activePreset: PublicSiteIndustryPreset | null;
  onPreset: (p: PublicSiteIndustryPreset) => void;
  scaleKey: string;
  onScale: (key: string) => void;
  optionalModules: Array<{ key: string; name: string; pricePerMonth: number }>;
  modulesOn: Set<string>;
  onToggleModule: (key: string) => void;
  recommendedText: string;
}) {
  const steps = [copy.stepIndustry, copy.stepType, copy.stepScale, copy.stepNeeds];
  return (
    <>
      <ol className="m-0 flex list-none flex-wrap gap-2 p-0">
        {steps.map((label) => (
          <li
            key={label}
            className="rounded-full border border-[#D5DADF] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#5A6A75]"
          >
            {label}
          </li>
        ))}
      </ol>

      <h3 className="m-0 text-[17px] font-semibold text-[#34495E]">{copy.industryTitle}</h3>
      <ChipRow>
        {catalog.industries.map((ind) => (
          <Chip key={ind.slug} on={ind.slug === industrySlug} onClick={() => onIndustry(ind.slug)}>
            {ind.name}
          </Chip>
        ))}
      </ChipRow>

      <h3 className="m-0 text-[17px] font-semibold text-[#34495E]">{copy.typeTitle}</h3>
      <p className="m-0 text-[13px] text-[#5A6A75]">{copy.typeHint}</p>
      <ChipRow>
        {presets.map((p) => (
          <Chip
            key={p.slug}
            on={activePreset?.slug === p.slug}
            onClick={() => onPreset(p)}
          >
            {presetLabel(p, locale)}
          </Chip>
        ))}
        {industrySlug === "hotels" ? (
          <Link
            href={siteLocalePath(locale, "/industries/sanatoriums")}
            className="inline-flex rounded-[10px] border border-[#D5DADF] bg-white px-3 py-2 text-sm font-medium text-[#34495E] no-underline"
          >
            {copy.sanatoriumLink}
          </Link>
        ) : null}
      </ChipRow>

      {activePreset && activePreset.scalePresets.length > 0 ? (
        <>
          <h3 className="m-0 text-[17px] font-semibold text-[#34495E]">{copy.scaleTitle}</h3>
          <p className="m-0 text-[13px] text-[#5A6A75]">{copy.scaleHint}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {activePreset.scalePresets.map((s) => (
              <Chip key={s.key} on={scaleKey === s.key} onClick={() => onScale(s.key)}>
                {scaleLabel(activePreset, s.key, locale)}
              </Chip>
            ))}
          </div>
        </>
      ) : null}

      {optionalModules.length > 0 ? (
        <>
          <h3 className="m-0 text-[17px] font-semibold text-[#34495E]">{copy.needsTitle}</h3>
          <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
            {optionalModules.map((mod) => (
              <label key={mod.key} className="flex gap-2 py-2 text-sm text-[#34495E]">
                <input
                  type="checkbox"
                  checked={modulesOn.has(mod.key)}
                  onChange={() => onToggleModule(mod.key)}
                />
                <span>
                  {mod.name} — {fmtAzn(mod.pricePerMonth)}
                </span>
              </label>
            ))}
          </div>
        </>
      ) : null}

      <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
        <h3 className="m-0 text-[17px] font-semibold text-[#34495E]">{copy.recommendedTitle}</h3>
        <p className="m-0 mt-2 text-sm text-[#5A6A75]">{recommendedText}</p>
      </div>
    </>
  );
}

function BuildMode({
  copy,
  ui,
  catalog,
  state,
  quoteCatalog,
  productSlug,
  onProduct,
  industryGroup,
  modulesOn,
  onChange,
}: {
  copy: ReturnType<typeof getCalcWizardCopy>;
  ui: ReturnType<typeof getPricingStorefrontUiCopy>;
  catalog: SiteCatalogResponse;
  state: CalcState;
  quoteCatalog: ReturnType<typeof catalogFromSnapshot>;
  productSlug: string;
  onProduct: (slug: string, sat: PublicSiteSatellite) => void;
  industryGroup: NonNullable<PublicPricingResponse["industryGroups"]>[number] | null;
  modulesOn: Set<string>;
  onChange: (s: CalcState) => void;
}) {
  const products = catalog.satellites.filter((s) => s.kind === "industry" || s.kind === "core");
  const gate = industryGroup?.gate;
  const capacity = industryGroup?.capacity;
  const modules = industryGroup?.modules ?? [];

  return (
    <>
      <p className="m-0 text-[16px] text-[#5A6A75]">{copy.buildLead}</p>
      <h3 className="m-0 text-[17px] font-semibold text-[#34495E]">{copy.productTitle}</h3>
      <ChipRow>
        {products.map((sat) => (
          <Chip
            key={sat.satelliteKey}
            on={productSlug === sat.publicSlug}
            onClick={() => onProduct(sat.publicSlug, sat)}
          >
            {sat.name}
          </Chip>
        ))}
      </ChipRow>

      {gate && industryGroup ? (
        <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
          <p className="m-0 text-[13px] text-[#5A6A75]">
            {ui.industryCopy[industryGroup.satelliteKey]?.title ?? gate.name}
          </p>
          <p className="m-0 mt-1 text-[15px] text-[#34495E]">
            <strong className="text-[22px] font-bold">{fmtAzn(gate.pricePerMonth)}</strong>
            {capacity
              ? ` · ${copy.gateLine(
                  "",
                  fmtAzn(gate.pricePerMonth),
                  capacity.includedInGate,
                  fmtAzn(capacity.unitAzn),
                )}`
              : null}
          </p>
        </div>
      ) : null}

      {modules.length > 0 ? (
        <>
          <h3 className="m-0 text-[17px] font-semibold text-[#34495E]">{copy.modulesTitle}</h3>
          <details open className="group rounded-2xl border border-[#D5DADF] bg-white p-3">
            <summary className="cursor-pointer text-base font-semibold text-[#34495E]">
              {copy.modulesTitle}
              <span className="font-normal text-[#5A6A75]">
                {copy.selectedCount(
                  modules.filter((m) => modulesOn.has(m.key)).length,
                  modules.length,
                )}
              </span>
            </summary>
            <div className="mt-2 space-y-2 border-t border-[#D5DADF] pt-3">
              {modules.map((mod) => (
                <label key={mod.key} className="flex gap-2 text-sm text-[#34495E]">
                  <input
                    type="checkbox"
                    checked={modulesOn.has(mod.key)}
                    onChange={() => onChange(toggleModule(state, mod.key, quoteCatalog))}
                  />
                  <span>
                    {mod.name} — {fmtAzn(mod.pricePerMonth)}
                  </span>
                </label>
              ))}
            </div>
          </details>
        </>
      ) : null}

      {capacity && industryGroup ? (
        <details className="rounded-2xl border border-[#D5DADF] bg-white p-3">
          <summary className="cursor-pointer text-base font-semibold text-[#34495E]">{copy.limitsTitle}</summary>
          <div className="mt-3 border-t border-[#D5DADF] pt-3">
            <Qty
              label={ui.industryCopy[industryGroup.satelliteKey]?.capacityUnit ?? capacity.unit}
              value={state.capacity[industryGroup.satelliteKey] ?? capacity.includedInGate}
              min={0}
              max={5000}
              onChange={(n) =>
                onChange({
                  ...state,
                  capacity: { ...state.capacity, [industryGroup.satelliteKey]: n },
                })
              }
            />
            <p className="m-0 mt-1 text-[12px] text-[#5A6A75]">
              {copy.capacityIncluded(
                capacity.includedInGate,
                `+${fmtAzn(capacity.unitAzn)}`,
              )}
            </p>
          </div>
        </details>
      ) : null}
    </>
  );
}

function ChipRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

function Chip({
  children,
  on,
  onClick,
}: {
  children: React.ReactNode;
  on?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`rounded-[10px] border px-3 py-2 text-sm font-medium ${
        on ? "border-[#2980B9] bg-[#EBF5FB] font-semibold text-[#2471A3]" : "border-[#D5DADF] bg-white text-[#34495E]"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function Qty({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="block">
      <span className="text-sm font-semibold text-[#34495E]">{label}</span>
      <span className="mt-2 inline-flex items-center rounded-xl border border-[#D5DADF] bg-white">
        <button type="button" className="h-10 w-10 text-lg" onClick={() => onChange(Math.max(min, value - 1))}>
          −
        </button>
        <input
          className="h-10 w-20 border-0 bg-transparent text-center text-sm tabular-nums text-[#34495E] outline-none"
          inputMode="numeric"
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/[^\d]/g, ""));
            onChange(Math.min(max, Math.max(min, Number.isFinite(n) ? n : min)));
          }}
        />
        <button type="button" className="h-10 w-10 text-lg" onClick={() => onChange(Math.min(max, value + 1))}>
          +
        </button>
      </span>
    </div>
  );
}