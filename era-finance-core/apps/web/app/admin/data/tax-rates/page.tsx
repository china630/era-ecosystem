"use client";

import { useCallback, useEffect, useState } from "react";
import { bakuDateDisplay } from "@era/satellite-kit/time";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PageHeader } from "../../../../components/layout/page-header";
import { SuperAdminDataTable } from "../../../../components/admin/data-table";
import { apiFetch } from "../../../../lib/api-client";
import { useAuth } from "../../../../lib/auth-context";
import {
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TH_RIGHT_CLASS,
  DATA_TABLE_TR_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "../../../../lib/design-system";

type Row = {
  id: string;
  code: string;
  kind: string;
  percent: unknown;
  effectiveFrom: string;
  nameAz: string;
  isActive: boolean;
  usageTotal?: number;
};

/** Hub-owned catalog — read-only local cache snapshot. */
export default function DataHubTaxRatesPage() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const res = await apiFetch("/api/admin/tax-rates");
    if (!res.ok) {
      toast.error(await res.text());
      setRows([]);
    } else {
      const data = (await res.json()) as Row[];
      setRows(data.map((r) => ({ ...r, usageTotal: r.usageTotal ?? 0 })));
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("superAdmin.dataHubTaxRates")}
        subtitle={t("superAdmin.dataHubReadOnly")}
      />
      <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void load()}>
        {t("superAdminTranslations.refresh")}
      </button>
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">{t("common.loading")}</p>
      ) : (
        <SuperAdminDataTable>
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.code")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.kind")}</th>
              <th className={DATA_TABLE_TH_RIGHT_CLASS}>%</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.from")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>AZ</th>
              <th className={DATA_TABLE_TH_RIGHT_CLASS}>{t("common.usage")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("common.active")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS}>{r.code}</td>
                <td className={DATA_TABLE_TD_CLASS}>{r.kind}</td>
                <td className={`${DATA_TABLE_TD_CLASS} text-right`}>{String(r.percent)}</td>
                <td className={DATA_TABLE_TD_CLASS}>{bakuDateDisplay(String(r.effectiveFrom).slice(0, 10))}</td>
                <td className={DATA_TABLE_TD_CLASS}>{r.nameAz}</td>
                <td className={`${DATA_TABLE_TD_CLASS} text-right`}>{r.usageTotal ?? 0}</td>
                <td className={DATA_TABLE_TD_CLASS}>
                  {r.isActive ? t("common.yes") : t("common.no")}
                </td>
              </tr>
            ))}
          </tbody>
        </SuperAdminDataTable>
      )}
    </div>
  );
}
