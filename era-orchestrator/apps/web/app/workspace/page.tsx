"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Settings, SlidersHorizontal } from "lucide-react";
import { bakuDateDisplay } from "@era/satellite-kit/time";
import {
  WORKSPACE_SYSTEMS,
  type WorkspaceSystemKey,
} from "@era/satellite-kit/platform/workspace-system-catalog";
import type { IndustryModuleKey } from "@era/satellite-kit/platform/industry-modules";
import { satelliteUrlForItem } from "@era/satellite-kit/platform/industry-modules";
import { buildSatelliteSsoLaunchUrlFromTicket } from "@era/satellite-kit/auth/sso-launch";
import {
  CARD_CONTAINER_CLASS,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { EARLY_ACCESS_MODULES } from "../../components/early-access/modules.config";
import {
  buildFinanceHandoffUrl,
  ensureFreshOrchAccessToken,
  fetchSatelliteLaunchUrl,
  fetchSatelliteSsoTicket,
  getOrchAccessToken,
} from "../../lib/open-finance";
import type { PublicPricingResponse } from "../../lib/public-pricing-types";
import { fetchPublicPricingSnapshot } from "../../lib/pricing/fetch-public-pricing";
import { useAuth } from "../../lib/auth-context";
import { useRequireAuth } from "../../lib/use-require-auth";
import { useSubscription } from "../../lib/subscription-context";
import {
  orchBillingErrorCode,
  orchBillingErrorMessage,
  orchBillingErrorPayload,
} from "../../lib/orch-billing-error";
import {
  industryNavItemForKey,
  workforceHubStatus,
  workspaceSatelliteKey,
  workspaceSystemStatus,
  type WorkspaceSystemStatus,
} from "../../lib/workspace-access";
import {
  catalogModulesForSatellite,
  isModuleActive,
} from "../../lib/workspace-satellite-modules";
import { orchFetch } from "../../lib/orch-api";
import { WorkspaceSatelliteModulesModal } from "../../components/workspace/workspace-satellite-modules-modal";
import { WorkspaceSatelliteSettingsModal } from "../../components/workspace/workspace-satellite-settings-modal";
import { WorkforceHubCard } from "../../components/workspace/workforce-hub-card";

function priceForModule(
  pricing: PublicPricingResponse | null,
  pricingModuleKey: string,
  systemKey: WorkspaceSystemKey,
): number | null {
  if (pricing && !pricing.unavailable) {
    if (pricingModuleKey === "foundation") {
      return pricing.foundationMonthlyAzn > 0 ? pricing.foundationMonthlyAzn : null;
    }
    const mod =
      pricing.pricingModules.find((m) => m.key === pricingModuleKey) ??
      pricing.hospitalityModules?.find((m) => m.key === pricingModuleKey);
    if (mod && mod.pricePerMonth > 0) return mod.pricePerMonth;
  }
  if (systemKey === "FINANCE") return null;
  const fallback = EARLY_ACCESS_MODULES[systemKey as IndustryModuleKey];
  return fallback?.priceAzn ?? null;
}

/**
 * Concrete monthly total for an active satellite = sum of the prices of the
 * modules the org has actually turned on for that satellite. Returns null when
 * pricing is unavailable or nothing billable is enabled (e.g. included-only).
 */
function activeSatellitePriceAzn(
  pricing: PublicPricingResponse | null,
  activeModules: string[] | undefined,
  systemKey: WorkspaceSystemKey,
): number | null {
  if (!pricing || pricing.unavailable) return null;
  const satelliteKey = workspaceSatelliteKey(systemKey);
  if (!satelliteKey) return null;
  const base = catalogModulesForSatellite(pricing.pricingModules, satelliteKey);
  const hospitality =
    satelliteKey === "industry_hotel_pms" ? (pricing.hospitalityModules ?? []) : [];
  const seen = new Set<string>();
  let total = 0;
  for (const mod of [...base, ...hospitality]) {
    if (seen.has(mod.key)) continue;
    seen.add(mod.key);
    if (mod.pricePerMonth > 0 && isModuleActive(activeModules, mod.key)) {
      total += mod.pricePerMonth;
    }
  }
  return total > 0 ? total : null;
}

function SystemCard({
  systemKey,
  pricingModuleKey,
  status,
  priceAzn,
  activePriceAzn,
  trialDaysLeft,
  outletCount,
  onConnect,
  connecting,
  onManageModules,
  onSettings,
}: {
  systemKey: WorkspaceSystemKey;
  pricingModuleKey: string;
  status: WorkspaceSystemStatus;
  priceAzn: number | null;
  activePriceAzn: number | null;
  trialDaysLeft: number | null;
  outletCount?: number | null;
  onConnect?: () => void;
  connecting?: boolean;
  onManageModules?: () => void;
  onSettings?: () => void;
}) {
  const t = useTranslations("workspace");
  const tSys = useTranslations(`workspace.systems.${WORKSPACE_SYSTEMS.find((s) => s.key === systemKey)?.i18nKey ?? "finance"}`);
  const { user } = useAuth();

  const title = tSys("title");
  const tagline = tSys("tagline");
  const highlights = [1, 2, 3]
    .map((n) => {
      try {
        return tSys(`highlight${n}` as "highlight1");
      } catch {
        return null;
      }
    })
    .filter(Boolean) as string[];

  function openActive() {
    if (systemKey === "FINANCE") {
      // Open in a new tab for parity with satellite launches.
      const popup = window.open("", "_blank");
      void buildFinanceHandoffUrl().then((result) => {
        if (!result.ok) {
          popup?.close();
          if (result.reason === "needs_relogin") {
            window.location.assign("/login?reason=session_expired");
            return;
          }
          window.alert(
            result.reason === "finance_unavailable"
              ? "Finance URL is not configured."
              : "Finance handoff failed. Try again or re-login.",
          );
          return;
        }
        if (popup) popup.location.href = result.url;
        else window.open(result.url, "_blank", "noopener,noreferrer");
      });
      return;
    }
    const item = industryNavItemForKey(systemKey);
    if (!item || !user?.email || !user.organizationId) return;
    const satelliteKey = workspaceSatelliteKey(systemKey);
    // Open the tab synchronously to avoid popup blockers, then redirect once signed.
    const popup = window.open("", "_blank");
    const organizationId = user.organizationId;
    void (async () => {
      // Same as Finance: refresh near-expiry access token before minting SSO ticket.
      const token = await ensureFreshOrchAccessToken();
      if (!token) {
        popup?.close();
        window.location.assign("/login?reason=session_expired");
        return;
      }
      const fromRegistry = satelliteKey
        ? await fetchSatelliteLaunchUrl(token, satelliteKey)
        : null;
      const base = fromRegistry?.baseUrl ?? satelliteUrlForItem(item);
      if (!base) {
        popup?.close();
        toast.error(t("launchUrlMissing"));
        return;
      }
      const ticket = await fetchSatelliteSsoTicket(token, organizationId);
      if (!ticket) {
        popup?.close();
        window.alert("SSO ticket failed. Try again or re-login.");
        return;
      }
      const url = buildSatelliteSsoLaunchUrlFromTicket(base, ticket);
      if (popup) popup.location.href = url;
      else window.open(url, "_blank", "noopener,noreferrer");
    })();
  }

  const badge =
    status === "active"
      ? trialDaysLeft != null
        ? t("badgeTrial", { days: trialDaysLeft })
        : t("badgeActive")
      : status === "read_only"
        ? t("badgeReadOnly")
        : status === "not_connected"
          ? t("badgeNotConnected")
          : t("badgeNotSubscribed");

  const badgeClass =
    status === "active"
      ? "bg-emerald-50 text-emerald-800"
      : status === "read_only"
        ? "bg-amber-50 text-amber-900"
        : "bg-[#EBEDF0] text-[#475569]";

  return (
    <article className={`${CARD_CONTAINER_CLASS} flex flex-col p-4`}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#34495E]">{title}</h2>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
          {badge}
        </span>
      </div>
      <p className="mt-1 text-xs text-[#7F8C8D]">{tagline}</p>
      {highlights.length > 0 ? (
        <ul className="mt-3 list-inside list-disc text-xs text-[#7F8C8D]">
          {highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      ) : null}
      {status === "active" ? (
        activePriceAzn != null ? (
          <p className="mt-3 text-xs text-[#475569]">
            {t("priceActive", { price: activePriceAzn })}
          </p>
        ) : (
          <p className="mt-3 text-xs text-[#7F8C8D]">{t("priceIncluded")}</p>
        )
      ) : priceAzn != null ? (
        <p className="mt-3 text-xs text-[#475569]">
          {t("priceFrom", { price: priceAzn })}
        </p>
      ) : null}
      <div className="mt-auto pt-4">
        {status === "active" ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openActive}>
              {t("open")}
            </button>
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              onClick={onManageModules}
            >
              <SlidersHorizontal className="mr-1.5 h-4 w-4" aria-hidden />
              {t("manageModules")}
            </button>
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              aria-label={t("satelliteSettings")}
              title={t("satelliteSettings")}
              onClick={onSettings}
            >
              <Settings className="h-4 w-4" aria-hidden />
            </button>
            {systemKey === "FNB_POS" || systemKey === "RETAIL" ? (
              <Link
                href="/workspace/structure"
                className="text-xs font-medium text-[#2980B9] underline-offset-2 hover:underline"
              >
                {outletCount != null && outletCount > 0
                  ? t("outletsOnStructure", { count: outletCount })
                  : t("manageOutlets")}
              </Link>
            ) : null}
          </div>
        ) : status === "read_only" ? (
          <Link href="/settings/subscription" className={PRIMARY_BUTTON_CLASS}>
            {t("renew")}
          </Link>
        ) : status === "not_connected" ? (
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={connecting}
            onClick={onConnect}
          >
            {connecting ? t("connecting") : t("connect")}
          </button>
        ) : (
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={onManageModules}
          >
            {t("addModule")}
          </button>
        )}
      </div>
    </article>
  );
}

