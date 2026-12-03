"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DATA_TABLE_VIEWPORT_CLASS,
  EraListFilterBar,
  Field,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
  useDebouncedValue,
} from "@era/satellite-kit/ui";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";

type UnsortedLead = {
  id: string;
  title: string;
  contactRef: string;
  contactPhone?: string | null;
  channel: string;
  sourceRef?: string | null;
  stage: string;
  createdAt: string;
};

type LeadOption = { id: string; title: string; contactRef: string };

export default function UnsortedPage() {
  const t = useTranslations("unsorted");
  const tc = useTranslations("common");
  const [items, setItems] = useState<UnsortedLead[]>([]);
  const [pipelineLeads, setPipelineLeads] = useState<LeadOption[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [linkTarget, setLinkTarget] = useState<Record<string, string>>({});
  const [channelFilter, setChannelFilter] = useState("");
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/unsorted");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(json, t("loadFailed"));
        return;
      }
      setItems(json.items ?? []);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("loadFailed") });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
    fetch("/api/leads")
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setPipelineLeads(
          list.map((l: LeadOption) => ({
            id: l.id,
            title: l.title,
            contactRef: l.contactRef,
          })),
        );
      })
      .catch(() => setPipelineLeads([]));
  }, [load]);

  const channelOptions = useMemo(() => {
    const set = new Map<string, string>();
    for (const item of items) {
      if (item.channel) set.set(item.channel, item.channel);
    }
    return [...set.entries()].map(([value, label]) => ({ value, label }));
  }, [items]);

  const filtered = useMemo(() => {
    const query = debouncedQ.trim().toLowerCase();
    return items.filter((lead) => {
      if (channelFilter && lead.channel !== channelFilter) return false;
      if (!query) return true;
      return (
        lead.title.toLowerCase().includes(query) ||
        lead.contactRef.toLowerCase().includes(query) ||
        (lead.contactPhone ?? "").toLowerCase().includes(query) ||
        (lead.sourceRef ?? "").toLowerCase().includes(query)
      );
    });
  }, [items, channelFilter, debouncedQ]);

  async function act(id: string, path: string, body?: object) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/unsorted/${id}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(json, tc("failed"));
        return;
      }
      if (path === "accept") showSuccess(t("accepted"));
      else if (path === "reject") showSuccess(t("rejected"));
      else showSuccess(t("linked"));
      await load();
    } finally {
      setBusyId(null);
    }
  }

  const linkOptions = useMemo(
    () =>
      pipelineLeads.map((l) => ({
        value: l.id,
        label: `${l.title} · ${l.contactRef}`,
      })),
    [pipelineLeads],
  );

  return (
    <div className="space-y-4 p-4">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Link href="/leads" className={SECONDARY_BUTTON_CLASS}>
            {t("pipeline")}
          </Link>
        }
      />

      <EraListFilterBar
        resetLabel={tc("filterReset")}
        onReset={() => {
          setQ("");
          setChannelFilter("");
        }}
      >
        <Field
          label={tc("search")}
          preset="longText"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("channel")}
          value={channelFilter}
          onChange={(v) => setChannelFilter(String(v ?? ""))}
          options={channelOptions}
          emptyLabel={tc("all")}
        />
      </EraListFilterBar>

      <div className={DATA_TABLE_VIEWPORT_CLASS}>
        {loading ? (
          <p className="p-4 text-[13px] text-[#7F8C8D]">{tc("loading")}</p>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-[15px] font-medium text-[#34495E]">{t("emptyTitle")}</p>
            <p className="mt-1 text-[13px] text-[#7F8C8D]">{t("emptyHint")}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link href="/admin/integrations" className={PRIMARY_BUTTON_CLASS}>
                {t("ctaIntegrations")}
              </Link>
              <Link href="/inbox" className={SECONDARY_BUTTON_CLASS}>
                {t("ctaInbox")}
              </Link>
            </div>
          </div>
        ) : (
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("lead")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("channel")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("date")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("actions")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((lead) => (
                <tr key={lead.id} className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <Link
                      href={`/leads/${lead.id}`}
                      className="font-medium text-[#2980B9] hover:underline"
                    >
                      {lead.title}
                    </Link>
                    <div className="text-[11px] text-[#7F8C8D]">
                      {lead.contactPhone || lead.contactRef}
                      {lead.sourceRef ? ` · ${lead.sourceRef}` : ""}
                    </div>
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <span className="rounded bg-[#EBF5FB] px-1.5 py-0.5 text-[10px] uppercase text-[#2980B9]">
                      {lead.channel}
                    </span>
                    <div className="mt-1 text-[10px] text-[#7F8C8D]">{lead.stage}</div>
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>{bakuDateTimeDisplay(lead.createdAt)}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={PRIMARY_BUTTON_CLASS}
                          disabled={busyId === lead.id}
                          onClick={() => void act(lead.id, "accept")}
                        >
                          {t("accept")}
                        </button>
                        <button
                          type="button"
                          className={SECONDARY_BUTTON_CLASS}
                          disabled={busyId === lead.id}
                          onClick={() => void act(lead.id, "reject")}
                        >
                          {t("reject")}
                        </button>
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <CatalogField
                          kind="ENTITY_REF"
                          label={t("linkTarget")}
                          value={linkTarget[lead.id] ?? ""}
                          onChange={(v) =>
                            setLinkTarget((prev) => ({
                              ...prev,
                              [lead.id]: String(v ?? ""),
                            }))
                          }
                          options={linkOptions.filter((o) => o.value !== lead.id)}
                          emptyLabel={t("linkTargetPlaceholder")}
                        />
                        <button
                          type="button"
                          className={SECONDARY_BUTTON_CLASS}
                          disabled={busyId === lead.id || !(linkTarget[lead.id] ?? "").trim()}
                          onClick={() =>
                            void act(lead.id, "link", {
                              targetLeadId: (linkTarget[lead.id] ?? "").trim(),
                            })
                          }
                        >
                          {t("link")}
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
