"use client";

import { useEffect } from "react";
import { refreshCatalogSnapshotFromNetwork } from "@/lib/offline/catalog-cache";

/** Registers Service Worker + refreshes IndexedDB catalog cache when online. */
export default function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const sync = () => {
      if (navigator.onLine) void refreshCatalogSnapshotFromNetwork();
    };
    sync();
    window.addEventListener("online", sync);
    const timer = window.setInterval(sync, 5 * 60_000);
    return () => {
      window.removeEventListener("online", sync);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
