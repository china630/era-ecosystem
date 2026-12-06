"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  EraListWorkspace,
  Field,
  FieldTextarea,
  FORM_STACK_CLASS,
  LIST_PAGE_SHELL_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { DEFAULT_TSPL_LABEL_BODY, buildPdfLabelSvg } from "@/domain/lis/lis-label-template";
import { bakuDateDisplay } from "@/lib/baku-day";

type TemplateRow = {
  id: string;
  name: string;
  language: string;
  widthMm: number;
  heightMm: number;
  isDefault: boolean;
};

const PREVIEW_LABEL_CODE = "123456";

function emptyForm() {
  return {
    name: "",
    language: "TSPL",
    widthMm: 50,
    heightMm: 25,
    body: DEFAULT_TSPL_LABEL_BODY,
  };
}

export default function LisLabelTemplatesAdminPage() {
  const t = useTranslations("lisLabelTemplates");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());

  const languageOptions = [
    { value: "TSPL", label: "TSPL" },
    { value: "PDF", label: "PDF" },
  ];

  const previewSvg = useMemo(() => {
    const widthMm = Number(form.widthMm) > 0 ? Number(form.widthMm) : 50;
    const heightMm = Number(form.heightMm) > 0 ? Number(form.heightMm) : 25;
    const svg = buildPdfLabelSvg(
      {
        barcode: PREVIEW_LABEL_CODE,
        labelCode: PREVIEW_LABEL_CODE,
        patientShort: t("previewSamplePatient"),
        birthYear: "1985",
        containerLabel: t("previewSampleContainer"),
        collectedAt: bakuDateDisplay(new Date().toISOString()),
        copies: 1,
      },
      widthMm,
      heightMm,
    );
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }, [form.heightMm, form.widthMm, t]);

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

  function openCreate() {
    setForm(emptyForm());
    setCreateOpen(true);
  }

  async function createTemplate() {
    if (!form.name.trim()) {
      showApiError({ error: t("nameRequired") });
      return;
    }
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
    setCreateOpen(false);
    setForm(emptyForm());
    await load();
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden />
            {t("create")}
          </button>
        }
      />

      <EraListWorkspace
        table={
          <div className={CARD_CONTAINER_CLASS}>
            <table className={DATA_TABLE_CLASS}>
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
                    <td className={DATA_TABLE_TD_CLASS}>
                      {row.isDefault ? (
                        <span className="inline-flex rounded-md bg-emerald-500/10 px-2 py-0.5 text-[12px] text-emerald-800">
                          ✓
                        </span>
                      ) : (
                        <span className={TEXT_MUTED_CLASS}>—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td colSpan={4} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                      {t("empty")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        }
      />

      <ModalShell
        open={createOpen}
        title={t("create")}
        onClose={() => {
          setCreateOpen(false);
          setForm(emptyForm());
        }}
      >
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(12rem,16rem)]">
          <div className={FORM_STACK_CLASS}>
            <Field
              label={t("name")}
              preset="shortText"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("language")}
              value={form.language}
              options={languageOptions}
              onChange={(v) => setForm({ ...form, language: String(v ?? "TSPL") })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label={t("widthMm")}
                preset="shortText"
                value={String(form.widthMm)}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setForm({ ...form, widthMm: Number.isFinite(n) && n > 0 ? n : form.widthMm });
                }}
              />
              <Field
                label={t("heightMm")}
                preset="shortText"
                value={String(form.heightMm)}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setForm({ ...form, heightMm: Number.isFinite(n) && n > 0 ? n : form.heightMm });
                }}
              />
            </div>
            <FieldTextarea
              label={t("body")}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              rows={10}
            />
          </div>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-[#2C3E50]">{t("preview")}</p>
            <div
              className="inline-block rounded-md border border-[#D5DADF] bg-white p-2 shadow-sm"
              style={{ width: `${Math.min(form.widthMm, 80) * 3}px` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG preview */}
              <img
                src={previewSvg}
                alt={t("preview")}
                className="h-auto w-full"
                width={form.widthMm * 3}
                height={form.heightMm * 3}
              />
            </div>
            <p className={`mt-2 text-[11px] ${TEXT_MUTED_CLASS}`}>
              {form.widthMm}×{form.heightMm} mm · Code128 {PREVIEW_LABEL_CODE}
            </p>
          </div>
        </div>
        <ModalFooter
          onCancel={() => {
            setCreateOpen(false);
            setForm(emptyForm());
          }}
          onSubmit={() => void createTemplate()}
          submitLabel={t("create")}
          cancelLabel={tc("cancel")}
        />
      </ModalShell>
    </div>
  );
}