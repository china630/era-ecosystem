"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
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
  FORM_STACK_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
  useDebouncedValue,
} from "@era/satellite-kit/ui";

type Company = {
  id: string;
  name: string;
  taxId?: string | null;
};
type Contact = {
  id: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  companyId?: string | null;
  company?: { name: string } | null;
};

const companyFormId = "crm-company-form";
const contactFormId = "crm-contact-form";

export default function PartiesPage() {
  const t = useTranslations("parties");
  const tc = useTranslations("common");
  const [companies, setCompanies] = useState<Company[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [companyQ, setCompanyQ] = useState("");
  const [contactQ, setContactQ] = useState("");
  const debouncedCompanyQ = useDebouncedValue(companyQ, 300);
  const debouncedContactQ = useDebouncedValue(contactQ, 300);
  const [busy, setBusy] = useState(false);
  const [companyModal, setCompanyModal] = useState(false);
  const [contactModal, setContactModal] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [companyTaxId, setCompanyTaxId] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactCompanyId, setContactCompanyId] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([fetch("/api/companies"), fetch("/api/contacts")]);
      const cJson = await cRes.json().catch(() => ({}));
      const pJson = await pRes.json().catch(() => ({}));
      if (!cRes.ok || !pRes.ok) {
        showApiError(cJson.error ? cJson : pJson, t("loadFailed"));
        return;
      }
      setCompanies(cJson.items ?? []);
      setContacts(pJson.items ?? []);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("loadFailed") });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const companyOptions = useMemo(
    () =>
      companies.map((c) => ({
        value: c.id,
        label: c.taxId ? `${c.name} · ${c.taxId}` : c.name,
      })),
    [companies],
  );

  const filteredCompanies = useMemo(() => {
    const q = debouncedCompanyQ.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || (c.taxId ?? "").toLowerCase().includes(q),
    );
  }, [companies, debouncedCompanyQ]);

  const filteredContacts = useMemo(() => {
    const q = debouncedContactQ.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q) ||
        (c.company?.name ?? "").toLowerCase().includes(q),
    );
  }, [contacts, debouncedContactQ]);

  function openCompanyModal() {
    setCompanyName("");
    setCompanyTaxId("");
    setCompanyModal(true);
  }

  function openContactModal() {
    setContactName("");
    setContactPhone("");
    setContactEmail("");
    setContactCompanyId("");
    setContactModal(true);
  }

  async function createCompany(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: companyName, taxId: companyTaxId || undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(json, tc("saveFailed"));
        return;
      }
      showSuccess(t("companyCreated"));
      setCompanyModal(false);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function createContact(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: contactName,
          phone: contactPhone || undefined,
          email: contactEmail || undefined,
          companyId: contactCompanyId || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(json, tc("saveFailed"));
        return;
      }
      showSuccess(t("contactCreated"));
      setContactModal(false);
      await load();
    } finally {
      setBusy(false);
    }
  }

  const bothEmpty = !loading && companies.length === 0 && contacts.length === 0;

  return (
    <div className="space-y-4 p-4">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openCompanyModal}>
              <Plus className="mr-1 inline h-4 w-4" aria-hidden />
              {t("addCompany")}
            </button>
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openContactModal}>
              <Plus className="mr-1 inline h-4 w-4" aria-hidden />
              {t("addContact")}
            </button>
          </div>
        }
      />

      {bothEmpty ? (
        <div className="rounded border border-dashed border-[#BDC3C7] bg-[#F8F9FA] p-8 text-center">
          <p className="text-[15px] font-medium text-[#34495E]">{t("emptyTitle")}</p>
          <p className="mt-1 text-[13px] text-[#7F8C8D]">{t("emptyHint")}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openCompanyModal}>
              {t("addCompany")}
            </button>
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openContactModal}>
              {t("addContact")}
            </button>
          </div>
        </div>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-[14px] font-semibold text-[#34495E]">{t("companies")}</h2>
        <EraListFilterBar resetLabel={tc("filterReset")} onReset={() => setCompanyQ("")}>
          <Field
            label={tc("search")}
            preset="longText"
            value={companyQ}
            onChange={(e) => setCompanyQ(e.target.value)}
          />
        </EraListFilterBar>
        <div className={DATA_TABLE_VIEWPORT_CLASS}>
          {loading ? (
            <p className="p-4 text-[13px] text-[#7F8C8D]">{tc("loading")}</p>
          ) : filteredCompanies.length === 0 ? (
            <p className="p-4 text-center text-[13px] text-[#7F8C8D]">{t("emptyCompanies")}</p>
          ) : (
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("companyName")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("taxId")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredCompanies.map((c) => (
                  <tr key={c.id} className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>{c.name}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{c.taxId ? `VÖEN ${c.taxId}` : tc("dash")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-[14px] font-semibold text-[#34495E]">{t("contacts")}</h2>
        <EraListFilterBar resetLabel={tc("filterReset")} onReset={() => setContactQ("")}>
          <Field
            label={tc("search")}
            preset="longText"
            value={contactQ}
            onChange={(e) => setContactQ(e.target.value)}
          />
        </EraListFilterBar>
        <div className={DATA_TABLE_VIEWPORT_CLASS}>
          {loading ? (
            <p className="p-4 text-[13px] text-[#7F8C8D]">{tc("loading")}</p>
          ) : filteredContacts.length === 0 ? (
            <p className="p-4 text-center text-[13px] text-[#7F8C8D]">{t("emptyContacts")}</p>
          ) : (
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("fullName")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("companyLink")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("phone")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("email")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredContacts.map((c) => (
                  <tr key={c.id} className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>{c.fullName}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{c.company?.name ?? tc("dash")}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{c.phone ?? tc("dash")}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{c.email ?? tc("dash")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <ModalShell
        open={companyModal}
        title={t("addCompany")}
        onClose={() => setCompanyModal(false)}
        closeLabel={tc("close")}
        footer={
          <ModalFooter
            formId={companyFormId}
            onCancel={() => setCompanyModal(false)}
            submitLabel={busy ? tc("busy") : tc("save")}
            cancelLabel={tc("cancel")}
            submitDisabled={busy}
          />
        }
      >
        <form id={companyFormId} className={FORM_STACK_CLASS} onSubmit={(e) => void createCompany(e)}>
          <Field
            label={t("companyName")}
            preset="shortText"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            required
          />
          <Field
            label={t("taxId")}
            preset="voen"
            value={companyTaxId}
            onChange={(e) => setCompanyTaxId(e.target.value)}
          />
        </form>
      </ModalShell>

      <ModalShell
        open={contactModal}
        title={t("addContact")}
        onClose={() => setContactModal(false)}
        closeLabel={tc("close")}
        footer={
          <ModalFooter
            formId={contactFormId}
            onCancel={() => setContactModal(false)}
            submitLabel={busy ? tc("busy") : tc("save")}
            cancelLabel={tc("cancel")}
            submitDisabled={busy}
          />
        }
      >
        <form id={contactFormId} className={FORM_STACK_CLASS} onSubmit={(e) => void createContact(e)}>
          <Field
            label={t("fullName")}
            preset="shortText"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            required
          />
          <Field
            label={t("phone")}
            preset="phone"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
          />
          <Field
            label={t("email")}
            preset="shortText"
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
          />
          <CatalogField
            kind="ENTITY_REF"
            label={t("companyLink")}
            value={contactCompanyId}
            onChange={(v) => setContactCompanyId(String(v ?? ""))}
            options={companyOptions}
            emptyLabel={t("companyOptional")}
          />
        </form>
      </ModalShell>
    </div>
  );
}
