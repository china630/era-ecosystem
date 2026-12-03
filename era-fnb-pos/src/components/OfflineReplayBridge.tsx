"use client";

import { useEffect } from "react";
import {
  enqueueOfflineAction,
  listOfflineActions,
  removeOfflineAction,
} from "@/lib/offline-queue";

export default function OfflineReplayBridge() {
  useEffect(() => {
    async function replay() {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const queued = await listOfflineActions();
      if (queued.length === 0) return;
      const res = await fetch("/api/offline/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actions: queued }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        results?: Array<{ id: string; ok: boolean }>;
      };
      for (const r of data.results ?? []) {
        if (r.ok) await removeOfflineAction(r.id);
      }
    }

    const onOfflinePay = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as
        | {
            kind: "pay" | "fire" | "close" | "defer" | "payment";
            ticketId: string;
            clientOpId?: string;
            payload: Record<string, unknown>;
          }
        | undefined;
      if (!detail) return;
      const clientOpId =
        detail.clientOpId ??
        (typeof detail.payload.clientOpId === "string" ? detail.payload.clientOpId : undefined);
      void enqueueOfflineAction({
        kind: detail.kind,
        ticketId: detail.ticketId,
        clientOpId,
        payload: {
          ...detail.payload,
          ...(clientOpId ? { clientOpId } : {}),
        },
      });
    };

    const onOnline = () => {
      void replay();
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("era-fnb-offline", onOfflinePay as EventListener);
    void replay();
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("era-fnb-offline", onOfflinePay as EventListener);
    };
  }, []);
  return null;
}
