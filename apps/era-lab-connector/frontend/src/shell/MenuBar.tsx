import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { Lang, MsgKey } from '../i18n';
import { MENUS, type MenuItemDef } from './menuConfig';
import {
  buildMenuNav,
  initialMenuKeyState,
  reduceMenuKey,
  type MenuKeyState,
} from './menuKeyboard';
import './shell.css';

export { ACTION_IDS, MENUS } from './menuConfig';
export type { MenuItemDef, TopMenuDef } from './menuConfig';

export type MenuBarProps = {
  tr: (k: MsgKey) => string;
  onAction: (id: string) => void;
  techMode: boolean;
  lang?: Lang;
  scale?: 100 | 125 | 150;
  screen?: string;
  unmatchedBadge?: number;
  fullscreen?: boolean;
  hasSession?: boolean;
  /** Login screen: only File→quit, View→language, Help→about */
  loginMode?: boolean;
  itemDisabled?: (id: string) => boolean;
  itemDisabledReason?: (id: string) => string | undefined;
};

const LOGIN_ACTION_IDS = new Set([
  'file.quit',
  'view.lang.az',
  'view.lang.ru',
  'view.lang.en',
  'help.about',
]);

function menusForProps(props: MenuBarProps): typeof MENUS {
  if (!props.loginMode) return MENUS;
  return MENUS.filter((m) => ['file', 'view', 'help'].includes(m.id)).map((menu) => {
    if (menu.id === 'file') {
      return {
        ...menu,
        items: menu.items.filter((i) => i.separator || i.id === 'file.quit'),
      };
    }
    if (menu.id === 'view') {
      return {
        ...menu,
        items: menu.items.filter((i) => i.id === '_view_lang'),
      };
    }
    if (menu.id === 'help') {
      return {
        ...menu,
        items: menu.items.filter((i) => i.id === 'help.about'),
      };
    }
    return menu;
  });
}

function loginModeBlocksAction(id: string, loginMode?: boolean): boolean {
  if (!loginMode) return false;
  if (LOGIN_ACTION_IDS.has(id)) return false;
  return true;
}

function menuLabel(
  tr: (k: MsgKey) => string,
  key: MsgKey,
  accel?: string,
  badge?: number,
) {
  let text = tr(key);
  if (badge != null && badge > 0) text = `${text} (${badge})`;
  if (!accel) return text;
  const i = text.toLowerCase().indexOf(accel.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <u className="shell-menubar__u">{text[i]}</u>
      {text.slice(i + 1)}
    </>
  );
}

function itemChecked(
  item: MenuItemDef,
  props: MenuBarProps,
): boolean {
  const { techMode, lang, scale, screen, fullscreen } = props;
  if (item.toggle && item.id === 'tools.techMode') return techMode;
  if (item.toggle && item.id === 'view.fullscreen') return !!fullscreen;
  if (item.radio && item.id === 'view.tab.board') return screen === 'patients';
  if (item.radio && item.id === 'view.tab.unmatched') return screen === 'unmatched';
  if (item.radio && item.id === 'view.tab.incoming') return screen === 'incoming';
  if (item.radio && item.id === 'view.lang.az') return lang === 'az';
  if (item.radio && item.id === 'view.lang.ru') return lang === 'ru';
  if (item.radio && item.id === 'view.lang.en') return lang === 'en';
  if (item.radio && item.id === 'view.scale.100') return scale === 100;
  if (item.radio && item.id === 'view.scale.125') return scale === 125;
  if (item.radio && item.id === 'view.scale.150') return scale === 150;
  return false;
}

const TECH_ONLY_ACTIONS = new Set([
  'devices.testConnection',
  'devices.restart',
  'devices.testmap',
  'devices.releaseMode',
  'tools.packets',
  'tools.resync',
]);

function defaultDisabled(id: string, props: MenuBarProps): boolean {
  if (id === 'file.logout' && props.hasSession === false) return true;
  if (TECH_ONLY_ACTIONS.has(id) && !props.techMode) return true;
  return false;
}

function isDisabled(id: string, props: MenuBarProps): boolean {
  if (loginModeBlocksAction(id, props.loginMode)) return true;
  if (props.itemDisabled?.(id)) return true;
  return defaultDisabled(id, props);
}

