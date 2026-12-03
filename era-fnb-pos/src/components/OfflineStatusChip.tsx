"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ModalShell, PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import {
  listOfflineActions,
  removeOfflineAction,
  type OfflineAction,
} from "@/lib/offline-queue";

export default function OfflineStatusChip() {
  const t = useTranslations("nav");
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [actions, setActions] = useState<OfflineAction[]>([]);

  const refreshQueue = useCallback(() => {
    void listOfflineActions()
      .then((rows) => {
        setQueued(rows.length);
        setActions(rows);
      })
      .catch(() => {
        setQueued(0);
        setActions([]);
      });
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      refreshQueue();
    };
    const onOffline = () => {
      setOnline(false);
      refreshQueue();
    };
    setOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    refreshQueue();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("era-fnb-offline", refreshQueue);
    const timer = window.setInterval(refreshQueue, 60_000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("era-fnb-offline", refreshQueue);
      window.clearInterval(timer);
    };
  }, [refreshQueue]);

  const label = online ? t("statusOnline") : t("statusOffline");
  const tone = online ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900";

  async function dismiss(id: string) {
    try {
      await removeOfflineAction(id);
      refreshQueue();
      window.dispatchEvent(new Event("era-fnb-offline"));
    } catch {
      /* ignore */
    }
  }

  async function clearAll() {
    for (const row of actions) {
      try {
        await removeOfflineAction(row.id);
      } catch {
        /* ignore */
      }
    }
    refreshQueue();
    window.dispatchEvent(new Event("era-fnb-offline"));
  }

  return (
    <>
      <button
        type="button"
        className={`inline-flex cursor-pointer items-center gap-1 rounded-full border-0 px-2 py-0.5 text-xs font-medium ${tone}`}
        title={queued > 0 ? t("statusQueued", { count: queued }) : label}
        onClick={() => {
          refreshQueue();
          setDrawerOpen(true);
        }}
        aria-expanded={drawerOpen}
      >
        <span
          className={`h-2 w-2 rounded-full ${online ? "bg-emerald-500" : "bg-amber-500"}`}
          aria-hidden
        />
        {label}
        {queued > 0 ? <span className="tabular-nums">·{queued}</span> : null}
      </button>

      <ModalShell
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={t("statusQueueTitle")}
      >
        <p className="m-0 text-sm text-[#7F8C8D]">{t("statusQueueHint")}</p>
        {actions.length === 0 ? (
          <p className="mt-4 text-sm text-[#7F8C8D]">{t("statusQueueEmpty")}</p>
        ) : (
          <ul className="mt-4 max-h-72 list-none space-y-2 overflow-y-auto p-0">
            {actions.map((row) => (
              <li
                key={row.id}
                className="flex items-start justify-between gap-2 rounded border border-[#EBEDF0] p-2 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="m-0 font-medium uppercase">{row.kind}</p>
                  <p className="m-0 truncate text-xs text-[#7F8C8D]">
                    {t("statusQueueTicket", { id: row.ticketId.slice(0, 8) })}
                  </p>
                  <p className="m-0 text-xs tabular-nums text-[#7F8C8D]">
                    {bakuTimeLabel(row.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  onClick={() => void dismiss(row.id)}
                >
                  {t("statusQueueDismiss")}
                </button>
              </li>
            ))}
          </ul>
        )}
        {actions.length > 0 ? (
          <div className="mt-4 flex justify-end">
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void clearAll()}>
              {t("statusQueueClear")}
            </button>
          </div>
        ) : null}
      </ModalShell>
    </>
  );
}