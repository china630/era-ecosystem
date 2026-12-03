"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "../../../../components/empty-state";
import { FinanceEmptyTableRow } from "../../../../components/finance-empty-table-row";
import { apiFetch } from "../../../../lib/api-client";
import { useAuth } from "../../../../lib/auth-context";
import { useOrgPermissions } from "../../../../lib/use-org-permissions";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TD_CENTER_CLASS,
  DATA_TABLE_TD_RIGHT_CLASS,
  DATA_TABLE_TH_CENTER_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TH_RIGHT_CLASS,
  DATA_TABLE_TR_CLASS,
  DATA_TABLE_VIEWPORT_CLASS,
} from "../../../../lib/design-system";
import { PageHeader } from "../../../../components/layout/page-header";
import { ExtensionInstallBanner } from "../../../../components/extension-install-banner";

type HealthProviderRow = {
  provider: string;
  lastSync: string | null;
  latencyMs: number | null;
  currentStatus: "Up" | "Down" | "Degraded";
  providerSuccessRate: number;
  cacheHitRate: number | null;
};

export default function IntegrationsHealthPage() {
  const { t } = useTranslation();
  const { ready, token } = useAuth();
  const perms = useOrgPermissions();
  const isOwner = perms.canAccessBilling;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<HealthProviderRow[]>([]);

  useEffect(() => {
    if (!ready || !token || !isOwner) return;
    let cancelled = false;
    setBusy(true);
    setErr(null);
    void (async () => {
      const res = await apiFetch("/api/integrations/health");
      if (cancelled) return;
      if (!res.ok) {
        setErr(`HTTP ${res.status}`);
        setRows([]);
        setBusy(false);
        return;
      }
      const body = (await res.json()) as { providers?: HealthProviderRow[] };
      setRows(body.providers ?? []);
      setBusy(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, token, isOwner]);

  const ordered = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const rank = (s: HealthProviderRow["currentStatus"]) =>
          s === "Down" ? 0 : s === "Degraded" ? 1 : 2;
        return rank(a.currentStatus) - rank(b.currentStatus);
      }),
    [rows],
  );

  if (!ready) return <div className="text-sm text-[#7F8C8D]">{t("common.loading")}</div>;
  if (!token || !isOwner) {
    return (
      <EmptyState
        title={t("integrationsHealth.ownerOnlyTitle")}
        description={t("integrationsHealth.ownerOnlyBody")}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("integrationsHealth.title")}
        subtitle={t("integrationsHealth.subtitle")}
      />
      <ExtensionInstallBanner variant="card" />
      {err ? (
        <p className="text-sm text-red-600">{err}</p>
      ) : null}
      <section className={CARD_CONTAINER_CLASS}>
        <div className={DATA_TABLE_VIEWPORT_CLASS}>
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.provider")}</th>
                <th className={DATA_TABLE_TH_RIGHT_CLASS}>{t("integrationsHealth.lastSync")}</th>
                <th className={DATA_TABLE_TH_RIGHT_CLASS}>{t("integrationsHealth.latency")}</th>
                <th className={DATA_TABLE_TH_CENTER_CLASS}>{t("common.status")}</th>
                <th className={DATA_TABLE_TH_RIGHT_CLASS}>provider_success_rate</th>
                <th className={DATA_TABLE_TH_RIGHT_CLASS}>{t("integrationsHealth.cacheHitRate")}</th>
              </tr>
            </thead>
            <tbody>
              {busy ? (
                <tr className={DATA_TABLE_TR_CLASS}>
                  <td className={`${DATA_TABLE_TD_CLASS} text-[#7F8C8D]`} colSpan={6}>
                    {t("common.loading")}
                  </td>
                </tr>
              ) : ordered.length === 0 ? (
                <FinanceEmptyTableRow colSpan={6} message={t("common.noRows")} />
              ) : (
                ordered.map((row) => (
                  <tr key={row.provider} className={DATA_TABLE_TR_CLASS}>
                    <td className={`${DATA_TABLE_TD_CLASS} font-semibold uppercase`}>
                      {row.provider}
                    </td>
                    <td className={DATA_TABLE_TD_RIGHT_CLASS}>
                      {row.lastSync ? bakuDateTimeDisplay(row.lastSync) : "—"}
                    </td>
                    <td className={DATA_TABLE_TD_RIGHT_CLASS}>
                      {row.latencyMs != null ? `${row.latencyMs} ms` : "—"}
                    </td>
                    <td className={DATA_TABLE_TD_CENTER_CLASS}>
                      <span
                        className={[
                          "inline-flex rounded-lg px-2 py-0.5 text-xs font-semibold",
                          row.currentStatus === "Up"
                            ? "bg-emerald-100 text-emerald-700"
                            : row.currentStatus === "Degraded"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-700",
                        ].join(" ")}
                      >
                        {row.currentStatus}
                      </span>
                    </td>
                    <td className={DATA_TABLE_TD_RIGHT_CLASS}>
                      {(row.providerSuccessRate * 100).toFixed(2)}%
                    </td>
                    <td className={DATA_TABLE_TD_RIGHT_CLASS}>
                      {row.cacheHitRate == null ? "—" : `${(row.cacheHitRate * 100).toFixed(2)}%`}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

