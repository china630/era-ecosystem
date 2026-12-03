"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiFetch } from "../../lib/api-client";
import { parsePaginatedList } from "../../lib/paginated-list";
import { useRequireAuth } from "../../lib/use-require-auth";
import { useSubscription } from "../../lib/subscription-context";
import { PageHeader } from "../../components/layout/page-header";
import { EmptyState } from "../../components/empty-state";
import { FinanceEmptyTableRow } from "../../components/finance-empty-table-row";
import { ListPaginationFooter } from "../../components/list-pagination-footer";
import {
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DATA_TABLE_VIEWPORT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "../../lib/design-system";

type ContractRow = {
  id: string;
  number: string;
  type: string;
  status: string;
  currency: string;
  amountLimit?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  counterparty?: { id: string; nameCipher?: string | null };
  _count?: { commitments: number; lines: number };
};

function hasContractsModule(activeModules: string[], tier: string): boolean {
  if (tier === "TIER_3") return true;
  return activeModules.includes("contract_management_pro");
}

export default function ContractsPage() {
  const { t } = useTranslation();
  const { token, ready } = useRequireAuth();
  const { ready: subReady, effectiveSnapshot: snapshot } = useSubscription();
  const tier = snapshot?.tier ? String(snapshot.tier).toUpperCase() : "";
  const moduleLocked =
    subReady &&
    snapshot &&
    !hasContractsModule(snapshot.activeModules ?? [], tier);

  const [rows, setRows] = useState<ContractRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token || moduleLocked) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErr(null);
    const qs = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    const res = await apiFetch(`/api/contracts?${qs.toString()}`);
    if (!res.ok) {
      setErr(`Failed to load contracts (${res.status})`);
      setRows([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    const parsed = parsePaginatedList<ContractRow>(await res.json());
    setRows(parsed.items);
    setTotal(parsed.total);
    setLoading(false);
  }, [token, moduleLocked, page, pageSize]);

  useEffect(() => {
    if (!ready || !token || moduleLocked) return;
    void load();
  }, [load, ready, token, moduleLocked]);

  if (!ready) return null;
  if (!token) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("contractsPage.title")}
        subtitle={t("contractsPage.subtitle")}
        actions={
          <Link href={`${(process.env.NEXT_PUBLIC_ORCH_WEB_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "")}/settings/subscription`} className={SECONDARY_BUTTON_CLASS}>
            {t("contractsPage.subscription")}
          </Link>
        }
      />

      {moduleLocked ? (
        <EmptyState
          title={t("contractsPage.paywallTitle")}
          description={t("contractsPage.paywallBody")}
          action={
            <Link href={`${(process.env.NEXT_PUBLIC_ORCH_WEB_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "")}/settings/subscription`} className={PRIMARY_BUTTON_CLASS}>
              {t("contractsPage.manageSubscription")}
            </Link>
          }
        />
      ) : (
        <>
          {err ? <p className="text-sm text-red-600">{err}</p> : null}
          {loading ? <p className="text-gray-600">{t("common.loading")}</p> : null}

          {!loading && (
            <>
              <div className={DATA_TABLE_VIEWPORT_CLASS}>
                <table className={`${DATA_TABLE_CLASS} min-w-full`}>
                  <thead>
                    <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.number")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.type")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.status")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.counterparty")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.limit")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <FinanceEmptyTableRow colSpan={5} message={t("common.noRows")} />
                    ) : (
                      rows.map((row) => (
                        <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                          <td className={DATA_TABLE_TD_CLASS}>
                            <Link href={`/contracts/${row.id}`} className="text-blue-700 hover:underline">
                              {row.number}
                            </Link>
                          </td>
                          <td className={DATA_TABLE_TD_CLASS}>{row.type}</td>
                          <td className={DATA_TABLE_TD_CLASS}>{row.status}</td>
                          <td className={DATA_TABLE_TD_CLASS}>
                            {row.counterparty?.nameCipher?.trim() || row.counterparty?.id || "—"}
                          </td>
                          <td className={DATA_TABLE_TD_CLASS}>
                            {row.amountLimit != null
                              ? `${row.amountLimit} ${row.currency}`
                              : "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <ListPaginationFooter
                page={page}
                pageSize={pageSize}
                total={total}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
