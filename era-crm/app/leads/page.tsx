"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DatePicker,
  EraListFilterBar,
  Field,
  FieldRow,
  FORM_STACK_CLASS,
  ModalFooter,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  VoenLookupField,
  PageHeader,
  showApiError,
  showSuccess,
  type CatalogOption,
} from "@era/satellite-kit/ui";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";
type Agent = {
  id: string;
  fullName: string;
  login: string;
  role: { code: string };
};

type Lead = {
  id: string;
  title: string;
  contactRef: string;
  stage: string;
  stageId?: string | null;
  pipelineId?: string | null;
  channel: string;
  partyKind?: string;
  taxId?: string | null;
  companyName?: string | null;
  prospectType?: string;
  activitySector?: string | null;
  ownerId?: string | null;
  owner?: { id: string; fullName: string; login: string } | null;
  estimatedAmount?: string | number | null;
  nextContactAt?: string | null;
};

type PipelineStageCol = {
  id: string;
  name: string;
  sortOrder: number;
  kind: string;
  legacyStage?: string | null;
};

type SessionUser = {
  id: string;
  fullName: string;
  role: string;
  permissions?: string[];
  isOwner?: boolean;
  isPlatformSuperAdmin?: boolean;
};

const STAGES = ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "WON", "LOST"];
const LEADS_ASSIGN = "api:leads.assign";

const FALLBACK_CHANNEL: CatalogOption[] = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "instagram", label: "Instagram" },
  { value: "visit", label: "Visit" },
  { value: "phone", label: "Phone" },
  { value: "other", label: "Other" },
];

const FALLBACK_SECTOR: CatalogOption[] = [
  { value: "Hospitality", label: "Hospitality" },
  { value: "Healthcare", label: "Healthcare" },
  { value: "Retail", label: "Retail" },
  { value: "Wholesale", label: "Wholesale" },
  { value: "Construction", label: "Construction" },
  { value: "Logistics", label: "Logistics" },
  { value: "Finance", label: "Finance" },
  { value: "Other", label: "Other" },
];

const FALLBACK_PROSPECT: CatalogOption[] = [
  { value: "CUSTOMER", label: "Customer" },
  { value: "PARTNER", label: "Partner" },
  { value: "OTHER", label: "Other" },
];

const createLeadFormId = "crm-create-lead-form";

function formatAznAmount(value: string | number | null | undefined): string | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(n)) return null;
  return `${n.toLocaleString("en-US", { maximumFractionDigits: 0 })} AZN`;
}

function PipelineFallback() {
  const t = useTranslations("leads");
  return <p className="p-6 text-[13px]">{t("loadingPipeline")}</p>;
}

export default function LeadsPipelinePage() {
  return (
    <Suspense fallback={<PipelineFallback />}>
      <LeadsPipelineContent />
    </Suspense>
  );
}

