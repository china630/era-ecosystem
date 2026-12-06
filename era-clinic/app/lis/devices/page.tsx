"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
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
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

type TemplateRow = {
  key: string;
  version: string;
  driver: string;
  status: string;
  vendor: string;
  model: string;
  category: string;
};

type SuggestionRow = {
  id: string;
  note: string | null;
  createdAt: string;
  draft: { templateKey?: string; driver?: string };
};

type ConnectorOption = { id: string; name: string; status: string };

export default function LisProfileTemplatesAdminPage() {
  const t = useTranslations("lisProfileTemplates");
  const tLis = useTranslations("lis");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionRow[]>([]);
  const [connectors, setConnectors] = useState<ConnectorOption[]>([]);
  const [connectorId, setConnectorId] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [selectedVersion, setSelectedVersion] = useState("");
  const [q, setQ] = useState("");
  const [listTab, setListTab] = useState<"templates" | "suggestions">("templates");

  const connectorStatusLabel = useCallback(
    (status: string) => {
      if (status === "PENDING") return tLis("connectors.tab.pending");
      if (status === "ACTIVE") return tLis("connectors.tab.active");
      if (status === "REJECTED") return tLis("connectors.tab.rejected");
      if (status === "REVOKED") return tLis("connectors.tab.revoked");
      return status;
    },
    [tLis],
  );

  const connectorOptions = connectors.map((c) => ({
    value: c.id,
    label:
      c.status === "ACTIVE"
        ? c.name
        : `${c.name} — ${connectorStatusLabel(c.status)}`,
  }));

  const load = useCallback(async () => {
    const [tplRes, sugRes, connRes] = await Promise.all([
      fetch("/api/admin/lis-profile-templates"),
      fetch("/api/admin/lis-profile-suggestions"),
      fetch("/api/admin/lis-connectors").catch(() => null),
    ]);
    if (!tplRes.ok) {
      showApiError(await tplRes.json().catch(() => ({})));
      return;
    }
    const tplData = (await tplRes.json()) as { templates: TemplateRow[] };
    setRows(tplData.templates ?? []);
    if (sugRes.ok) {
      const sugData = (await sugRes.json()) as { suggestions: SuggestionRow[] };
      setSuggestions(sugData.suggestions ?? []);
    }
    if (connRes?.ok) {
      const connData = (await connRes.json()) as { connectors?: ConnectorOption[] };
      setConnectors(connData.connectors ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = rows.filter((r) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return [r.vendor, r.model, r.driver, r.key, r.category, r.status]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });

  async function syncCatalog() {
    const res = await fetch("/api/admin/lis-profile-templates/sync", { method: "POST" });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    await load();
  }

  async function createDevice() {
    if (!connectorId.trim() || !selectedKey) return;
    const res = await fetch("/api/admin/lis-profile-templates/create-device", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        connectorId: connectorId.trim(),
        templateKey: selectedKey,
        templateVersion: selectedVersion || undefined,
      }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
  }

  async function acceptSuggestion(id: string) {
    const res = await fetch(`/api/admin/lis-profile-suggestions/${id}/accept`, {
      method: "POST",
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    await load();
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void syncCatalog()}>
            {t("sync")}
          </button>
        }
      />

      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              setQ("");
              setConnectorId("");
              setSelectedKey("");
              setSelectedVersion("");
              setListTab("templates");
            }}
            actionsExtra={
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                disabled={!connectorId.trim() || !selectedKey}
                onClick={() => void createDevice()}
              >
                {t("createDevice")}
              </button>
            }
          >
            <FilterChips
              value={listTab}
              onChange={(id) => setListTab(id as "templates" | "suggestions")}
              items={[
                { id: "templates", label: t("tabTemplates") },
                {
                  id: "suggestions",
                  label: `${t("tabSuggestions")}${suggestions.length > 0 ? ` (${suggestions.length})` : ""}`,
                },
              ]}
            />
            {listTab === "templates" ? (
              <>
                <Field
                  label={t("search")}
                  preset="shortText"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t("searchPlaceholder")}
                />
                <CatalogField
                  kind="SEARCHABLE"
                  label={tLis("devices.pickConnector")}
                  options={connectorOptions}
                  value={connectorId || ""}
                  onChange={(v) => setConnectorId(String(Array.isArray(v) ? v[0] ?? "" : v ?? ""))}
                />
                {selectedKey ? (
                  <p className={`self-end pb-2 text-[13px] ${TEXT_MUTED_CLASS}`}>
                    {t("selected")}: {selectedKey}
                    {selectedVersion ? `@${selectedVersion}` : ""}
                  </p>
                ) : null}
              </>
            ) : null}
          </EraListFilterBar>
        }
        table={
          <div className={CARD_CONTAINER_CLASS}>
            {listTab === "templates" ? (
              <table className={DATA_TABLE_CLASS}>
                <thead>
                  <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("vendor")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("model")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("driver")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("status")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("category")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS} />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={`${r.key}@${r.version}`} className={DATA_TABLE_TR_CLASS}>
                      <td className={DATA_TABLE_TD_CLASS}>{r.vendor}</td>
                      <td className={DATA_TABLE_TD_CLASS}>
                        {r.model}
                        <div className={`text-[11px] ${TEXT_MUTED_CLASS}`}>
                          {r.key}@{r.version}
                        </div>
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{r.driver}</td>
                      <td className={DATA_TABLE_TD_CLASS}>
                        <span className="inline-flex rounded-md bg-slate-500/10 px-2 py-0.5 text-[12px] text-slate-700">
                          {r.status}
                        </span>
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{r.category}</td>
                      <td className={DATA_TABLE_TD_CLASS}>
                        <button
                          type="button"
                          className={SECONDARY_BUTTON_CLASS}
                          onClick={() => {
                            setSelectedKey(r.key);
                            setSelectedVersion(r.version);
                            setListTab("templates");
                          }}
                        >
                          {t("select")}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 ? (
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td colSpan={6} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                        {t("emptyTemplates")}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            ) : (
              <table className={DATA_TABLE_CLASS}>
                <thead>
                  <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("tabSuggestions")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("driver")}</th>
                    <th className={DATA_TABLE_TH_LEFT_CLASS} />
                  </tr>
                </thead>
                <tbody>
                  {suggestions.map((s) => (
                    <tr key={s.id} className={DATA_TABLE_TR_CLASS}>
                      <td className={DATA_TABLE_TD_CLASS}>
                        {s.draft.templateKey || s.draft.driver || s.id.slice(0, 8)}
                        <div className={`text-[11px] ${TEXT_MUTED_CLASS}`}>{s.createdAt}</div>
                        {s.note ? (
                          <div className={`text-[11px] ${TEXT_MUTED_CLASS}`}>{s.note}</div>
                        ) : null}
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{s.draft.driver ?? "—"}</td>
                      <td className={DATA_TABLE_TD_CLASS}>
                        <button
                          type="button"
                          className={PRIMARY_BUTTON_CLASS}
                          onClick={() => void acceptSuggestion(s.id)}
                        >
                          {t("accept")}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {suggestions.length === 0 ? (
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td colSpan={3} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                        {t("noSuggestions")}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            )}
          </div>
        }
      />
    </div>
  );
}
