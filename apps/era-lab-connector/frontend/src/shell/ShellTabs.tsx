import { useCallback, useId, type KeyboardEvent, type ReactNode } from 'react';

export type ShellTabDef = {
  id: string;
  label: ReactNode;
  badge?: number;
};

export type ShellTabsProps = {
  tabs: ShellTabDef[];
  activeId: string;
  onChange: (id: string) => void;
  'aria-label'?: string;
  panelId?: string;
};

/** Pure helper for Ctrl+Tab / Ctrl+Shift+Tab cycling */
export function cycleTab<T extends string>(
  ids: readonly T[],
  activeId: T,
  dir: 1 | -1,
): T {
  if (!ids.length) return activeId;
  const i = ids.indexOf(activeId);
  const base = i >= 0 ? i : 0;
  const next = (base + dir + ids.length) % ids.length;
  return ids[next];
}

export function ShellTabs({ tabs, activeId, onChange, 'aria-label': ariaLabel, panelId }: ShellTabsProps) {
  const listId = useId();

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (!e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key !== 'Tab') return;
      e.preventDefault();
      const ids = tabs.map((t) => t.id);
      const next = cycleTab(ids, activeId, e.shiftKey ? -1 : 1);
      onChange(next);
    },
    [tabs, activeId, onChange],
  );

  return (
    <div
      className="shell-tabs"
      role="tablist"
      aria-label={ariaLabel}
      id={listId}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${listId}-${tab.id}`}
            className={`shell-tabs__tab${selected ? ' is-active' : ''}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            data-tab-id={tab.id}
            aria-controls={panelId}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
            {tab.badge != null && tab.badge > 0 ? (
              <span className="shell-tabs__badge">{tab.badge}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}