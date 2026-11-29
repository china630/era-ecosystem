"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { bakuDateKey } from "@era/satellite-kit/time";
import { DatePicker } from "@era/satellite-kit/ui";
import { useAuth } from "@/lib/auth-context";
import { orchFetch } from "@/lib/orch-api";
import { humanizeRegistryKey } from "@/lib/org-hub-shared";
import { OrgTabFrame } from "@/components/orgs/org-tab-frame";
import { OrgSectionCard } from "@/components/orgs/org-section-card";
import { OrgListRow } from "@/components/orgs/org-list-row";

type TrialTree = {
  satellites: Array<{
    satelliteKey: string;
    name: string;
    trialExpiresAt: string | null;
    trialOverridden: boolean;
  }>;
  modules: Array<{
    moduleKey: string;
    trialExpiresAt: string | null;
    trialOverridden: boolean;
  }>;
};

function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return bakuDateKey(iso);
}

function fromDateInput(value: string): string {
  return `${value}T23:59:59.999Z`;
}

export default function OrgModulesPage() {
  const params = useParams();
  const orgId = String(params.orgId ?? "");
  const { token } = useAuth();
  const t = useTranslations("superAdmin.orgLicense");
  const tCommon = useTranslations("common");
  const [tree, setTree] = useState<TrialTree | null>(null);
  const [satDates, setSatDates] = useState<Record<string, string>>({});
  const [modDates, setModDates] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!token || !orgId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await orchFetch(`/v1/admin/organizations/${orgId}/subscription-tree`, { token });
      if (!res.ok) {
        setError(t("loadFailed", { status: res.status }));
        return;
      }
      const next = (await res.json()) as TrialTree;
      setTree(next);
      const nextSat: Record<string, string> = {};
      for (const s of next.satellites) nextSat[s.satelliteKey] = toDateInput(s.trialExpiresAt);
      setSatDates(nextSat);
      const nextMod: Record<string, string> = {};
      for (const m of next.modules) nextMod[m.moduleKey] = toDateInput(m.trialExpiresAt);
      setModDates(nextMod);
    } finally {
      setLoading(false);
    }
  }, [token, orgId, t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function saveSatellite(satelliteKey: string, raw: string) {
    if (!token) return;
    setSaving(true);
    setError(null);
    setMessage("");
    try {
      const res = await orchFetch(
        `/v1/admin/organizations/${orgId}/satellites/${encodeURIComponent(satelliteKey)}/trial`,
        {
          token,
          method: "PATCH",
          body: JSON.stringify({ trialExpiresAt: raw ? fromDateInput(raw) : null }),
        },
      );
      if (!res.ok) {
        setError(t("satTrialSaveFailed", { status: res.status }));
        return;
      }
      setMessage(t("savedRow"));
      await reload();
    } finally {
      setSaving(false);
    }
  }

  async function saveModule(moduleKey: string) {
    if (!token) return;
    setSaving(true);
    setError(null);
    setMessage("");
    try {
      const raw = modDates[moduleKey] ?? "";
      const res = await orchFetch(
        `/v1/admin/organizations/${orgId}/modules/${encodeURIComponent(moduleKey)}/trial`,
        {
          token,
          method: "PATCH",
          body: JSON.stringify({ trialExpiresAt: raw ? fromDateInput(raw) : null }),
        },
      );
      if (!res.ok) {
        setError(t("modTrialSaveFailed", { status: res.status }));
        return;
      }
      setMessage(t("savedRow"));
      await reload();
    } finally {
      setSaving(false);
    }
  }

  return (
    <OrgTabFrame
      title={t("modulesPageTitle")}
      subtitle={t("modulesPageHint")}
      loading={loading}
      loadingLabel={t("loading")}
      error={error}
      message={message}
    >
      {tree ? (
        <>
          <OrgSectionCard title={t("satellitesTitle")} hint={t("satellitesHint")}>
            <ul className="space-y-2">
              {tree.satellites.length === 0 ? (
                <li className="text-sm text-[#7F8C8D]">{t("satellitesEmpty")}</li>
              ) : (
                tree.satellites.map((s) => (
                  <OrgListRow
                    key={s.satelliteKey}
                    title={s.name}
                    code={s.satelliteKey}
                    badges={
                      s.trialOverridden ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          {t("overridden")}
                        </span>
                      ) : null
                    }
                    controls={
                      <DatePicker
                        label={t("trialEnd")}
                        value={satDates[s.satelliteKey] ?? ""}
                        onChange={(iso) =>
                          setSatDates((prev) => ({ ...prev, [s.satelliteKey]: iso }))
                        }
                        placeholder={tCommon("datePlaceholder")}
                      />
                    }
                    actions={[
                      {
                        label: t("save"),
                        tone: "secondary",
                        disabled: saving,
                        onClick: () =>
                          void saveSatellite(s.satelliteKey, satDates[s.satelliteKey] ?? ""),
                      },
                      {
                        label: t("perpetual"),
                        tone: "ghost",
                        disabled: saving,
                        onClick: () => void saveSatellite(s.satelliteKey, ""),
                      },
                    ]}
                  />
                ))
              )}
            </ul>
          </OrgSectionCard>

          <OrgSectionCard title={t("modulesTitle")} hint={t("modulesHint")}>
            <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
              {tree.modules.map((m) => (
                <OrgListRow
                  key={m.moduleKey}
                  title={humanizeRegistryKey(m.moduleKey)}
                  code={m.moduleKey}
                  badges={
                    m.trialOverridden ? (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        {t("overridden")}
                      </span>
                    ) : null
                  }
                  controls={
                    <DatePicker
                      label={t("trialEnd")}
                      value={modDates[m.moduleKey] ?? ""}
                      onChange={(iso) =>
                        setModDates((prev) => ({ ...prev, [m.moduleKey]: iso }))
                      }
                      placeholder={tCommon("datePlaceholder")}
                    />
                  }
                  actions={[
                    {
                      label: t("save"),
                      tone: "secondary",
                      disabled: saving,
                      onClick: () => void saveModule(m.moduleKey),
                    },
                  ]}
                />
              ))}
              {tree.modules.length === 0 ? (
                <li className="text-sm text-[#7F8C8D]">{t("modulesEmpty")}</li>
              ) : null}
            </ul>
          </OrgSectionCard>
        </>
      ) : null}
    </OrgTabFrame>
  );
}
