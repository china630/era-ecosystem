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
  FieldSelect,
  FieldTextarea,
  FORM_STACK_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { DEFAULT_TSPL_LABEL_BODY } from "@/domain/lis/lis-label-template";

type TemplateRow = {
  id: string;
  name: string;
  language: string;
  widthMm: number;
  heightMm: number;
  isDefault: boolean;
};

export default function LisLabelTemplatesAdminPage() {
  const t = useTranslations("lisLabelTemplates");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [form, setForm] = useState({
    name: "",
    language: "TSPL",
    widthMm: 50,
    heightMm: 25,
    body: DEFAULT_TSPL_LABEL_BODY,
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/lis-label-templates");
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { templates: TemplateRow[] };
    setRows(data.templates);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createTemplate() {
    const res = await fetch("/api/admin/lis-label-templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, isDefault: rows.length === 0 }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    setForm((f) => ({ ...f, name: "" }));
    await load();
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <section className={CARD_CONTAINER_CLASS}>
        <div className={FORM_STACK_CLASS}>
          <Field
            label={t("name")}
            preset="shortText"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <FieldSelect
            label={t("language")}
            preset="select"
            value={form.language}
            onChange={(e) => setForm({ ...form, language: e.target.value })}
          >
            <option value="TSPL">TSPL</option>
            <option value="PDF">PDF</option>
          </FieldSelect>
          <FieldTextarea
            label={t("body")}
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            rows={10}
          />
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void createTemplate()}>
            {t("create")}
          </button>
        </div>
      </section>
      <section className={DATA_TABLE_CLASS}>
        <table className="w-full text-sm">
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("name")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("language")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("size")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("default")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS}>{row.name}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.language}</td>
                <td className={DATA_TABLE_TD_CLASS}>
                  {row.widthMm}×{row.heightMm} mm
                </td>
                <td className={DATA_TABLE_TD_CLASS}>{row.isDefault ? "✓" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}