import { useCallback, useState } from 'react';
import { useToast } from '../ui/Toast';

type RunOpts = {
  success?: string;
  errorCopy?: boolean;
};

export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (fn: () => Promise<void>, opts?: RunOpts) => {
      if (busy) return;
      setBusy(true);
      try {
        await fn();
        if (opts?.success) toast.success(opts.success);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        toast.error(msg, opts?.errorCopy ?? true);
      } finally {
        setBusy(false);
      }
    },
    [busy, toast],
  );

  return { busy, run };
}