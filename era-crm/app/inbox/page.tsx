"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  EraListFilterBar,
  Field,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  useDebouncedValue,
} from "@era/satellite-kit/ui";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";

type Conversation = {
  id: string;
  channel: string;
  contactName?: string | null;
  contactPhone?: string | null;
  leadId?: string | null;
  status: string;
  unreadCount: number;
  lastMessageAt: string;
  lastInboundAt?: string | null;
};

type Message = {
  id: string;
  direction: "IN" | "OUT";
  text?: string | null;
  status: string;
  sentAt: string;
};

const WINDOW_MS = 24 * 60 * 60 * 1000;

function InboxFallback() {
  const t = useTranslations("inbox");
  return <p className="p-4 text-[13px]">{t("loading")}</p>;
}

export default function InboxPage() {
  return (
    <Suspense fallback={<InboxFallback />}>
      <InboxContent />
    </Suspense>
  );
}

function InboxContent() {
  const t = useTranslations("inbox");
  const tc = useTranslations("common");
  const searchParams = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [templateName, setTemplateName] = useState("hello_world");
  const [channelFilter, setChannelFilter] = useState("");
  const [linkFilter, setLinkFilter] = useState("");
  const [q, setQ] = useState("");
  const debouncedQ = useDebouncedValue(q, 300);
  const [leadTitle, setLeadTitle] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, t("loadFailed"));
        return;
      }
      setConversations(data.items ?? []);
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t("loadFailed") });
    }
  }, [t]);

  const loadMessages = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/conversations/${id}/messages`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showApiError(data, t("loadMessagesFailed"));
          return;
        }
        setMessages(data.items ?? []);
      } catch (err) {
        showApiError({
          error: err instanceof Error ? err.message : t("loadMessagesFailed"),
        });
      }
    },
    [t],
  );

  useEffect(() => {
    void loadConversations();
    const timer = setInterval(() => void loadConversations(), 5000);
    return () => clearInterval(timer);
  }, [loadConversations]);

  useEffect(() => {
    const fromQuery = searchParams.get("c")?.trim();
    if (fromQuery) setActiveId(fromQuery);
  }, [searchParams]);

  useEffect(() => {
    if (!activeId) return;
    void loadMessages(activeId);
    const timer = setInterval(() => void loadMessages(activeId), 5000);
    return () => clearInterval(timer);
  }, [activeId, loadMessages]);

  const active = conversations.find((c) => c.id === activeId) ?? null;

  useEffect(() => {
    setLeadTitle(null);
    if (!active?.leadId) return;
    let cancelled = false;
    fetch(`/api/leads/${active.leadId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.title) setLeadTitle(String(data.title));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [active?.leadId]);

  const channelOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of conversations) {
      if (c.channel) map.set(c.channel, c.channel);
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [conversations]);

  const filtered = useMemo(() => {
    const query = debouncedQ.trim().toLowerCase();
    return conversations.filter((c) => {
      if (channelFilter && c.channel !== channelFilter) return false;
      if (linkFilter === "linked" && !c.leadId) return false;
      if (linkFilter === "unlinked" && c.leadId) return false;
      if (!query) return true;
      return (
        (c.contactName ?? "").toLowerCase().includes(query) ||
        (c.contactPhone ?? "").toLowerCase().includes(query) ||
        c.channel.toLowerCase().includes(query)
      );
    });
  }, [conversations, channelFilter, linkFilter, debouncedQ]);

  const windowFamily =
    active != null &&
    /whatsapp|wa_|wazzup|instagram|messenger|facebook|viber/i.test(active.channel);
  const outsideWindow =
    windowFamily &&
    (active?.lastInboundAt == null ||
      Date.now() - new Date(active.lastInboundAt).getTime() > WINDOW_MS);

  async function send(opts?: { asTemplate?: boolean }) {
    if (!activeId) return;
    if (outsideWindow && !opts?.asTemplate) {
      showApiError({ error: t("outsideWindow") });
      return;
    }
    if (!opts?.asTemplate && !draft.trim()) return;
    const res = await fetch(`/api/conversations/${activeId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        opts?.asTemplate
          ? { type: "template", text: templateName, templateName }
          : { text: draft.trim() },
      ),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    if (!res.ok) {
      showApiError(
        data,
        data.code === "OUTSIDE_WINDOW" ? t("outsideWindow") : t("sendFailed"),
      );
      return;
    }
    setDraft("");
    await loadMessages(activeId);
    await loadConversations();
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col gap-3 p-4">
      <PageHeader title={t("title")} subtitle={t("subtitleLive")} />
      <EraListFilterBar
        resetLabel={tc("filterReset")}
        onReset={() => {
          setQ("");
          setChannelFilter("");
          setLinkFilter("");
        }}
      >
        <Field
          label={tc("search")}
          preset="longText"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("channel")}
          value={channelFilter}
          onChange={(v) => setChannelFilter(String(v ?? ""))}
          options={channelOptions}
          emptyLabel={tc("all")}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("linkFilter")}
          value={linkFilter}
          onChange={(v) => setLinkFilter(String(v ?? ""))}
          options={[
            { value: "linked", label: t("linkedOnly") },
            { value: "unlinked", label: t("unlinkedOnly") },
          ]}
          emptyLabel={tc("all")}
        />
      </EraListFilterBar>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-12">
        <aside className={`overflow-auto p-3 md:col-span-3 ${CARD_CONTAINER_CLASS}`}>
          {filtered.length === 0 ? (
            <div className="flex h-full min-h-[12rem] flex-col items-center justify-center px-2 text-center">
              <p className="text-[14px] font-medium text-[#34495E]">{t("emptyRailTitle")}</p>
              <p className="mt-1 text-[12px] text-[var(--era-muted)]">{t("emptyRailHint")}</p>
              <Link href="/admin/integrations" className={`${PRIMARY_BUTTON_CLASS} mt-4`}>
                {t("connectIntegrations")}
              </Link>
            </div>
          ) : (
            <ul className="space-y-2" aria-live="polite">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`w-full rounded border px-2 py-2 text-left text-sm ${
                      activeId === c.id ? "border-[var(--era-accent)]" : ""
                    }`}
                    onClick={() => setActiveId(c.id)}
                  >
                    <div className="font-medium">
                      {c.contactName || c.contactPhone || c.channel}
                      {c.unreadCount > 0 ? ` (${c.unreadCount})` : ""}
                    </div>
                    <div className="text-xs text-[var(--era-muted)]">
                      {bakuDateTimeDisplay(c.lastMessageAt)}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className={`flex min-h-0 flex-col md:col-span-6 ${CARD_CONTAINER_CLASS}`}>
          <div className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[80%] rounded px-3 py-2 text-sm ${
                  m.direction === "OUT"
                    ? "ml-auto bg-[var(--era-accent-soft)]"
                    : "bg-[var(--era-surface-2)]"
                }`}
              >
                <div>{m.text}</div>
                <div className="text-[10px] text-[var(--era-muted)]">
                  {m.status} · {bakuDateTimeDisplay(m.sentAt)}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-2 p-3">
            <Field
              label={t("typeMessage")}
              preset="longText"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={outsideWindow ? t("templateOnly") : t("typeMessage")}
              disabled={!activeId || outsideWindow}
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                disabled={!activeId || outsideWindow}
                onClick={() => void send()}
              >
                {t("send")}
              </button>
              {outsideWindow ? (
                <>
                  <Field
                    label={t("templateName")}
                    preset="shortText"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    disabled={!activeId}
                  />
                  <button
                    type="button"
                    className={PRIMARY_BUTTON_CLASS}
                    disabled={!activeId || !templateName.trim()}
                    onClick={() => void send({ asTemplate: true })}
                  >
                    {t("sendTemplate")}
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </section>

        <aside className={`p-3 md:col-span-3 ${CARD_CONTAINER_CLASS}`}>
          {active?.leadId ? (
            <div className="space-y-2 text-sm">
              <div className="font-medium">{t("leadCard")}</div>
              <Link
                className="text-[var(--era-accent)] underline"
                href={`/leads/${active.leadId}`}
              >
                {leadTitle ?? active.leadId.slice(0, 8)}
              </Link>
              <div>
                {t("channel")}: {active.channel}
              </div>
              <div>
                {t("status")}: {active.status}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--era-muted)]">{t("selectConversation")}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
