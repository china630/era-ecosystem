"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PageHeader } from "@era/satellite-kit/ui";

type OrgTabFrameProps = {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  message?: string | null;
  error?: string | null;
  children: ReactNode;
};

/**
 * Shared chrome for org-shell tab bodies (channels-style rhythm).
 * PageHeader + status lines + content; flash from shell is separate.
 */
export function OrgTabFrame({
  title,
  subtitle,
  actions,
  loading,
  loadingLabel = "Loading…",
  message,
  error,
  children,
}: OrgTabFrameProps) {
  const [shownMessage, setShownMessage] = useState(message ?? null);

  useEffect(() => {
    const next = message?.trim() ? message : null;
    setShownMessage(next);
    if (!next) return;
    const id = window.setTimeout(() => setShownMessage(null), 2500);
    return () => window.clearTimeout(id);
  }, [message]);

  return (
    <div className="space-y-4">
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      {loading ? <p className="text-sm text-[#7F8C8D]">{loadingLabel}</p> : null}
      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}
      {shownMessage ? (
        <p className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
          {shownMessage}
        </p>
      ) : null}
      {children}
    </div>
  );
}
