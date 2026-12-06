import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import type { MsgKey } from '../i18n';
import { Button } from '../ui/Button';
import '../shell/shell.css';

export type DialogVariant = 'settings' | 'info' | 'tool' | 'default' | 'compact';

export type DialogFrameProps = {
  tr: (k: MsgKey) => string;
  title: string;
  open: boolean;
  children: ReactNode;
  variant?: DialogVariant;
  dirty?: boolean;
  icon?: ReactNode;
  onOk?: () => void;
  onCancel?: () => void;
  onApply?: () => void;
  okLabel?: string;
  cancelLabel?: string;
  applyLabel?: string;
  okDisabled?: boolean;
  applyDisabled?: boolean;
  /** Element to restore focus when the dialog closes. */
  returnFocusEl?: HTMLElement | null;
};

function focusableIn(root: HTMLElement): HTMLElement[] {
  const sel = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(root.querySelectorAll<HTMLElement>(sel)).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1);
}

export function DialogFrame({
  tr,
  title,
  open,
  children,
  variant = 'default',
  dirty = false,
  icon,
  onOk,
  onCancel,
  onApply,
  okLabel,
  cancelLabel,
  applyLabel,
  okDisabled,
  applyDisabled,
  returnFocusEl,
}: DialogFrameProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const prevOpen = useRef(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const closeNow = () => {
    setDiscardOpen(false);
    (onCancel ?? onOk)?.();
  };

  const dismiss = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    closeNow();
  };

  useEffect(() => {
    if (open && !prevOpen.current) {
      const panel = panelRef.current;
      const focusables = panel ? focusableIn(panel) : [];
      const firstInput = focusables.find((el) => el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA');
      (firstInput || focusables[0] || panel)?.focus?.();
    }
    if (!open && prevOpen.current) {
      returnFocusEl?.focus?.();
    }
    prevOpen.current = open;
  }, [open, returnFocusEl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      dismiss();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, dirty, onCancel, onOk, tr]);

  if (!open) return null;

  const isInfo = variant === 'info' || variant === 'tool';
  const showApply = variant === 'settings' && !!onApply;
  const closeOnly = isInfo && !onApply;

  const ok = okLabel ?? (closeOnly ? tr('dlg.close' as MsgKey) : tr('dlg.ok' as MsgKey));
  const cancel = cancelLabel ?? tr('dlg.cancel' as MsgKey);
  const apply = applyLabel ?? tr('dlg.apply' as MsgKey);

  const onPanelKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Tab' && panelRef.current) {
      const list = focusableIn(panelRef.current);
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      const t = e.target as HTMLElement;
      if (t.tagName === 'TEXTAREA') return;
      if (t.tagName === 'BUTTON') return;
      if (closeOnly) {
        e.preventDefault();
        onOk?.();
        return;
      }
      if (onOk && !okDisabled) {
        e.preventDefault();
        onOk();
      }
    }
  };

  return (
    <div className="shell-dialog-backdrop" role="presentation">
      <div
        ref={panelRef}
        className={`shell-dialog shell-dialog--${variant}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onPanelKeyDown}
      >
        <div className="shell-dialog__header">
          {icon ? <span className="shell-dialog__icon">{icon}</span> : null}
          <h2 id={titleId} className="shell-dialog__title">
            {title}
          </h2>
          <button type="button" className="shell-dialog__close" aria-label={tr('dlg.close' as MsgKey)} onClick={dismiss}>
            ×
          </button>
        </div>
        <div className="shell-dialog__body">{children}</div>
        <div className="shell-dialog__footer">
          {closeOnly ? (
            <Button type="button" variant="primary" onClick={() => onOk?.()}>
              {ok}
            </Button>
          ) : (
            <>
              {onCancel ? (
                <Button type="button" variant="secondary" onClick={dismiss}>
                  {cancel}
                </Button>
              ) : null}
              {showApply ? (
                <Button type="button" variant="secondary" disabled={applyDisabled} onClick={() => onApply?.()}>
                  {apply}
                </Button>
              ) : null}
              {onOk ? (
                <Button type="button" variant="primary" disabled={okDisabled} onClick={() => onOk()}>
                  {ok}
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>
      {discardOpen ? (
        <div className="shell-dialog-backdrop shell-dialog-backdrop--confirm" role="presentation">
          <div className="shell-dialog shell-dialog--compact" role="dialog" aria-modal="true">
            <div className="shell-dialog__body">
              <p>{tr('dlg.discardDirty' as MsgKey)}</p>
            </div>
            <div className="shell-dialog__footer">
              <Button type="button" variant="secondary" onClick={() => setDiscardOpen(false)}>
                {tr('dlg.cancel' as MsgKey)}
              </Button>
              <Button type="button" variant="primary" onClick={closeNow}>
                {tr('dlg.ok' as MsgKey)}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