function LeadsPipelineContent() {
  const t = useTranslations("leads");
  const tc = useTranslations("common");
  const tNav = useTranslations("nav");
  const searchParams = useSearchParams();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [session, setSession] = useState<SessionUser | null>(null);
  const [myLeadsOnly, setMyLeadsOnly] = useState(false);
  const [prospectFilter, setProspectFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [prefillNotice, setPrefillNotice] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [formTitle, setFormTitle] = useState("");
  const [formPartyKind, setFormPartyKind] = useState<"INDIVIDUAL" | "LEGAL_ENTITY">(
    "LEGAL_ENTITY",
  );
  const [formTaxId, setFormTaxId] = useState("");
  const [formCompanyName, setFormCompanyName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formProspectType, setFormProspectType] = useState<
    "CUSTOMER" | "PARTNER" | "OTHER"
  >("CUSTOMER");
  const [formSector, setFormSector] = useState("");
  const [formChannel, setFormChannel] = useState("phone");
  const [formAmount, setFormAmount] = useState("");
  const [formFin, setFormFin] = useState("");
  const [formGlobalPersonId, setFormGlobalPersonId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [channelOptions, setChannelOptions] = useState<CatalogOption[]>(FALLBACK_CHANNEL);
  const [sectorOptions, setSectorOptions] = useState<CatalogOption[]>(FALLBACK_SECTOR);
  const [prospectOptions, setProspectOptions] =
    useState<CatalogOption[]>(FALLBACK_PROSPECT);
  const [boardStages, setBoardStages] = useState<PipelineStageCol[] | null>(
    null,
  );

  const canAssign = session
    ? session.isOwner === true ||
      session.isPlatformSuperAdmin === true ||
      (session.permissions ?? []).includes(LEADS_ASSIGN)
    : false;

  async function loadLeads(mine = myLeadsOnly, prospect = prospectFilter) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (mine) params.set("mine", "true");
      if (prospect) params.set("prospectType", prospect);
      const qs = params.toString();
      const res = await fetch(`/api/leads${qs ? `?${qs}` : ""}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("loadFailed"));
        return;
      }
      setLeads(Array.isArray(data) ? data : []);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("loadFailed") });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLeads();
    fetch("/api/users")
      .then((res) => res.json())
      .then((data) => setAgents(Array.isArray(data) ? data : []))
      .catch(() => setAgents([]));
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setSession(data))
      .catch(() => setSession(null));
    fetch("/api/pipelines")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: Array<{ isDefault: boolean; stages: PipelineStageCol[] }> } | null) => {
        const items = data?.items ?? [];
        const def = items.find((p) => p.isDefault) ?? items[0];
        if (def?.stages?.length) {
          setBoardStages(
            [...def.stages].sort((a, b) => a.sortOrder - b.sortOrder),
          );
        }
      })
      .catch(() => setBoardStages(null));

    async function loadLookups() {
      try {
        const kinds = ["CHANNEL", "ACTIVITY_SECTOR", "PROSPECT_TYPE"] as const;
        const results = await Promise.all(
          kinds.map(async (kind) => {
            const res = await fetch(`/api/lookups?kind=${kind}&activeOnly=1`);
            const data = await res.json();
            return Array.isArray(data)
              ? (data as { code: string; name: string }[]).map((r) => ({
                  value: r.code,
                  label: r.name || r.code,
                }))
              : [];
          }),
        );
        if (results[0]?.length) setChannelOptions(results[0]);
        if (results[1]?.length) setSectorOptions(results[1]);
        if (results[2]?.length) setProspectOptions(results[2]);
      } catch {
        /* keep fallbacks */
      }
    }
    void loadLookups();
  }, []);

  useEffect(() => {
    const channel = searchParams.get("channel");
    const contactRef = searchParams.get("contactRef");
    if (channel && contactRef) {
      setPrefillNotice(
        t("prefill", { channel: channel ?? "", contactRef: contactRef ?? "" }),
      );
      setFormPhone(contactRef);
      setShowCreate(true);
    }
  }, [searchParams, t]);

  useEffect(() => {
    void loadLeads(myLeadsOnly, prospectFilter);
  }, [myLeadsOnly, prospectFilter]);

  async function resolveFin() {
    if (!formFin.trim() || formPartyKind !== "INDIVIDUAL") return;
    const res = await fetch("/api/mdm/person-lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fin: formFin.trim(),
        fullName: formTitle.trim() || undefined,
        phone: formPhone.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok && data.globalPersonId) {
      setFormGlobalPersonId(data.globalPersonId);
      showSuccess(t("finLinked"));
    }
  }

  async function createLead() {
    setCreating(true);
    try {
      const body: Record<string, unknown> = {
        title: formTitle.trim() || formCompanyName.trim() || formPhone.trim(),
        partyKind: formPartyKind,
        prospectType: formProspectType,
        activitySector: formSector.trim() || undefined,
        contactPhone: formPhone.trim() || undefined,
        contactEmail: formEmail.trim() || undefined,
        contactRef: formPhone.trim() || formEmail.trim() || undefined,
        channel: formChannel || (formPhone.trim() ? "phone" : "other"),
        estimatedAmount: formAmount ? Number(formAmount) : undefined,
        globalPersonId: formGlobalPersonId ?? undefined,
      };
      if (formPartyKind === "LEGAL_ENTITY") {
        body.taxId = formTaxId.trim() || undefined;
        body.companyName = formCompanyName.trim() || undefined;
      }
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Create failed");
      showSuccess(t("leadCreated", { id: data.id.slice(0, 8) }));
      setShowCreate(false);
      setFormTitle("");
      setFormTaxId("");
      setFormCompanyName("");
      setFormPhone("");
      setFormEmail("");
      setFormProspectType("CUSTOMER");
      setFormSector("");
      setFormChannel("phone");
      setFormAmount("");
      setFormFin("");
      setFormGlobalPersonId(null);
      await loadLeads(myLeadsOnly, prospectFilter);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("createFailed") });
    } finally {
      setCreating(false);
    }
  }

  async function convertLead(id: string) {
    try {
      const res = await fetch(`/api/leads/${id}/convert`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Convert failed");
      showSuccess(t("converted", { id: id.slice(0, 8) }));
      await loadLeads(myLeadsOnly, prospectFilter);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("convertFailed") });
    }
  }

  async function scheduleFollowUp(leadId: string, nextContactAt: string) {
    if (!nextContactAt) return;
    try {
      const iso = nextContactAt.includes("T")
        ? new Date(nextContactAt).toISOString()
        : new Date(`${nextContactAt}T12:00:00`).toISOString();
      const res = await fetch(`/api/leads/${leadId}/follow-up`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nextContactAt: iso }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("followUpFailed"));
        return;
      }
      showSuccess(t("followUpScheduled", { id: leadId.slice(0, 8) }));
      await loadLeads(myLeadsOnly, prospectFilter);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("followUpFailed") });
    }
  }

  async function scheduleFollowUpBusinessDays(leadId: string, days: number) {
    try {
      const res = await fetch(`/api/leads/${leadId}/follow-up`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offsetBusinessDays: days,
          fromDate: new Date().toISOString(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("followUpFailed"));
        return;
      }
      showSuccess(t("followUpScheduled", { id: leadId.slice(0, 8) }));
      await loadLeads(myLeadsOnly, prospectFilter);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("followUpFailed") });
    }
  }

  async function assignLead(id: string, ownerId: string) {
    try {
      const res = await fetch(`/api/leads/${id}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerId: ownerId || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("assignFailed"));
        return;
      }
      await loadLeads(myLeadsOnly, prospectFilter);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("assignFailed") });
    }
  }

  async function moveToPipelineStage(leadId: string, stageId: string) {
    try {
      const res = await fetch(`/api/leads/${leadId}/stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stageId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("stageFailed"));
        return;
      }
      await loadLeads(myLeadsOnly, prospectFilter);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("stageFailed") });
    }
  }

  const grouped = boardStages?.length
    ? boardStages.map((col) => ({
        key: col.id,
        label: col.name,
        items: leads.filter(
          (l) =>
            l.stageId === col.id ||
            (!l.stageId &&
              (col.legacyStage
                ? l.stage === col.legacyStage
                : false)),
        ),
        pipelineStageId: col.id,
      }))
    : STAGES.map((stage) => ({
        key: stage,
        label: stage,
        items: leads.filter((l) => l.stage === stage),
        pipelineStageId: null as string | null,
      }));

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={PRIMARY_BUTTON_CLASS}
              onClick={() => setShowCreate(true)}
            >
              {t("createLead")}
            </button>
            <Link href="/visits" className={SECONDARY_BUTTON_CLASS}>
              {t("visits")}
            </Link>
            <Link href="/inbox" className={SECONDARY_BUTTON_CLASS}>
              {t("inbox")}
            </Link>
            <Link href="/" className={SECONDARY_BUTTON_CLASS}>
              {tNav("home")}
            </Link>
          </div>
        }
      />
      <div className={`${CARD_CONTAINER_CLASS} space-y-4 p-6`}>
        <EraListFilterBar
          resetLabel={tc("filterReset")}
          onReset={() => {
            setMyLeadsOnly(false);
            setProspectFilter("");
            void loadLeads(false, "");
          }}
        >
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("myLeads")}
            value={myLeadsOnly ? "1" : ""}
            onChange={(v) => {
              const mine = String(v ?? "") === "1";
              setMyLeadsOnly(mine);
              void loadLeads(mine, prospectFilter);
            }}
            options={[
              { value: "1", label: session?.fullName ? `${t("myLeads")} (${session.fullName})` : t("myLeads") },
            ]}
            emptyLabel={tc("all")}
          />
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("prospectFilter")}
            value={prospectFilter}
            onChange={(v) => {
              const next = String(v ?? "");
              setProspectFilter(next);
              void loadLeads(myLeadsOnly, next);
            }}
            options={prospectOptions}
            emptyLabel={tc("all")}
          />
        </EraListFilterBar>

        {loading && <p className="text-[13px]">{tc("loading")}</p>}
        {prefillNotice && (
          <p className="text-[13px] text-[#2980B9]">{prefillNotice}</p>
        )}

        <ModalShell
          open={showCreate}
          title={t("createLead")}
          onClose={() => setShowCreate(false)}
          closeLabel={tc("cancel")}
          footer={
            <ModalFooter
              formId={createLeadFormId}
              onCancel={() => setShowCreate(false)}
              busy={creating}
              submitLabel={creating ? tc("loading") : tc("save")}
              cancelLabel={tc("cancel")}
            />
          }
        >
          <form
            id={createLeadFormId}
            className={`${FORM_STACK_CLASS} max-w-lg`}
            onSubmit={(e) => {
              e.preventDefault();
              void createLead();
            }}
          >
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("partyKind")}
              value={formPartyKind}
              onChange={(v) =>
                setFormPartyKind(String(v) as "INDIVIDUAL" | "LEGAL_ENTITY")
              }
              options={[
                { value: "LEGAL_ENTITY", label: t("legalEntity") },
                { value: "INDIVIDUAL", label: t("individual") },
              ]}
            />
            <Field
              label={tc("name")}
              preset="shortText"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
            />
            {formPartyKind === "LEGAL_ENTITY" && (
              <>
                <VoenLookupField
                  value={formTaxId}
                  onChange={setFormTaxId}
                  onResolved={(r) => {
                    if (r.found && r.name) setFormCompanyName(r.name);
                  }}
                  labels={{
                    voen: t("companyVoen"),
                    check: tc("check"),
                    found: t("companyFound"),
                    notFound: t("companyNotFound"),
                    invalid: t("companyVoenInvalid"),
                  }}
                />
                <Field
                  label={t("companyName")}
                  preset="shortText"
                  value={formCompanyName}
                  onChange={(e) => setFormCompanyName(e.target.value)}
                />
              </>
            )}
            <FieldRow cols={2}>
              <Field
                label={t("contactPhone")}
                preset="phone"
                value={formPhone}
                onChange={(e) => setFormPhone(e.target.value)}
              />
              <Field
                label={t("contactEmail")}
                preset="shortText"
                type="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
              />
            </FieldRow>
            {formPartyKind === "INDIVIDUAL" && (
              <div className="flex gap-2 items-end">
                <Field
                  label={t("fin")}
                  preset="fin"
                  className="flex-1"
                  value={formFin}
                  onChange={(e) => setFormFin(e.target.value)}
                />
                <button
                  type="button"
                  className="rounded border px-2 py-1 text-[12px]"
                  onClick={() => void resolveFin()}
                >
                  {t("finLookup")}
                </button>
              </div>
            )}
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("channel")}
              value={formChannel}
              onChange={(v) => setFormChannel(String(v))}
              options={channelOptions}
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("prospectType")}
              value={formProspectType}
              onChange={(v) =>
                setFormProspectType(String(v) as "CUSTOMER" | "PARTNER" | "OTHER")
              }
              options={prospectOptions}
            />
            <FieldRow cols={2}>
              <CatalogField
                kind="CLOSED_MEDIUM"
                label={t("activitySector")}
                value={formSector}
                onChange={(v) => setFormSector(String(v))}
                options={sectorOptions}
              />
              <Field
                label={t("estimatedAmount")}
                preset="amount"
                type="number"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
              />
            </FieldRow>
          </form>
        </ModalShell>

        {!loading && leads.length === 0 ? (
          <div className="rounded border border-dashed border-[#BDC3C7] bg-[#F8F9FA] p-8 text-center">
            <p className="text-[15px] font-medium text-[#34495E]">{t("pipelineEmptyTitle")}</p>
            <p className="mt-1 text-[13px] text-[#7F8C8D]">{t("pipelineEmptyHint")}</p>
            <button
              type="button"
              className={`${PRIMARY_BUTTON_CLASS} mt-4`}
              onClick={() => setShowCreate(true)}
            >
              {t("createLead")}
            </button>
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          {grouped.map(({ key, label, items, pipelineStageId }) => (
            <div key={key} className="rounded border p-3">
              <h3 className="text-[12px] font-semibold uppercase text-[#7F8C8D]">
                {label} ({items.length})
              </h3>
              <ul className="mt-2 space-y-2">
                {items.length === 0 ? (
                  <li className="rounded border border-dashed border-[#ECF0F1] px-2 py-3 text-center text-[11px] text-[#95A5A6]">
                    {t("columnEmpty")}
                  </li>
                ) : null}
                {items.map((lead) => {
                  const amountLabel = formatAznAmount(lead.estimatedAmount);
                  return (
                  <li key={lead.id} className="rounded border border-[#ECF0F1] bg-[#F8F9FA] p-2.5 text-[12px] shadow-sm">
                    <Link
                      href={`/leads/${lead.id}`}
                      className="font-medium text-[#2980B9] hover:underline"
                    >
                      {lead.title}
                    </Link>
                    {(lead.companyName || lead.contactRef) && (
                      <div className="mt-1.5 space-y-0.5 text-[11px] text-[#7F8C8D]">
                        {lead.companyName ? (
                          <div className="font-medium text-[#34495E]">{lead.companyName}</div>
                        ) : null}
                        {lead.contactRef ? (
                          <div>{t("contactPhone")}: {lead.contactRef}</div>
                        ) : null}
                      </div>
                    )}
                    {boardStages && boardStages.length > 1 ? (
                      <div className="mt-1">
                        <CatalogField
                          kind="CLOSED_MEDIUM"
                          label={t("pipelineStage")}
                          value={lead.stageId ?? pipelineStageId ?? ""}
                          onChange={(v) => {
                            const next = String(v ?? "");
                            if (next) void moveToPipelineStage(lead.id, next);
                          }}
                          options={boardStages.map((s) => ({
                            value: s.id,
                            label: s.name,
                          }))}
                        />
                      </div>
                    ) : null}
                    {lead.taxId && (
                      <div className="text-[11px] text-[#7F8C8D]">
                        VÖEN: {lead.taxId}
                      </div>
                    )}
                    {lead.prospectType === "PARTNER" && (
                      <span className="text-[10px] text-[#E67E22]">{t("prospectPartner")}</span>
                    )}
                    {lead.activitySector && (
                      <div className="text-[11px]">{lead.activitySector}</div>
                    )}
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                      {lead.owner ? (
                        <span className="text-[#7F8C8D]">
                          {t("owner")}: <span className="text-[#34495E]">{lead.owner.fullName}</span>
                        </span>
                      ) : null}
                      {amountLabel ? (
                        <span className="font-medium text-[#27AE60]">{amountLabel}</span>
                      ) : null}
                    </div>
                    {canAssign ? (
                      <div className="mt-1">
                        <CatalogField
                          kind="ENTITY_REF"
                          label={t("assign")}
                          value={lead.ownerId ?? ""}
                          onChange={(v) => void assignLead(lead.id, String(v ?? ""))}
                          options={agents.map((agent) => ({
                            value: agent.id,
                            label: agent.fullName,
                          }))}
                          emptyLabel={t("unassigned")}
                        />
                      </div>
                    ) : null}
                    {lead.nextContactAt && (
                      <div className="text-[11px] text-[#E67E22]">
                        {t("next")}: {bakuDateTimeDisplay(lead.nextContactAt)}
                      </div>
                    )}
                    {lead.stage !== "WON" && lead.stage !== "LOST" && (
                      <>
                        <div className="mt-1">
                          <DatePicker
                            label={t("followUp")}
                            value=""
                            onChange={(iso) => {
                              if (iso) void scheduleFollowUp(lead.id, iso);
                            }}
                            placeholder={t("followUpDatePlaceholder")}
                            fluid
                          />
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {[1, 3, 5].map((d) => (
                            <button
                              key={d}
                              type="button"
                              className="rounded border px-1.5 py-0.5 text-[10px] text-[#2980B9]"
                              onClick={() =>
                                void scheduleFollowUpBusinessDays(lead.id, d)
                              }
                            >
                              +{d} {t("businessDays")}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="mt-1 text-[11px] text-[#2980B9] underline"
                          onClick={() => convertLead(lead.id)}
                        >
                          {t("convert")}
                        </button>
                      </>
                    )}
                  </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
