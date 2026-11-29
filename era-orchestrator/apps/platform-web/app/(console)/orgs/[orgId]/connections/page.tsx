"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Field,
  PRIMARY_BUTTON_CLASS,
  labelSatelliteKey,
} from "@era/satellite-kit/ui";
import { useAuth } from "@/lib/auth-context";
import { orchFetch } from "@/lib/orch-api";
import { ENDPOINT_PRESETS, type SatelliteEndpoint } from "@/lib/org-hub-shared";
import { orgHubSatelliteLabel } from "@/lib/org-sat-label";
import { OrgTabFrame } from "@/components/orgs/org-tab-frame";
import { OrgSectionCard } from "@/components/orgs/org-section-card";
import { OrgListRow } from "@/components/orgs/org-list-row";
import { useOrgShell } from "../org-shell";

export default function OrgEndpointsPage() {
  const { orgId } = useOrgShell();
  const { token } = useAuth();
  const t = useTranslations("superAdmin.orgHub");
  const [endpoints, setEndpoints] = useState<SatelliteEndpoint[]>([]);
  const [endpointDraft, setEndpointDraft] = useState<
    Record<string, { baseUrl: string; enabled: boolean }>
  >({});
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const satLabel = useCallback(
    (key: string) => orgHubSatelliteLabel(key, t, labelSatelliteKey),
    [t],
  );

  const reload = useCallback(async () => {
    if (!token || !orgId) return;
    setLoading(true);
    try {
      const epRes = await orchFetch(`/v1/admin/orgs/${orgId}/satellite-endpoints`, { token });
      if (epRes.ok) {
        const eps = (await epRes.json()) as SatelliteEndpoint[];
        setEndpoints(eps);
        const draft: Record<string, { baseUrl: string; enabled: boolean }> = {};
        for (const key of ENDPOINT_PRESETS) {
          const row = eps.find((e) => e.satelliteKey === key);
          draft[key] = { baseUrl: row?.baseUrl ?? "", enabled: row?.enabled ?? false };
        }
        setEndpointDraft(draft);
      }
    } finally {
      setLoading(false);
    }
  }, [token, orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function syncSatelliteBindings() {
    if (!token || !orgId) return;
    setSyncing(true);
    setMessage("");
    try {
      const res = await orchFetch(`/v1/admin/orgs/${orgId}/sync-satellite-bindings`, {
        token,
        method: "POST",
      });
      if (!res.ok) {
        setMessage(t("syncFailed", { status: res.status }));
        return;
      }
      const body = (await res.json()) as {
        results?: Array<{ satelliteKey: string; ok: boolean; error?: string }>;
      };
      const results = body.results ?? [];
      const ok = results.filter((r) => r.ok).length;
      const fail = results.filter((r) => !r.ok);
      if (results.length === 0) {
        setMessage(t("syncEmpty"));
        return;
      }
      if (fail.length === 0) {
        setMessage(t("syncOk", { count: ok }));
        return;
      }
      setMessage(
        t("syncPartial", {
          ok,
          total: results.length,
          failed: fail
            .map((f) => `${f.satelliteKey}${f.error ? ` (${f.error.slice(0, 80)})` : ""}`)
            .join("; "),
        }),
      );
    } finally {
      setSyncing(false);
    }
  }

  async function saveEndpoint(key: string) {
    if (!token) return;
    const row = endpointDraft[key];
    if (!row?.baseUrl.trim()) return;
    setMessage("");
    const res = await orchFetch(`/v1/admin/orgs/${orgId}/satellite-endpoints/${key}`, {
      token,
      method: "PUT",
      body: JSON.stringify({
        satelliteKey: key,
        baseUrl: row.baseUrl.trim(),
        enabled: row.enabled,
      }),
    });
    if (!res.ok) {
      setMessage(t("endpointSaveFailed", { key, status: res.status }));
      return;
    }
    setMessage(t("endpointSaved", { key: satLabel(key) }));
    await reload();
  }

  return (
    <OrgTabFrame
      title={t("endpointsTitle")}
      subtitle={t("endpointsHint")}
      loading={loading}
      loadingLabel={t("loading")}
      message={message || null}
      actions={
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={syncing || !token}
          onClick={() => void syncSatelliteBindings()}
        >
          {syncing ? t("syncing") : t("syncBindings")}
        </button>
      }
    >
      <OrgSectionCard
        title={t("endpointsListTitle")}
        hint={
          endpoints.length > 0
            ? t("endpointsRegistered", { count: endpoints.length })
            : t("endpointsEmptyHint")
        }
      >
        <ul className="space-y-2">
          {ENDPOINT_PRESETS.map((key) => {
            const enabled = endpointDraft[key]?.enabled ?? false;
            const url = endpointDraft[key]?.baseUrl ?? "";
            return (
              <OrgListRow
                key={key}
                title={satLabel(key)}
                code={key}
                badges={
                  enabled ? (
                    <span className="rounded-full bg-[#E8F8F0] px-2 py-0.5 text-[11px] font-medium text-[#1E8449]">
                      {t("enabled")}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#F4F6F7] px-2 py-0.5 text-[11px] text-[#7F8C8D]">
                      {t("endpointInactive")}
                    </span>
                  )
                }
                controls={
                  <div className="flex flex-wrap items-end gap-3">
                    <Field
                      preset="longText"
                      label={t("endpointUrlLabel")}
                      value={url}
                      onChange={(e) =>
                        setEndpointDraft((prev) => ({
                          ...prev,
                          [key]: {
                            ...prev[key],
                            baseUrl: e.target.value,
                            enabled: prev[key]?.enabled ?? true,
                          },
                        }))
                      }
                    />
                    <label className="mb-1 flex items-center gap-1.5 text-xs text-[#5D6D7E]">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) =>
                          setEndpointDraft((prev) => ({
                            ...prev,
                            [key]: {
                              baseUrl: prev[key]?.baseUrl ?? "",
                              enabled: e.target.checked,
                            },
                          }))
                        }
                      />
                      {t("enabled")}
                    </label>
                  </div>
                }
                actions={[
                  {
                    label: t("save"),
                    tone: "ghost",
                    onClick: () => void saveEndpoint(key),
                  },
                ]}
              />
            );
          })}
        </ul>
      </OrgSectionCard>
    </OrgTabFrame>
  );
}
