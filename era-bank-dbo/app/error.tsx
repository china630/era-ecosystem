"use client";

import { useEffect } from "react";

/**
 * Soft-recover after deploy when a stale browser hits a missing Server Action id.
 * Hard reload picks up the new deployment bundle; other errors keep a Reset path.
 */
function isStaleServerActionError(error: Error & { digest?: string }): boolean {
  const msg = `${error?.message ?? ""} ${error?.digest ?? ""}`;
  return /Failed to find Server Action/i.test(msg) || /older or newer deployment/i.test(msg);
}

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (isStaleServerActionError(error)) {
      window.location.reload();
    }
  }, [error]);

  if (isStaleServerActionError(error)) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-dbo-muted">Updating…</p>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-lg font-semibold text-dbo-ink">Something went wrong</h1>
      <p className="max-w-md text-sm text-dbo-muted">
        {error.message || "Unexpected error"}
      </p>
      <button
        type="button"
        className="rounded-md bg-dbo-brand px-4 py-2 text-sm font-medium text-white"
        onClick={() => reset()}
      >
        Try again
      </button>
    </main>
  );
}
