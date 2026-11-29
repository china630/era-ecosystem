"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  CatalogField,
  Field,
  GHOST_BUTTON_CLASS,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  useDebouncedValue,
} from "@era/satellite-kit/ui";
import { useAuth } from "@/lib/auth-context";
import { orchFetch } from "@/lib/orch-api";
import { cpAdminFetch } from "@/lib/cp-admin-fetch";
import type { DepartmentRow, OperatingMode } from "@/lib/org-hub-shared";
import { OrgTabFrame } from "@/components/orgs/org-tab-frame";
import { OrgSectionCard } from "@/components/orgs/org-section-card";
import { OrgListRow } from "@/components/orgs/org-list-row";
import { useOrgShell } from "../org-shell";

type OrgSearchHit = {
  id: string;
  name: string;
  publicOrgNumber: number;
};

export default function OrgStructurePage() {
  const { orgId, mode: shellMode, reloadHeader, setFlash } = useOrgShell();
  const { token } = useAuth();
  const router = useRouter();
  const t = useTranslations("superAdmin.orgHub");
  const [mode, setMode] = useState<OperatingMode | null>(shellMode);
  const [draftMode, setDraftMode] = useState<"STANDALONE" | "DEPARTMENT">(
    shellMode?.mode === "DEPARTMENT" ? "DEPARTMENT" : "STANDALONE",
  );
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [deptName, setDeptName] = useState("");
  const [deptOpen, setDeptOpen] = useState(false);
  const [parentQuery, setParentQuery] = useState("");
  const debouncedParentQ = useDebouncedValue(parentQuery, 300);
  const [parentHits, setParentHits] = useState<OrgSearchHit[]>([]);
  const [parentOrgId, setParentOrgId] = useState("");
  const [parentLabel, setParentLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const reload = useCallback(async () => {
    if (!token || !orgId) return;
    setLoading(true);
    try {
      const [modeRes, deptRes] = await Promise.all([
        orchFetch(`/v1/admin/orgs/${orgId}/operating-mode`, { token }),
        orchFetch(`/v1/admin/orgs/${orgId}/departments`, { token }),
      ]);
      if (modeRes.ok) {
        const next = (await modeRes.json()) as OperatingMode;
        setMode(next);
        setDraftMode(next.mode === "DEPARTMENT" ? "DEPARTMENT" : "STANDALONE");
        if (next.parentOrgId) {
          setParentOrgId(next.parentOrgId);
          setParentLabel(next.parentOrgId);
          const parentRes = await cpAdminFetch(
            `organizations?${new URLSearchParams({
              q: next.parentOrgId,
              page: "1",
              pageSize: "5",
            })}`,
          );
          if (parentRes.ok) {
            const data = (await parentRes.json()) as { items?: OrgSearchHit[] };
            const hit = (data.items ?? []).find((h) => h.id === next.parentOrgId);
            if (hit) setParentLabel(`${hit.name} · ${hit.publicOrgNumber}`);
          }
        } else {
          setParentOrgId("");
          setParentLabel("");
        }
      }
      if (deptRes.ok) setDepartments((await deptRes.json()) as DepartmentRow[]);
    } finally {
      setLoading(false);
    }
  }, [token, orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!shellMode) return;
    setMode(shellMode);
    setDraftMode(shellMode.mode === "DEPARTMENT" ? "DEPARTMENT" : "STANDALONE");
  }, [shellMode]);

  useEffect(() => {
    const q = debouncedParentQ.trim();
    if (q.length < 2) {
      setParentHits([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await cpAdminFetch(
        `organizations?${new URLSearchParams({ q, page: "1", pageSize: "10" })}`,
      );
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { items?: OrgSearchHit[] };
      if (!cancelled) setParentHits(data.items ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [debouncedParentQ]);

  async function saveOperatingMode() {
    if (!token) return;
    setMessage("");
    const body =
      draftMode === "DEPARTMENT"
        ? {
            mode: "DEPARTMENT",
            parentOrgId: parentOrgId.trim() || mode?.parentOrgId,
            fiscalRouting: "PARENT",
            revenueRouting: "PARENT",
          }
        : { mode: "STANDALONE" };
    const res = await orchFetch(`/v1/admin/orgs/${orgId}/operating-mode`, {
      token,
      method: "PUT",
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      setMessage(t("operatingModeSaveFailed", { status: res.status }));
      return;
    }
    setMode((await res.json()) as OperatingMode);
    setMessage(t("operatingModeSaved"));
    await reload();
    await reloadHeader();
  }

  async function createDepartment() {
    if (!token || !deptName.trim()) return;
    setMessage("");
    const res = await orchFetch(`/v1/admin/orgs/${orgId}/departments`, {
      token,
      method: "POST",
      body: JSON.stringify({ name: deptName.trim() }),
    });
    if (!res.ok) {
      setMessage(t("createDepartmentFailed", { status: res.status }));
      return;
    }
    setDeptName("");
    setDeptOpen(false);
    setMessage(t("departmentCreated"));
    await reload();
  }

  async function detachDepartment() {
    if (!token) return;
    if (!window.confirm(t("detachConfirm"))) return;
    setMessage("");
    const res = await orchFetch(`/v1/admin/orgs/${orgId}/operating-mode/detach`, {
      token,
      method: "POST",
    });
    if (!res.ok) {
      setMessage(t("detachFailed", { status: res.status }));
      return;
    }
    setMode((await res.json()) as OperatingMode);
    setDraftMode("STANDALONE");
    setParentOrgId("");
    setParentLabel("");
    setMessage(t("detached"));
    await reload();
    await reloadHeader();
  }

  function copyUuid(id: string) {
    void navigator.clipboard.writeText(id);
    setFlash(t("copied", { id }));
  }

  return (
    <OrgTabFrame
      title={t("structurePageTitle")}
      subtitle={t("structurePageHint")}
      loading={loading}
      loadingLabel={t("loading")}
      message={message || null}
    >
      <OrgSectionCard title={t("operatingModeTitle")} hint={t("operatingModeHint")}>
        {mode ? (
          <p className="text-sm text-[#5D6D7E]">
            {t("operatingModeCurrent", {
              mode: mode.mode === "DEPARTMENT" ? t("setDepartment") : t("setStandalone"),
              parent: mode.parentOrgId ? ` · ${parentLabel || mode.parentOrgId}` : "",
              fiscal:
                mode.fiscalRouting === "PARENT" ? t("routingParent") : t("routingOwn"),
              revenue:
                mode.revenueRouting === "PARENT" ? t("routingParent") : t("routingOwn"),
            })}
          </p>
        ) : null}
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("operatingModeTitle")}
          value={draftMode}
          onChange={(next) => setDraftMode(next === "DEPARTMENT" ? "DEPARTMENT" : "STANDALONE")}
          options={[
            { value: "STANDALONE", label: t("setStandalone") },
            { value: "DEPARTMENT", label: t("setDepartment") },
          ]}
        />
        {draftMode === "DEPARTMENT" ? (
          <div className="space-y-2">
            {parentOrgId ? (
              <p className="text-sm text-[#34495E]">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#95A5A6]">
                  {t("parentOrgLabel")}
                </span>
                <br />
                {parentLabel || parentOrgId}
                <button
                  type="button"
                  className="ml-2 text-xs text-[#2980B9]"
                  onClick={() => {
                    setParentOrgId("");
                    setParentLabel("");
                    setParentQuery("");
                  }}
                >
                  {t("clearParent")}
                </button>
              </p>
            ) : (
              <>
                <Field
                  preset="longText"
                  label={t("parentOrgLabel")}
                  value={parentQuery}
                  onChange={(e) => setParentQuery(e.target.value)}
                  placeholder={t("parentOrgSearchPlaceholder")}
                />
                {parentHits.length > 0 ? (
                  <ul className="max-w-md divide-y divide-[#ECF0F1] rounded border border-[#ECF0F1] text-sm">
                    {parentHits
                      .filter((h) => h.id !== orgId)
                      .map((h) => (
                        <li key={h.id}>
                          <button
                            type="button"
                            className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-[#F8FAFC]"
                            onClick={() => {
                              setParentOrgId(h.id);
                              setParentLabel(`${h.name} · ${h.publicOrgNumber}`);
                              setParentQuery("");
                              setParentHits([]);
                            }}
                          >
                            <span>{h.name}</span>
                            <span className="font-mono text-xs text-[#2980B9]">{h.publicOrgNumber}</span>
                          </button>
                        </li>
                      ))}
                  </ul>
                ) : null}
              </>
            )}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={draftMode === "DEPARTMENT" && !parentOrgId}
            onClick={() => void saveOperatingMode()}
          >
            {t("save")}
          </button>
          {mode?.mode === "DEPARTMENT" ? (
            <button type="button" className={GHOST_BUTTON_CLASS} onClick={() => void detachDepartment()}>
              {t("detach")}
            </button>
          ) : null}
        </div>
      </OrgSectionCard>

      <OrgSectionCard
        title={t("departmentsTitle")}
        hint={t("departmentsHint")}
        actions={
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => setDeptOpen(true)}>
            {t("createDepartment")}
          </button>
        }
      >
        <ul className="space-y-2">
          {departments.map((d) => (
            <OrgListRow
              key={d.id}
              title={d.name}
              code={`ERA ${d.publicOrgNumber}`}
              actions={[
                {
                  label: t("openDepartment"),
                  tone: "secondary",
                  onClick: () => router.push(`/orgs/${d.id}`),
                },
                {
                  label: t("copy"),
                  tone: "ghost",
                  onClick: () => copyUuid(d.id),
                },
              ]}
            />
          ))}
          {departments.length === 0 ? (
            <li className="text-sm text-[#7F8C8D]">{t("noDepartments")}</li>
          ) : null}
        </ul>
      </OrgSectionCard>

      <ModalShell open={deptOpen} onClose={() => setDeptOpen(false)} title={t("createDepartment")}>
        <div className="space-y-3 p-1">
          <Field
            preset="shortText"
            label={t("departmentNameLabel")}
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
          />
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void createDepartment()}>
            {t("save")}
          </button>
        </div>
      </ModalShell>
    </OrgTabFrame>
  );
}
