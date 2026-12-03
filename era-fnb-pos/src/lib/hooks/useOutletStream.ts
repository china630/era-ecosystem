"use client";

import { useEffect, useRef } from "react";

/**
 * SSE `/api/stream/outlet/:id` — calls `onUpdate` on `outlet` events (F10).
 */
export function useOutletStream(outletId: string | undefined, onUpdate: () => void) {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (!outletId) return;
    const es = new EventSource(`/api/stream/outlet/${encodeURIComponent(outletId)}`, {
      withCredentials: true,
    });
    const handler = () => onUpdateRef.current();
    es.addEventListener("outlet", handler);
    es.onerror = () => {
      /* connection drops are expected on sleep / tab background */
    };
    return () => {
      es.removeEventListener("outlet", handler);
      es.close();
    };
  }, [outletId]);
}