type StructureSummary = {
  departments: number;
  systems: number;
  outlets: number;
  /** Outlet counts for the active org only, keyed by satelliteKey. */
  activeOutletsBySatellite: Record<string, number>;
};

function countStructure(tree: {
  activeOrganizationId?: string;
  organization?: {
    organizationId?: string;
    satellites?: { satelliteKey?: string; outlets?: unknown[] }[];
  };
  departments?: {
    organizationId?: string;
    satellites?: { satelliteKey?: string; outlets?: unknown[] }[];
  }[];
}): StructureSummary {
  const orgs = [tree.organization, ...(tree.departments ?? [])].filter(Boolean) as {
    organizationId?: string;
    satellites?: { satelliteKey?: string; outlets?: unknown[] }[];
  }[];
  let systems = 0;
  let outlets = 0;
  const activeOutletsBySatellite: Record<string, number> = {};
  const activeId = tree.activeOrganizationId;
  for (const o of orgs) {
    const sats = o.satellites ?? [];
    systems += sats.length;
    for (const s of sats) {
      const n = (s.outlets ?? []).length;
      outlets += n;
      if (activeId && o.organizationId === activeId && s.satelliteKey) {
        activeOutletsBySatellite[s.satelliteKey] = n;
      }
    }
  }
  return {
    departments: (tree.departments ?? []).length,
    systems,
    outlets,
    activeOutletsBySatellite,
  };
}

