"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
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
  FieldRow,
  FORM_STACK_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
  useDebouncedValue,
} from "@era/satellite-kit/ui";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";

const visitFormId = "log-visit-form";

type LeadOption = { id: string; title: string; contactRef: string };

type Visit = {
  id: string;
  notes?: string | null;
  addressLabel?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  visitedAt: string;
  lead: { id: string; title: string; contactRef: string };
};

export default function VisitsPage() {
  const t = useTranslations("visits");
  const tc = useTranslations("common");
  const tNav = useTranslations("nav");
  const [visits, setVisits] = useState<Visit[]>([]);
  const [leads, setLeads] = useState<LeadOption[]>([]);
  const [leadFilter, setLeadFilter] = useState("");
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [leadId, setLeadId] = useState("");
  const [notes, setNotes] = useState("");
  const [addressLabel, setAddressLabel] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadVisits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/visits");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("loadFailed"));
        return;
      }
      setVisits(Array.isArray(data) ? data : []);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("loadFailed") });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadVisits();
    fetch("/api/leads")
      .then((res) => res.json())
      .then((data) => setLeads(Array.isArray(data) ? data : []))
      .catch(() => setLeads([]));
  }, [loadVisits]);

  const filtered = useMemo(() => {
    const query = debouncedQ.trim().toLowerCase();
    return visits.filter((visit) => {
      if (leadFilter && visit.lead.id !== leadFilter) return false;
      if (!query) return true;
      return (
        visit.lead.title.toLowerCase().includes(query) ||
        visit.lead.contactRef.toLowerCase().includes(query) ||
        (visit.addressLabel ?? "").toLowerCase().includes(query) ||
        (visit.notes ?? "").toLowerCase().includes(query)
      );
    });
  }, [visits, leadFilter, debouncedQ]);

  async function logVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!leadId) {
      showApiError({ error: t("selectLeadError") });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          notes: notes || undefined,
          addressLabel: addressLabel || undefined,
          latitude: latitude ? Number(latitude) : undefined,
          longitude: longitude ? Number(longitude) : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("logFailed"));
        return;
      }
      setNotes("");
      setAddressLabel("");
      setLatitude("");
      setLongitude("");
      setLeadId("");
      showSuccess(t("logged", { title: data.lead?.title ?? leadId }));
      setModalOpen(false);
      await loadVisits();
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("logFailed") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 p-4">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => setModalOpen(true)}>
              {t("logVisit")}
            </button>
            <Link href="/leads" className={SECONDARY_BUTTON_CLASS}>
              {t("pipeline")}
            </Link>
            <Link href="/" className={SECONDARY_BUTTON_CLASS}>
              {tNav("home")}
            </Link>
          </div>
        }
      />

      <EraListFilterBar
        resetLabel={tc("filterReset")}
        onReset={() => {
          setQ("");
          setLeadFilter("");
        }}
      >
        <Field
          label={tc("search")}
          preset="longText"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <CatalogField
          kind="ENTITY_REF"
          label={t("lead")}
          value={leadFilter}
          onChange={(v) => setLeadFilter(String(v ?? ""))}
          options={leads.map((lead) => ({
            value: lead.id,
            label: `${lead.title} · ${lead.contactRef}`,
          }))}
          emptyLabel={t("allLeads")}
        />
      </EraListFilterBar>

      <div className={DATA_TABLE_VIEWPORT_CLASS}>
        {loading ? (
          <p className="p-4 text-[13px] text-[#7F8C8D]">{tc("loading")}</p>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-[15px] font-medium text-[#34495E]">{t("emptyTitle")}</p>
            <p className="mt-1 text-[13px] text-[#7F8C8D]">{t("emptyHint")}</p>
            <button
              type="button"
              className={`${PRIMARY_BUTTON_CLASS} mt-4`}
              onClick={() => setModalOpen(true)}
            >
              {t("logVisit")}
            </button>
          </div>
        ) : (
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("lead")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("date")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("address")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("notes")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((visit) => (
                <tr key={visit.id} className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <Link href={`/leads/${visit.lead.id}`} className="text-[#2980B9] hover:underline">
                      {visit.lead.title}
                    </Link>
                    <div className="text-[11px] text-[#7F8C8D]">{visit.lead.contactRef}</div>
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>{bakuDateTimeDisplay(visit.visitedAt)}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    {visit.addressLabel ?? tc("dash")}
                    {visit.latitude != null && visit.longitude != null ? (
                      <div className="text-[11px] text-[#7F8C8D]">
                        {Number(visit.latitude).toFixed(4)}, {Number(visit.longitude).toFixed(4)}
                      </div>
                    ) : null}
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>{visit.notes ?? tc("dash")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ModalShell
        open={modalOpen}
        title={t("logVisit")}
        onClose={() => setModalOpen(false)}
        closeLabel={tc("close")}
        footer={
          <ModalFooter
            formId={visitFormId}
            onCancel={() => setModalOpen(false)}
            busy={busy}
            submitLabel={t("logVisit")}
            cancelLabel={tc("cancel")}
          />
        }
      >
        <form id={visitFormId} onSubmit={(e) => void logVisit(e)} className={FORM_STACK_CLASS}>
          <CatalogField
            kind="ENTITY_REF"
            label={t("lead")}
            value={leadId}
            onChange={(v) => setLeadId(String(v ?? ""))}
            options={leads.map((lead) => ({
              value: lead.id,
              label: `${lead.title} · ${lead.contactRef}`,
            }))}
            emptyLabel={t("selectLead")}
            required
          />
          <Field
            label={t("address")}
            preset="longText"
            value={addressLabel}
            onChange={(e) => setAddressLabel(e.target.value)}
            placeholder={t("addressPlaceholder")}
          />
          <FieldRow cols={2}>
            <Field
              label={t("latitude")}
              preset="shortText"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder={t("latPlaceholder")}
            />
            <Field
              label={t("longitude")}
              preset="shortText"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder={t("lngPlaceholder")}
            />
          </FieldRow>
          <Field
            label={t("notes")}
            preset="longText"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t("notesPlaceholder")}
          />
        </form>
      </ModalShell>
    </div>
  );
}
