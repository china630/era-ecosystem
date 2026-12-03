"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Locale } from "@era/i18n-common";
import { getCalcCopy } from "../../lib/i18n/calc-copy";
import { getCalcWizardCopy, type CalcWizardCopy } from "../../lib/i18n/calc-wizard-copy";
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
import { inferSatelliteKeyFromModuleKey } from "../../../../packages/database/prisma/lib/core/pricing-catalog-canon";
import { presetsForIndustry } from "../../lib/site/calc-wizard-fallback-presets";
import type {
  PublicSiteIndustryPreset,
  PublicSiteSatellite,
  SiteCatalogResponse,
} from "../../lib/site/site-catalog-types";
import { siteLocalePath } from "../../lib/site/locale-path";
import { CalcExpertSections } from "./calc-page-view";
import { CalcStickyQuote, fmtAzn } from "./calc-sticky-quote";

const DATA_HUB_KEYS = ["platform_reference_data", "platform_datahub_silver", "platform_datahub_gold"] as const;
const DOMAIN_KEYS = ["platform_domain", "platform_domain_org"] as const;
const WORKFORCE_KEYS = [
  "platform_workforce",
  "platform_workforce_base",
  "platform_workforce_pro",
  "platform_workforce_premium",
] as const;

type WizardMode = "pick" | "build";

