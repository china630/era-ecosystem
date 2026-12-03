"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";
import { apiFetch } from "../../../../lib/api-client";
import { useOrgPermissions } from "../../../../lib/use-org-permissions";
import {
  CARD_CONTAINER_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "../../../../lib/design-system";
import { useRequireAuth } from "../../../../lib/use-require-auth";
import { PageHeader } from "../../../../components/layout/page-header";

type Incident = {
  id: string;
  classification: string;
  compromisedCount: number;
  nullHashCount: number;
  burstScore: number;
  blockedAt: string;
  resealedAt: string | null;
  liftedAt: string | null;
};

type BlockItem = {
  organizationId: string;
  name: string;
  mode: string;
  updatedAt: string;
  incident: Incident | null;
};

type Detail = {
  organization: { id: string; name: string };
  state: { mode: string; updatedAt: string } | null;
  incident: Incident | null;
  diagnosis: {
    total: number;
    compromisedCount: number;
    nullHashCount: number;
    classification: string;
    burstScore: number;
    byEntityType: Record<string, number>;
  };
};

export default function AdminSecurityBlocksPage() {
  const { t } = useTranslation();
  const { ready, token } = useRequireAuth();
  const perms = useOrgPermissions();
  const [items, setItems] = useState<BlockItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    if (!token || !perms.isSuperAdmin) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await apiFetch("/api/admin/security-blocks");
      if (!res.ok) {
        setErr(t("securityBlocksPage.loadError"));
        return;
      }
      const data = (await res.json()) as { items: BlockItem[] };
      setItems(data.items ?? []);
    } catch {
      setErr(t("securityBlocksPage.loadError"));
    } finally {
      setBusy(false);
    }
  }, [token, perms.isSuperAdmin, t]);

  const loadDetail = useCallback(
    async (organizationId: string) => {
      if (!token || !perms.isSuperAdmin) return;
      setBusy(true);
      setErr(null);
      try {
        const res = await apiFetch(`/api/admin/security-blocks/${organizationId}`);
        if (!res.ok) {
          setErr(t("securityBlocksPage.loadError"));
          return;
        }
        setDetail((await res.json()) as Detail);
        setSelectedId(organizationId);
      } catch {
        setErr(t("securityBlocksPage.loadError"));
      } finally {
        setBusy(false);
      }
    },
    [token, perms.isSuperAdmin, t],
  );

  useEffect(() => {
    if (!ready || !token) return;
    void loadList();
  }, [ready, token, loadList]);

  async function runAction(path: "diagnose" | "reseal" | "lift") {
    if (!selectedId) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await apiFetch(
        `/api/admin/security-blocks/${selectedId}/${path}`,
        { method: "POST" },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(
          typeof body?.message === "string"
            ? body.message
            : t("securityBlocksPage.actionError"),
        );
        return;
      }
      setMsg(
        path === "reseal"
          ? t("securityBlocksPage.resealOk")
          : path === "lift"
            ? t("securityBlocksPage.liftOk")
            : t("securityBlocksPage.diagnoseOk"),
      );
      await loadDetail(selectedId);
      await loadList();
    } catch {
      setErr(t("securityBlocksPage.actionError"));
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return null;
  if (!perms.isSuperAdmin) {
    return (
      <div className="p-6">
        <p className="text-sm text-[var(--era-muted)]">
          {t("securityBlocksPage.superAdminOnly")}
        </p>
      </div>
    );
  }

  const canLift =
    !!detail && detail.diagnosis.compromisedCount === 0;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title={t("securityBlocksPage.title")}
        subtitle={t("securityBlocksPage.subtitle")}
      />
      {err ? (
        <p className="text-sm text-[var(--era-danger)]" role="alert">
          {err}
        </p>
      ) : null}
      {msg ? (
        <p className="text-sm text-[var(--era-success)]" role="status">
          {msg}
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={CARD_CONTAINER_CLASS}>
          <h2 className="mb-3 text-sm font-semibold">
            {t("securityBlocksPage.listTitle")}
          </h2>
          {busy && items.length === 0 ? (
            <p className="text-sm text-[var(--era-muted)]">{t("common.loading")}</p>
          ) : null}
          {items.length === 0 && !busy ? (
            <p className="text-sm text-[var(--era-muted)]">
              {t("securityBlocksPage.empty")}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--era-border)]">
              {items.map((item) => (
                <li key={item.organizationId}>
                  <button
                    type="button"
                    className="flex w-full flex-col items-start gap-1 px-2 py-3 text-left hover:bg-[var(--era-surface-2)]"
                    onClick={() => void loadDetail(item.organizationId)}
                  >
                    <span className="font-medium">{item.name}</span>
                    <span className="text-xs text-[var(--era-muted)]">
                      {item.incident?.classification ?? item.mode} ·{" "}
                      {bakuDateTimeDisplay(item.updatedAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className={`${SECONDARY_BUTTON_CLASS} mt-3`}
            disabled={busy}
            onClick={() => void loadList()}
          >
            {t("securityBlocksPage.refresh")}
          </button>
        </section>

        <section className={CARD_CONTAINER_CLASS}>
          <h2 className="mb-3 text-sm font-semibold">
            {t("securityBlocksPage.detailTitle")}
          </h2>
          {!detail ? (
            <p className="text-sm text-[var(--era-muted)]">
              {t("securityBlocksPage.selectOrg")}
            </p>
          ) : (
            <div className="space-y-3 text-sm">
              <p>
                <strong>{detail.organization.name}</strong>
              </p>
              <p>
                {t("securityBlocksPage.mode")}: {detail.state?.mode ?? "—"}
              </p>
              <p>
                {t("securityBlocksPage.classification")}:{" "}
                {detail.diagnosis.classification}
              </p>
              <p>
                {t("securityBlocksPage.compromised")}:{" "}
                {detail.diagnosis.compromisedCount} / {detail.diagnosis.total}
              </p>
              <p>
                {t("securityBlocksPage.nullHash")}:{" "}
                {detail.diagnosis.nullHashCount}
              </p>
              <p>
                {t("securityBlocksPage.burstScore")}:{" "}
                {detail.diagnosis.burstScore.toFixed(2)}
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void runAction("diagnose")}
                >
                  {t("securityBlocksPage.diagnose")}
                </button>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void runAction("reseal")}
                >
                  {t("securityBlocksPage.reseal")}
                </button>
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  disabled={busy || !canLift}
                  onClick={() => void runAction("lift")}
                  title={
                    canLift ? undefined : t("securityBlocksPage.liftDisabledHint")
                  }
                >
                  {t("securityBlocksPage.lift")}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