export default function WorkspacePage() {
  const { ready, user } = useRequireAuth();
  const { memberships } = useAuth();
  const { snapshot, loading, refresh } = useSubscription();
  const t = useTranslations("workspace");
  const tCommon = useTranslations("common");
  const tMods = useTranslations("workspace.modulesModal");
  const activeMembership =
    memberships.find((m) => m.organizationId === user?.organizationId) ?? null;
  const activeOrgBadge =
    activeMembership?.operatingMode === "DEPARTMENT" ? "DEPT" : "ORG";
  const activeOrgName =
    activeMembership?.organizationName ?? user?.organizationId ?? null;
  const [pricing, setPricing] = useState<PublicPricingResponse | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addingWorkforce, setAddingWorkforce] = useState(false);
  const [connectingKey, setConnectingKey] = useState<WorkspaceSystemKey | null>(null);
  const [modulesModalKey, setModulesModalKey] = useState<WorkspaceSystemKey | null>(null);
  const [settingsModalKey, setSettingsModalKey] = useState<WorkspaceSystemKey | null>(null);
  const [structureSummary, setStructureSummary] = useState<StructureSummary | null>(null);

  useEffect(() => {
    void fetchPublicPricingSnapshot().then(setPricing);
  }, []);

  useEffect(() => {
    if (!ready || !user?.organizationId) {
      setStructureSummary(null);
      return;
    }
    const access = getOrchAccessToken();
    if (!access) return;
    let cancelled = false;
    void orchFetch("/v1/structure/tree", { token: access })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const tree = (await res.json()) as Parameters<typeof countStructure>[0];
        if (!cancelled) setStructureSummary(countStructure(tree));
      })
      .catch(() => {
        if (!cancelled) setStructureSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, user?.organizationId, snapshot?.satelliteEntitlements?.length]);

  /** Only connected/active satellites on the home grid; discovery via Add modal. */
  const primaryKeys = WORKSPACE_SYSTEMS.map((s) => s.key).filter(
    (key) => workspaceSystemStatus(snapshot, key) === "active",
  );
  const workforceEntitled = workforceHubStatus(snapshot) === "active";

  const trialDaysLeft =
    snapshot?.isTrial && snapshot.trialDaysLeft != null ? snapshot.trialDaysLeft : null;

  if (!ready) return null;

  if (!user?.organizationId) {
    return (
      <>
        <p className="text-sm text-[#7F8C8D]">{t("selectOrgHint")}</p>
        <Link href="/organizations" className={`${PRIMARY_BUTTON_CLASS} mt-4 inline-flex`}>
          {t("goOrganizations")}
        </Link>
      </>
    );
  }

  async function enableWorkforce(
    confirmLateMonth?: "start_now" | "defer_to_first",
  ) {
    const token = getOrchAccessToken();
    if (!token) return;
    setAddingWorkforce(true);
    try {
      const res = await orchFetch("/v1/billing/toggle-module", {
        token,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moduleKey: "platform_workforce",
          enabled: true,
          ...(confirmLateMonth ? { confirmLateMonth } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        if (
          !confirmLateMonth &&
          orchBillingErrorCode(err) === "LATE_MONTH_CONFIRMATION_REQUIRED"
        ) {
          const payload = orchBillingErrorPayload(err);
          const graceEndsAt =
            typeof payload.graceEndsAt === "string" ? payload.graceEndsAt : null;
          const startNow = window.confirm(
            tMods("lateMonthConfirm", {
              graceEnds: graceEndsAt
                ? bakuDateDisplay(graceEndsAt)
                : "—",
            }),
          );
          if (startNow) {
            await enableWorkforce("start_now");
          } else if (window.confirm(tMods("lateMonthDefer"))) {
            await enableWorkforce("defer_to_first");
            toast.info(tMods("deferredToFirst"));
          }
          return;
        }
        toast.error(orchBillingErrorMessage(err, tCommon("failed")));
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        synced?: boolean;
        inGrace?: boolean;
        graceEndsAt?: string;
      } | null;
      if (body?.inGrace) {
        toast.success(
          tMods("graceStarted", {
            graceEnds: body.graceEndsAt
              ? bakuDateDisplay(body.graceEndsAt)
              : "—",
          }),
        );
      }
      if (body?.synced === false) {
        toast.message(tMods("syncFailed"));
      }
      await refresh();
    } finally {
      setAddingWorkforce(false);
    }
  }

  function renderSystem(key: WorkspaceSystemKey) {
    const meta = WORKSPACE_SYSTEMS.find((s) => s.key === key);
    if (!meta) return null;

    async function connectSatellite() {
      const token = getOrchAccessToken();
      if (!token) return;
      setConnectingKey(key);
      try {
        const res = await orchFetch("/v1/subscription/connect-satellite", {
          token,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ satelliteKey: workspaceSatelliteKey(key) }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => null);
          toast.error(orchBillingErrorMessage(err, tCommon("failed")));
          return;
        }
        const body = (await res.json().catch(() => null)) as { synced?: boolean } | null;
        if (body?.synced === false) {
          toast.message(tMods("syncFailed"));
        }
        await refresh();
      } finally {
        setConnectingKey(null);
      }
    }

    const satKey = workspaceSatelliteKey(key);
    const outletCount =
      satKey && structureSummary
        ? structureSummary.activeOutletsBySatellite[satKey] ?? 0
        : null;

    return (
      <SystemCard
        key={key}
        systemKey={key}
        pricingModuleKey={meta.pricingModuleKey}
        status={workspaceSystemStatus(snapshot, key)}
        priceAzn={priceForModule(pricing, meta.pricingModuleKey, key)}
        activePriceAzn={activeSatellitePriceAzn(pricing, snapshot?.activeModules, key)}
        trialDaysLeft={trialDaysLeft}
        outletCount={outletCount}
        onConnect={() => void connectSatellite()}
        connecting={connectingKey === key}
        onManageModules={() => setModulesModalKey(key)}
        onSettings={() => setSettingsModalKey(key)}
      />
    );
  }

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">{t("loadingEntitlements")}</p>
      ) : null}
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold text-[#34495E]">{t("platformAppsSection")}</h2>
        <div className="flex flex-wrap gap-2">
          {workforceEntitled ? (
            <Link href="/workspace/workforce/employments" className={SECONDARY_BUTTON_CLASS}>
              {t("appWorkforce")}
            </Link>
          ) : null}
          <Link href="/settings/subscription" className={SECONDARY_BUTTON_CLASS}>
            {t("appBilling")}
          </Link>
          <Link href="/workspace/organization" className={SECONDARY_BUTTON_CLASS}>
            {t("appOrgProfile")}
          </Link>
          <Link href="/workspace/structure" className={SECONDARY_BUTTON_CLASS}>
            {t("appStructure")}
          </Link>
          <Link href="/workspace/comms-hub" className={SECONDARY_BUTTON_CLASS}>
            {t("appCommsHub")}
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#5D6D7E]">
          {activeOrgName ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#34495E]">
              {t("contextOrg", { name: activeOrgName })}
              <span className="rounded bg-[#EBEDF0] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#5D6D7E]">
                {activeOrgBadge}
              </span>
            </span>
          ) : null}
          {structureSummary ? (
            <span>
              {t("structureSummary", {
                departments: structureSummary.departments,
                systems: structureSummary.systems,
                outlets: structureSummary.outlets,
              })}
            </span>
          ) : null}
          <Link
            href="/workspace/structure"
            className="font-medium text-[#2980B9] underline-offset-2 hover:underline"
          >
            {t("manageStructure")}
          </Link>
        </div>
      </section>
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#34495E]">{t("systemsSection")}</h2>
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => setAddOpen(true)}
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden />
            {t("addSatellite")}
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {workforceHubStatus(snapshot) !== "active" ? (
            <WorkforceHubCard
              snapshot={snapshot}
              adding={addingWorkforce}
              onAdd={() => void enableWorkforce()}
            />
          ) : null}
          {primaryKeys.length === 0 ? (
            <p className="col-span-full text-sm text-[#7F8C8D]">{t("emptySystemsHint")}</p>
          ) : null}
          {primaryKeys.map(renderSystem)}
        </div>
      </section>
      <ModalShell
        open={addOpen}
        title={t("addSatelliteTitle")}
        subtitle={t("addSatelliteSubtitle")}
        onClose={() => setAddOpen(false)}
        closeLabel={t("close")}
        maxWidthClass="max-w-3xl"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {WORKSPACE_SYSTEMS.map((s) => s.key).map(renderSystem)}
        </div>
      </ModalShell>
      <WorkspaceSatelliteModulesModal
        open={modulesModalKey != null}
        systemKey={modulesModalKey}
        pricing={pricing}
        onClose={() => setModulesModalKey(null)}
        onUpdated={refresh}
      />
      <WorkspaceSatelliteSettingsModal
        open={settingsModalKey != null}
        systemKey={settingsModalKey}
        snapshot={snapshot}
        pricing={pricing}
        onClose={() => setSettingsModalKey(null)}
        onManageModules={() => {
          const key = settingsModalKey;
          setSettingsModalKey(null);
          setModulesModalKey(key);
        }}
      />
    </>
  );
}
