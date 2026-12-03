"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";

type CodeMapRow = {
  id: string;
  deviceId: string;
  deviceCode: string;
  analyteCode: string;
  state: string;
  aliasId?: string | null;
  decimals?: number | null;
};

type AnalyteOption = { code: string; labelAz: string; labelEn: string };

export default function LisCodeMapPage() {
  const t = useTranslations("lis");
  const [rows, setRows] = useState<CodeMapRow[]>([]);
  const [analytes, setAnalytes] = useState<AnalyteOption[]>([]);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/lis-connectors");
    if (!res.ok) return;
    const data = await res.json();
    const maps: CodeMapRow[] = [];
    for (const c of data.connectors ?? []) {
      for (const d of c.devices ?? []) {
        for (const m of d.codeMaps ?? []) {
          maps.push({
            id: m.id,
            deviceId: d.id,
            deviceCode: m.deviceCode,
            analyteCode: m.analyteCode,
            state: m.state ?? "CONFIRMED",
            aliasId: m.aliasId,
            decimals: m.decimals,
          });
        }
      }
    }
    setRows(maps);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const run = async () => {
      if (q.trim().length < 2) {
        setAnalytes([]);
        return;
      }
      const res = await fetch(
        `/api/admin/diagnostic-catalog/analyte-dictionary?q=${encodeURIComponent(q)}&limit=20`,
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
  }, [q]);

  return (
    <main className="era-page">
      <h1 className="text-xl font-semibold">{t("codeMapTitle")}</h1>
      <p className="text-sm text-muted">{t("codeMapHint")}</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm" style={{ tableLayout: "fixed" }}>
          <thead>
            <tr>
              <th>{t("deviceCode")}</th>
              <th>{t("analyte")}</th>
              <th>{t("state")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.deviceCode}</td>
                <td>{row.analyteCode}</td>
                <td>{row.state}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-6">
        <label className="text-sm font-medium">{t("analyteSearch")}</label>
        <input
          className="mt-1 block w-full max-w-md border rounded px-2 py-1"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("analyteSearchPlaceholder")}
        />
        <ul className="mt-2 text-sm">
          {analytes.map((a) => (
            <li key={a.code}>
              {a.code} — {a.labelAz || a.labelEn}
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}