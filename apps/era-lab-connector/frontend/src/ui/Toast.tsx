import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Button } from './Button';
import './ui.css';

export type ToastKind = 'success' | 'error';

export type ToastItem = {
  id: string;
  kind: ToastKind;
  message: string;
  copyable?: boolean;
};

type ToastContextValue = {
  success: (message: string) => void;
  error: (message: string, copyable?: boolean) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_TOASTS = 4;

export function ToastProvider({ children, copyLabel }: { children: ReactNode; copyLabel: string }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback((kind: ToastKind, message: string, copyable?: boolean) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setItems((prev) => {
      const next = [...prev, { id, kind, message, copyable }];
      return next.length > MAX_TOASTS ? next.slice(-MAX_TOASTS) : next;
    });
    const ttl = kind === 'success' ? 4000 : 10000;
    window.setTimeout(() => dismiss(id), ttl);
  }, [dismiss]);

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (message) => push('success', message),
      error: (message, copyable) => push('error', message, copyable),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="era-toast-stack" aria-live="polite" aria-relevant="additions">
        {items.map((t) => (
          <div key={t.id} className={`era-toast era-toast--${t.kind}`} role="status">
            <span className="era-toast__msg">{t.message}</span>
            {t.copyable ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void navigator.clipboard.writeText(t.message)}
              >
                {copyLabel}
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" className="era-toast__close" onClick={() => dismiss(t.id)}>
              ×
            </Button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast requires ToastProvider');
  }
  return ctx;
}