function emitCalcEvent(name: string, detail?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

function detectExclusivityNotice(
  before: string[],
  after: string[],
  wiz: CalcWizardCopy,
): string | null {
  const added = after.filter((k) => !before.includes(k));
  for (const key of added) {
    if (DATA_HUB_KEYS.includes(key as (typeof DATA_HUB_KEYS)[number])) {
      if (before.some((k) => DATA_HUB_KEYS.includes(k as (typeof DATA_HUB_KEYS)[number]) && k !== key)) {
        return wiz.exclusivityDataHub;
      }
    }
    if (DOMAIN_KEYS.includes(key as (typeof DOMAIN_KEYS)[number])) {
      if (before.some((k) => DOMAIN_KEYS.includes(k as (typeof DOMAIN_KEYS)[number]) && k !== key)) {
        return wiz.exclusivityDomain;
      }
    }
    if (key === "platform_loyalty" && before.includes("retail_promotions")) return wiz.exclusivityLoyalty;
    if (key === "retail_promotions" && before.includes("platform_loyalty")) return wiz.exclusivityLoyalty;
    if (key === "platform_delivery" && before.includes("fnb_delivery_hub")) return wiz.exclusivityDelivery;
    if (key === "fnb_delivery_hub" && before.includes("platform_delivery")) return wiz.exclusivityDelivery;
    if (WORKFORCE_KEYS.includes(key as (typeof WORKFORCE_KEYS)[number])) {
      if (before.some((k) => WORKFORCE_KEYS.includes(k as (typeof WORKFORCE_KEYS)[number]) && k !== key)) {
        return wiz.exclusivityWorkforce;
      }
    }
  }
  return null;
}

function defaultProductForIndustry(
  catalog: SiteCatalogResponse,
  industrySlug: string,
): PublicSiteSatellite | null {
  const industry = catalog.industries.find((i) => i.slug === industrySlug);
  if (!industry) return null;
  const itemSlug = industry.items.find((i) => i.publicSlug)?.publicSlug;
  if (itemSlug) {
    return catalog.satellites.find((s) => s.publicSlug === itemSlug) ?? null;
  }
  const key = industry.items[0]?.satelliteKey;
  return key ? (catalog.satellites.find((s) => s.satelliteKey === key) ?? null) : null;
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
  const calcCopy = useMemo(() => getCalcCopy(locale), [locale]);
  const ui = useMemo(() => getPricingStorefrontUiCopy(locale), [locale]);
  const quoteCatalog = useMemo(() => catalogFromSnapshot(snapshot), [snapshot]);
  const blocked = snapshot.unavailable === true || (snapshot.pricingModules ?? []).length === 0;

  const initialMode = (searchParams.get("mode") === "build" ? "build" : "pick") as WizardMode;
  const [mode, setMode] = useState<WizardMode>(initialMode);
  const [state, setState] = useState<CalcState>(emptyCalcState);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exclusivityNotice, setExclusivityNotice] = useState<string | null>(null);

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

  const activeIndustry = useMemo(
    () => catalog.industries.find((i) => i.slug === industrySlug) ?? null,
    [catalog.industries, industrySlug],
  );

  const industryBlocked = activeIndustry?.maturity === "in_development";

  const covered = useMemo(() => {
    const set = new Set<string>();
    for (const id of state.bundleIds) {
      const bundle = quoteCatalog.bundles.find((b) => b.marketingId === id);
      bundle?.moduleKeys.forEach((k) => set.add(k));
    }
    return set;
  }, [quoteCatalog.bundles, state.bundleIds]);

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

  const patch = (next: CalcState) => {
    const msg = detectExclusivityNotice(state.moduleKeys, next.moduleKeys, copy);
    if (msg) setExclusivityNotice(msg);
    setState(next);
  };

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
      emitCalcEvent("calc_preset", { preset: preset.slug });
      emitCalcEvent("calc_step", { step: "preset", preset: preset.slug });
    },
    [quoteCatalog, scaleKey],
  );

  const optionalModules = useMemo(() => {
    const presetKeys = new Set(activePreset?.calcPrefill.moduleKeys ?? []);
    const keys = activePreset?.calcPrefill.moduleKeys ?? [];
    let satelliteKey: string | null = null;
    for (const k of keys) {
      const gate = inferSatelliteKeyFromModuleKey(k);
      if (gate) {
        satelliteKey = gate;
        break;
      }
      if (k.startsWith("industry_")) {
        satelliteKey = k;
        break;
      }
    }
    if (!satelliteKey) return [];
    const group = snapshot.industryGroups?.find((g) => g.satelliteKey === satelliteKey);
    if (!group) return [];
    return (group.modules ?? []).filter((m) => !presetKeys.has(m.key));
  }, [activePreset, snapshot.industryGroups]);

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

            {exclusivityNotice ? (
              <p className="mt-4 rounded-xl border border-[#D5DADF] bg-[#F8F9FA] px-4 py-3 text-sm text-[#34495E]">
                {exclusivityNotice}
              </p>
            ) : null}

            <div className="mt-6 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div id="calc-form" className="min-w-0 space-y-5 pb-20 lg:pb-0">
                {mode === "pick" ? (
                  industryBlocked ? (
                    <IndustrySoonPanel
                      locale={locale}
                      copy={copy}
                      industrySlug={industrySlug}
                    />
                  ) : (
                    <PickMode
                      locale={locale}
                      copy={copy}
                      catalog={catalog}
                      industrySlug={industrySlug}
                      onIndustry={(slug) => {
                        setIndustrySlug(slug);
                        setScaleKey("");
                        emitCalcEvent("calc_step", { step: "industry", industry: slug });
                        const picked = catalog.industries.find((i) => i.slug === slug);
                        if (picked?.maturity === "in_development") return;
                        const nextPresets = presetsForIndustry(slug, catalog.industryPresets ?? []);
                        const def = nextPresets.find((p) => p.isDefault) ?? nextPresets[0] ?? null;
                        if (def) {
                          applyPresetFlow(def);
                          return;
                        }
                        const product = defaultProductForIndustry(catalog, slug);
                        setPresetSlug("");
                        setMode("build");
                        emitCalcEvent("calc_mode_change", { mode: "build", reason: "no_presets" });
                        if (product) {
                          setProductSlug(product.publicSlug);
                          const next = toggleModule(
                            { ...emptyCalcState(), foundation: true },
                            product.satelliteKey,
                            quoteCatalog,
                          );
                          patch(next);
                        } else {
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
                  )
                ) : (
                  <BuildMode
                    copy={copy}
                    calcCopy={calcCopy}
                    ui={ui}
                    snapshot={snapshot}
                    quoteCatalog={quoteCatalog}
                    state={state}
                    covered={covered}
                    active={modulesOn}
                    onChange={patch}
                  />
                )}
              </div>

              <div className="hidden lg:block">
                <CalcStickyQuote
                  locale={locale}
                  state={state}
                  quote={quote}
                  catalogYearlyPercent={quoteCatalog.yearlyDiscountPercent}
                  capacityDrivers={quoteCatalog.capacityDrivers}
                  copied={copied}
                  onShare={() => void share()}
                  onYearly={(yearly) => patch({ ...state, yearly })}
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
                catalogYearlyPercent={quoteCatalog.yearlyDiscountPercent}
                capacityDrivers={quoteCatalog.capacityDrivers}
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

function IndustrySoonPanel({
  locale,
  copy,
  industrySlug,
}: {
  locale: Locale;
  copy: ReturnType<typeof getCalcWizardCopy>;
  industrySlug: string;
}) {
  const demoHref = siteLocalePath(locale, `/demo?industry=${encodeURIComponent(industrySlug)}`);
  return (
    <div className="rounded-2xl border border-[#D5DADF] bg-white p-5">
      <h3 className="m-0 text-[17px] font-semibold text-[#34495E]">{copy.industrySoonTitle}</h3>
      <p className="m-0 mt-2 text-sm text-[#5A6A75]">{copy.industrySoonLead}</p>
      <Link
        href={demoHref}
        className="mt-4 inline-flex rounded-[10px] border border-[#2980B9] bg-[#2980B9] px-4 py-2 text-sm font-semibold text-white no-underline"
      >
        {copy.industrySoonCta}
      </Link>
    </div>
  );
}

function BuildMode({
  copy,
  calcCopy,
  ui,
  snapshot,
  quoteCatalog,
  state,
  covered,
  active,
  onChange,
}: {
  copy: ReturnType<typeof getCalcWizardCopy>;
  calcCopy: ReturnType<typeof getCalcCopy>;
  ui: ReturnType<typeof getPricingStorefrontUiCopy>;
  snapshot: PublicPricingResponse;
  quoteCatalog: ReturnType<typeof catalogFromSnapshot>;
  state: CalcState;
  covered: Set<string>;
  active: Set<string>;
  onChange: (s: CalcState) => void;
}) {
  return (
    <>
      <p className="m-0 text-[16px] text-[#5A6A75]">{copy.buildLead}</p>
      <CalcExpertSections
        copy={calcCopy}
        ui={ui}
        catalog={quoteCatalog}
        snapshot={snapshot}
        state={state}
        covered={covered}
        active={active}
        onChange={onChange}
        usageInDetails
      />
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
