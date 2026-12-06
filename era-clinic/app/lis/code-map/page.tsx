"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  EraListFilterBar,
  EraListWorkspace,
  Field,
  FilterChips,
  LIST_PAGE_SHELL_CLASS,
  PageHeader,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";

type TenantMapRow = {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceCode: string;
  analyteCode: string;
  state: string;
  source: "tenant";
  aliasId?: string | null;
  decimals?: number | null;
  serviceCode?: string | null;
};

type PlatformAliasRow = {
  id: string;
  vendor: string;
  model: string;
  protocol: string;
  deviceCode: string | null;
  deviceNameNorm: string | null;
  analyteCode: string;
  status: string;
  source: "platform";
  evidence?: string;
};

type AnalyteOption = { code: string; labelAz: string; labelEn: string };

function stateChipClass(state: string): string {
  const s = state.toUpperCase();
  if (s === "CONFIRMED" || s === "ACTIVE") return "bg-emerald-500/10 text-emerald-800";
  if (s === "DRAFT" || s === "PENDING" || s === "PROPOSED") return "bg-amber-500/10 text-amber-800";
  if (s === "REJECTED" || s === "INACTIVE") return "bg-red-500/10 text-red-800";
  return "bg-slate-500/10 text-slate-700";
}

export default function LisCodeMapPage() {
  const t = useTranslations("lis");
  const tc = useTranslations("common");
  const [tenantMaps, setTenantMaps] = useState<TenantMapRow[]>([]);
  const [aliases, setAliases] = useState<PlatformAliasRow[]>([]);
  const [analytes, setAnalytes] = useState<AnalyteOption[]>([]);
  const [q, setQ] = useState("");
  const [analyteQ, setAnalyteQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [mapTab, setMapTab] = useState<"tenant" | "platform">("tenant");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mapsRes, aliasesRes] = await Promise.all([
        fetch("/api/admin/lis-code-maps"),
        fetch("/api/admin/lis-analyte-aliases?limit=200"),
      ]);
      if (!mapsRes.ok) {
        showApiError(await mapsRes.json().catch(() => ({})));
        return;
      }
      if (!aliasesRes.ok) {
        showApiError(await aliasesRes.json().catch(() => ({})));
        return;
      }
      const mapsBody = (await mapsRes.json()) as { maps?: TenantMapRow[] };
      const aliasesBody = (await aliasesRes.json()) as { aliases?: PlatformAliasRow[] };
      setTenantMaps(
        (mapsBody.maps ?? []).map((m) => ({
          ...m,
          source: "tenant" as const,
        })),
      );
      setAliases(
        (aliasesBody.aliases ?? []).map((a) => ({
          ...a,
          source: "platform" as const,
        })),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const run = async () => {
      if (analyteQ.trim().length < 2) {
        setAnalytes([]);
        return;
      }
      const res = await fetch(
        `/api/admin/diagnostic-catalog/analyte-dictionary?q=${encodeURIComponent(analyteQ)}&limit=20`,
      );
      if (!res.ok) return;
      const data = await res.json();
      setAnalytes(
        (data.items ?? data ?? []).map((a: { code: string; labelAz: string; labelEn: string }) => ({
          code: a.code,
          labelAz: a.labelAz,
          labelEn: a.labelEn,
        })),
      );
    };
    void run();
  }, [analyteQ]);

  const filteredMaps = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return tenantMaps;
    return tenantMaps.filter((row) =>
      [row.deviceCode, row.analyteCode, row.deviceName, row.state, row.serviceCode ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [tenantMaps, q]);

  const filteredAliases = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return aliases;
    return aliases.filter((row) =>
      [
        row.deviceCode ?? "",
        row.deviceNameNorm ?? "",
        row.analyteCode,
        row.vendor,
        row.model,
        row.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [aliases, q]);

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("codeMapTitle")} subtitle={t("codeMapHint")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              setQ("");
              setAnalyteQ("");
              setAnalytes([]);
              setMapTab("tenant");
            }}
          >
            <FilterChips
              value={mapTab}
              onChange={(id) => setMapTab(id as "tenant" | "platform")}
              items={[
                { id: "tenant", label: t("tenantMapsTitle") },
                { id: "platform", label: t("platformAliasesTitle") },
              ]}
            />
            <Field
              label={t("mapSearch")}
              preset="shortText"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("mapSearchPlaceholder")}
            />
            <Field
              label={t("analyteSearch")}
              preset="shortText"
              value={analyteQ}
              onChange={(e) => setAnalyteQ(e.target.value)}
              placeholder={t("analyteSearchPlaceholder")}
            />
            {analyteQ.trim().length >= 2 ? (
              <div className="col-span-full rounded-md border border-[#D5DADF] bg-white px-3 py-2">
                {analytes.length === 0 ? (
                  <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("analyteSearchEmpty")}</p>
                ) : (
                  <ul className="max-h-32 space-y-1 overflow-y-auto text-[13px]">
                    {analytes.map((a) => (
                      <li key={a.code}>
                        <span className="font-medium">{a.code}</span>
                        <span className={`ml-2 ${TEXT_MUTED_CLASS}`}>{a.labelAz || a.labelEn}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </EraListFilterBar>
        }
        table={
          <div className={CARD_CONTAINER_CLASS}>
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  {mapTab === "tenant" ? (
                    <>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("device")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceCode")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("analyte")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("state")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("source")}</th>
                    </>
                  ) : (
                    <>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("vendorModel")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceCode")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("analyte")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("state")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("source")}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td colSpan={5} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                      {tc("loading")}
                    </td>
                  </tr>
                ) : mapTab === "tenant" ? (
                  filteredMaps.length === 0 ? (
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td colSpan={5} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                        {t("codeMapEmpty")}
                      </td>
                    </tr>
                  ) : (
                    filteredMaps.map((row) => (
                      <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                        <td className={DATA_TABLE_TD_CLASS}>{row.deviceName}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.deviceCode}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.analyteCode}</td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[12px] ${stateChipClass(row.state)}`}
                          >
                            {row.state}
                          </span>
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{t("sourceTenant")}</td>
                      </tr>
                    ))
                  )
                ) : filteredAliases.length === 0 ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td colSpan={5} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                      {t("platformAliasesEmpty")}
                    </td>
                  </tr>
                ) : (
                  filteredAliases.map((row) => (
                    <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                      <td className={DATA_TABLE_TD_CLASS}>
                        {row.vendor} / {row.model}
                        <span className={`ml-2 ${TEXT_MUTED_CLASS}`}>{row.protocol}</span>
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>
                        {row.deviceCode ?? row.deviceNameNorm ?? "—"}
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.analyteCode}</td>
                      <td className={DATA_TABLE_TD_CLASS}>
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[12px] ${stateChipClass(row.status)}`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{t("sourcePlatform")}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        }
      />
    </div>
  );
}
