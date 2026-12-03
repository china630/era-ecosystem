"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  Field,
  FORM_STACK_CLASS,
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

export default function LisProfileTemplatesAdminPage() {
  const t = useTranslations("lisProfileTemplates");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [suggestions, setSuggestions] = useState<SuggestionRow[]>([]);
  const [connectorId, setConnectorId] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [selectedVersion, setSelectedVersion] = useState("");

  const load = useCallback(async () => {
    const [tplRes, sugRes] = await Promise.all([
      fetch("/api/admin/lis-profile-templates"),
      fetch("/api/admin/lis-profile-suggestions"),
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
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void syncCatalog()}>
            {t("sync")}
          </button>
        </div>
        <div className={FORM_STACK_CLASS}>
          <Field
            label={t("connectorId")}
            preset="code"
            value={connectorId}
            onChange={(e) => setConnectorId(e.target.value)}
          />
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={!connectorId.trim() || !selectedKey}
            onClick={() => void createDevice()}
          >
            {t("createDevice")}
          </button>
          {selectedKey ? (
            <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>
              {t("selected")}: {selectedKey}
              {selectedVersion ? `@${selectedVersion}` : ""}
            </p>
          ) : null}
        </div>
      </section>

      <section className={`${CARD_CONTAINER_CLASS} overflow-x-auto p-2`}>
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
            {rows.map((r) => (
              <tr key={`${r.key}@${r.version}`} className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS}>{r.vendor}</td>
                <td className={DATA_TABLE_TD_CLASS}>
                  {r.model}
                  <div className={`text-[11px] ${TEXT_MUTED_CLASS}`}>
                    {r.key}@{r.version}
                  </div>
                </td>
                <td className={DATA_TABLE_TD_CLASS}>{r.driver}</td>
                <td className={DATA_TABLE_TD_CLASS}>{r.status}</td>
                <td className={DATA_TABLE_TD_CLASS}>{r.category}</td>
                <td className={DATA_TABLE_TD_CLASS}>
                  <button
                    type="button"
                    className={SECONDARY_BUTTON_CLASS}
                    onClick={() => {
                      setSelectedKey(r.key);
                      setSelectedVersion(r.version);
                    }}
                  >
                    {t("select")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={`${CARD_CONTAINER_CLASS} space-y-2 p-4`}>
        <h2 className="m-0 text-[14px] font-semibold">{t("suggestions")}</h2>
        {suggestions.length === 0 ? (
          <p className={`text-[13px] ${TEXT_MUTED_CLASS}`}>{t("noSuggestions")}</p>
        ) : (
          <ul className="space-y-2">
            {suggestions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px]">
                  {s.draft.templateKey || s.draft.driver || s.id.slice(0, 8)} · {s.createdAt}
                </span>
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  onClick={() => void acceptSuggestion(s.id)}
                >
                  {t("accept")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