function disabledTitle(id: string, props: MenuBarProps): string | undefined {
  return props.itemDisabledReason?.(id);
}

function pathsEqual(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function pathPrefixesMatch(prefix: number[], path: number[]): boolean {
  return path.length >= prefix.length && prefix.every((v, i) => v === path[i]);
}

type MenuItemRowProps = {
  item: MenuItemDef;
  menuBarProps: MenuBarProps;
  onRun: (id: string) => void;
  navIndex?: number;
  pathPrefix: number[];
  focusPath: number[];
};

function MenuItemRow({ item, menuBarProps, onRun, navIndex, pathPrefix, focusPath }: MenuItemRowProps) {
  const { tr } = menuBarProps;
  const [subOpen, setSubOpen] = useState(false);
  const subTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const myPath = navIndex != null ? [...pathPrefix, navIndex] : pathPrefix;
  const isKeyboardFocused =
    navIndex != null && pathsEqual(focusPath, myPath);
  const forceSubOpen =
    navIndex != null &&
    item.children?.length &&
    pathPrefixesMatch(myPath, focusPath) &&
    focusPath.length > myPath.length;
  const subOpenEffective = subOpen || !!forceSubOpen;

  const clearSubTimer = () => {
    if (subTimer.current) {
      clearTimeout(subTimer.current);
      subTimer.current = null;
    }
  };

  useEffect(() => () => clearSubTimer(), []);

  if (item.separator) {
    return <li className="shell-menubar__sep" role="separator" />;
  }

  const checkCell =
    item.toggle || item.radio ? (itemChecked(item, menuBarProps) ? '✓' : '') : '';

  if (item.children?.length) {
    const Icon = item.icon;
    let childNav = 0;
    return (
      <li
        role="none"
        className="shell-menubar__submenu-wrap"
        onMouseEnter={() => {
          clearSubTimer();
          subTimer.current = setTimeout(() => setSubOpen(true), 80);
        }}
        onMouseLeave={() => {
          clearSubTimer();
          setSubOpen(false);
        }}
      >
        <button
          type="button"
          role="menuitem"
          data-menuitem={item.id}
          className={`shell-menubar__item${isKeyboardFocused ? ' is-keyboard-focus' : ''}`}
          aria-haspopup="menu"
          aria-expanded={subOpenEffective}
        >
          <span className="shell-menubar__check" aria-hidden>
            {checkCell}
          </span>
          <span className="shell-menubar__icon" aria-hidden>
            {Icon ? <Icon size={14} strokeWidth={2} /> : null}
          </span>
          <span className="shell-menubar__label">{menuLabel(tr, item.key, item.accel)}</span>
          <span className="shell-menubar__subarrow" aria-hidden>
            <ChevronRight size={12} strokeWidth={2} />
          </span>
        </button>
        {subOpenEffective ? (
          <ul className="shell-menubar__popup shell-menubar__popup--sub" role="menu">
            {item.children.map((child) => {
              const childIdx = child.separator ? undefined : childNav++;
              return (
                <MenuItemRow
                  key={child.separator ? `sep-${item.id}-${childIdx}` : child.id}
                  item={child}
                  menuBarProps={menuBarProps}
                  onRun={onRun}
                  navIndex={childIdx}
                  pathPrefix={myPath}
                  focusPath={focusPath}
                />
              );
            })}
          </ul>
        ) : null}
      </li>
    );
  }

  const disabled = isDisabled(item.id, menuBarProps);
  const title = disabled ? defaultTitle(item.id, menuBarProps) ?? disabledTitle(item.id, menuBarProps) : undefined;
  const Icon = item.icon;
  const badge = item.id === 'view.tab.unmatched' ? menuBarProps.unmatchedBadge : undefined;

  return (
    <li role="none">
      <button
        type="button"
        role="menuitem"
        data-menuitem={item.id}
        disabled={disabled && !(TECH_ONLY_ACTIONS.has(item.id) && !menuBarProps.techMode)}
        aria-disabled={disabled || undefined}
        className={`shell-menubar__item${isKeyboardFocused ? ' is-keyboard-focus' : ''}${disabled ? ' is-disabled' : ''}`}
        title={title}
        onClick={() => {
          if (TECH_ONLY_ACTIONS.has(item.id) && !menuBarProps.techMode) {
            onRun('tools.techMode');
            return;
          }
          if (!disabled) onRun(item.id);
        }}
      >
        <span className="shell-menubar__check" aria-hidden>
          {checkCell}
        </span>
        <span className="shell-menubar__icon" aria-hidden>
          {Icon ? <Icon size={14} strokeWidth={2} /> : null}
        </span>
        <span className="shell-menubar__label">
          {menuLabel(tr, item.key, item.accel, item.id === 'view.tab.unmatched' ? badge : undefined)}
        </span>
        {item.shortcut ? <span className="shell-menubar__shortcut">{item.shortcut}</span> : null}
      </button>
    </li>
  );
}

function defaultTitle(id: string, props: MenuBarProps): string | undefined {
  if (TECH_ONLY_ACTIONS.has(id) && !props.techMode) {
    return props.tr('menu.disabled.techMode' as MsgKey);
  }
  if (id === 'file.logout' && props.hasSession === false) {
    return props.tr('menu.disabled.noSession' as MsgKey);
  }
  return undefined;
}

type OpenMeta = { source: 'click' | 'hover'; at: number };

export function MenuBar(menuBarProps: MenuBarProps) {
  const { tr, onAction } = menuBarProps;
  const barId = useId();
  const menubarRef = useRef<HTMLElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [keyState, setKeyState] = useState<MenuKeyState>(initialMenuKeyState);
  const keyStateRef = useRef(keyState);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openMeta = useRef<OpenMeta | null>(null);
  const altPending = useRef(false);
  const altUsed = useRef(false);

  const { loginMode } = menuBarProps;
  const visibleMenus = useMemo(() => menusForProps(menuBarProps), [loginMode, menuBarProps]);
  const navMenus = useMemo(() => buildMenuNav(visibleMenus), [visibleMenus]);
  const navMenusRef = useRef(navMenus);
  keyStateRef.current = keyState;
  navMenusRef.current = navMenus;

  const clearHoverTimer = useCallback(() => {
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  }, []);

  const closeAll = useCallback(() => {
    setOpenId(null);
    openMeta.current = null;
    setKeyState(initialMenuKeyState);
  }, []);

  const run = useCallback(
    (actionId: string) => {
      closeAll();
      onAction(actionId);
    },
    [closeAll, onAction],
  );

  const markHoverOpen = useCallback((menuId: string) => {
    setOpenId(menuId);
    openMeta.current = { source: 'hover', at: Date.now() };
    const idx = navMenus.findIndex((m) => m.id === menuId);
    if (idx >= 0) {
      setKeyState({ phase: 'open', menuIndex: idx, path: [] });
    }
  }, [navMenus]);

  const openMenu = useCallback(
    (menuId: string, immediate: boolean) => {
      clearHoverTimer();
      if (immediate) {
        markHoverOpen(menuId);
        return;
      }
      hoverTimer.current = setTimeout(() => markHoverOpen(menuId), 100);
    },
    [clearHoverTimer, markHoverOpen],
  );

  const onTriggerClick = useCallback(
    (menuId: string, isOpen: boolean) => {
      if (isOpen && openId === menuId) {
        const meta = openMeta.current;
        const overMenu = menubarRef.current?.matches(':hover') ?? false;
        if (
          meta?.source === 'hover' &&
          (Date.now() - meta.at < 500 || overMenu)
        ) {
          return;
        }
        if (meta?.source === 'click') {
          closeAll();
          return;
        }
        return;
      }
      setOpenId(menuId);
      openMeta.current = { source: 'click', at: Date.now() };
      const idx = navMenus.findIndex((m) => m.id === menuId);
      if (idx >= 0) {
        setKeyState({ phase: 'open', menuIndex: idx, path: [] });
      }
    },
    [closeAll, navMenus, openId],
  );

  const applyKeyResult = useCallback(
    (
      nextState: MenuKeyState,
      effect: ReturnType<typeof reduceMenuKey>['effect'],
    ) => {
      setKeyState(nextState);
      if (effect.type === 'activate') {
        run(effect.actionId);
        return;
      }
      if (effect.type === 'close') {
        if (nextState.phase === 'menubar') {
          setOpenId(null);
          openMeta.current = null;
        } else if (nextState.phase === 'idle') {
          closeAll();
        }
        return;
      }
      if (nextState.phase === 'open') {
        const id = navMenus[nextState.menuIndex]?.id ?? null;
        setOpenId(id);
        openMeta.current = null;
      } else if (nextState.phase === 'menubar') {
        setOpenId(null);
        openMeta.current = null;
      }
    },
    [closeAll, navMenus, run],
  );

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const el = e.target;
      if (el instanceof Element && !el.closest('.shell-menubar')) closeAll();
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [closeAll]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const cur = keyStateRef.current;
      const menus = navMenusRef.current;
      if (e.key === 'Escape') {
        if (openId && cur.phase === 'idle') {
          e.preventDefault();
          closeAll();
          return;
        }
        if (cur.phase === 'idle' && !openId) return;
      }

      if (e.type === 'keydown' && e.key === 'Alt') {
        altPending.current = true;
        altUsed.current = false;
      } else if (e.type === 'keydown' && e.altKey && e.key !== 'Alt') {
        altUsed.current = true;
      }

      const altAlone =
        e.type === 'keyup' &&
        e.key === 'Alt' &&
        altPending.current &&
        !altUsed.current;

      if (e.type === 'keyup' && e.key === 'Alt') {
        altPending.current = false;
      }

      // Prefer e.code (KeyF) so Alt+letter works even when the OS remaps e.key.
      const letterFromCode =
        typeof e.code === 'string' && e.code.startsWith('Key') && e.code.length === 4
          ? e.code.slice(3).toLowerCase()
          : '';
      const keyForReduce =
        e.altKey && letterFromCode && e.key.length !== 1 ? letterFromCode : e.key;

      const result = reduceMenuKey(
        cur,
        {
          type: e.type as 'keydown' | 'keyup',
          key: keyForReduce,
          altKey: e.altKey || (e.type === 'keydown' && letterFromCode.length === 1 && e.key === 'Alt'),
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          metaKey: e.metaKey,
          altAlone,
        },
        menus,
      );

      if (result.preventDefault) {
        e.preventDefault();
        e.stopPropagation();
      }

      const stateChanged =
        result.state.phase !== cur.phase ||
        result.state.menuIndex !== cur.menuIndex ||
        result.state.path.join(',') !== cur.path.join(',');

      if (result.preventDefault || stateChanged || result.effect.type !== 'none') {
        applyKeyResult(result.state, result.effect);
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
    };
  }, [applyKeyResult, closeAll, openId]);

  useEffect(() => () => clearHoverTimer(), [clearHoverTimer]);

  return (
    <nav
      ref={menubarRef}
      className="shell-menubar"
      role="menubar"
      aria-label={tr('appTitle')}
    >
      {visibleMenus.map((menu, menuIndex) => {
        const open = openId === menu.id;
        const popupId = `${barId}-${menu.id}`;
        const TopIcon = menu.icon;
        const menubarFocused =
          keyState.phase === 'menubar' && keyState.menuIndex === menuIndex;
        let navIdx = 0;
        return (
          <div
            key={menu.id}
            className="shell-menubar__top"
            role="none"
            onMouseLeave={() => {
              clearHoverTimer();
            }}
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={open}
              aria-controls={popupId}
              data-menu={menu.id}
              data-accesskey={menu.accessKey}
              className={`shell-menubar__trigger${open ? ' is-open' : ''}${menubarFocused ? ' is-menubar-focus' : ''}`}
              onClick={() => onTriggerClick(menu.id, open)}
              onMouseEnter={() => {
                if (openId) openMenu(menu.id, true);
                else openMenu(menu.id, false);
              }}
            >
              <TopIcon className="shell-menubar__trigger-icon" size={14} strokeWidth={2} aria-hidden />
              {menuLabel(tr, menu.titleKey, menu.accessKey)}
            </button>
            {open ? (
              <ul id={popupId} className="shell-menubar__popup" role="menu">
                {menu.items.map((item, idx) => {
                  const itemNavIdx = item.separator ? undefined : navIdx++;
                  return (
                    <MenuItemRow
                      key={item.separator ? `sep-${menu.id}-${idx}` : item.id}
                      item={item}
                      menuBarProps={menuBarProps}
                      onRun={run}
                      navIndex={itemNavIdx}
                      pathPrefix={[]}
                      focusPath={keyState.path}
                    />
                  );
                })}
              </ul>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}