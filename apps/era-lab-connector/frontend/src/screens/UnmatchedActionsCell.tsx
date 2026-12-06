import { useEffect, useId, useRef, useState } from 'react';
import type { MsgKey } from '../i18n';
import { Button } from '../ui/Button';

type Row = {
  itemId?: string;
  packetId?: string;
  patientRaw?: string;
  pidCurrent?: string;
  reason?: string;
  deliveredEra?: boolean;
  closeReason?: string;
  status?: string;
};

type Props = {
  u: Row;
  tr: (k: MsgKey) => string;
  busy: boolean;
  onAssign: () => void;
  onAssignCode?: () => void;
  onOpenBoard?: () => void;
  onRecall: () => void;
  onClose: () => void;
  onLinkOrder?: () => void;
};

export function UnmatchedActionsCell({
  u,
  tr,
  busy,
  onAssign,
  onAssignCode,
  onOpenBoard,
  onRecall,
  onClose,
  onLinkOrder,
}: Props) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const reason = String(u.reason || '');
  const moved = u.closeReason === 'moved_to_board' || u.status === 'archived';
  const needsId = reason === 'no_id' || reason === 'bad_id' || reason === 'bad_format';
  const needsCode = reason === 'no_codes' || reason === 'rejected_code' || reason === 'unknown_test';
  const canRecall = Boolean((u.pidCurrent || u.patientRaw) && !u.deliveredEra);
  const canLink = Boolean(u.patientRaw && onLinkOrder);
  let primary: { label: string; onClick: () => void } | null = null;
  if (!moved && !u.deliveredEra && needsId) primary = { label: tr('btn.enterId'), onClick: onAssign };
  else if (!moved && !u.deliveredEra && needsCode && onAssignCode) {
    primary = { label: tr('btn.assignCode' as MsgKey), onClick: onAssignCode };
  }

  return (
    <div className="unmatched-actions" ref={wrapRef}>
      {primary ? (
        <Button size="sm" variant="primary" disabled={busy} onClick={primary.onClick}>
          {primary.label}
        </Button>
      ) : (
        <span className="muted">
          {u.deliveredEra
            ? tr('unmatched.deliveredStatus' as MsgKey)
            : tr('unmatched.movedToBoard' as MsgKey)}
          {onOpenBoard ? (
            <>
              {' '}
              <Button type="button" variant="ghost" size="sm" onClick={onOpenBoard}>
                {tr('unmatched.openBoard' as MsgKey)}
              </Button>
            </>
          ) : null}
        </span>
      )}
      <div className="unmatched-actions-menu">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={menuId}
          disabled={busy}
          onClick={() => setOpen((v) => !v)}
        >
          ⋯
        </Button>
        {open ? (
          <div id={menuId} className="unmatched-actions-popup" role="menu">
            {canRecall ? (
              <Button
                type="button"
                role="menuitem"
                variant="ghost"
                size="sm"
                className="unmatched-menu-item"
                disabled={busy}
                onClick={() => { setOpen(false); onRecall(); }}
              >
                {tr('act.recall')}
              </Button>
            ) : null}
            {canLink ? (
              <Button
                type="button"
                role="menuitem"
                variant="ghost"
                size="sm"
                className="unmatched-menu-item"
                onClick={() => { setOpen(false); onLinkOrder?.(); }}
              >
                {tr('linkToOrder')}
              </Button>
            ) : null}
            <Button
              type="button"
              role="menuitem"
              variant="ghost"
              size="sm"
              className="unmatched-menu-item"
              onClick={() => { setOpen(false); onClose(); }}
            >
              {tr('unmatched.closeRowMenu' as MsgKey)}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}