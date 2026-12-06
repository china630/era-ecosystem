import type { MenuItemDef, TopMenuDef } from './menuConfig';

export type MenuKeyPhase = 'idle' | 'menubar' | 'open';

export type MenuKeyState = {
  phase: MenuKeyPhase;
  /** Index into `navMenus` */
  menuIndex: number;
  /** Navigable item indices from root popup into nested submenus */
  path: number[];
};

export type MenuKeyEvent = {
  type: 'keydown' | 'keyup';
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  /** Set on keyup Alt when no other key was pressed while Alt was held */
  altAlone?: boolean;
};

export type MenuNavItem = {
  id: string;
  children?: MenuNavItem[];
};

export type MenuNavMenu = {
  id: string;
  accessKey: string;
  items: MenuNavItem[];
};

export type MenuKeyEffect =
  | { type: 'none' }
  | { type: 'activate'; actionId: string }
  | { type: 'close' };

export type MenuKeyReduceResult = {
  state: MenuKeyState;
  effect: MenuKeyEffect;
  preventDefault: boolean;
};

export const initialMenuKeyState: MenuKeyState = {
  phase: 'idle',
  menuIndex: 0,
  path: [],
};

function walkNavItems(items: MenuItemDef[]): MenuNavItem[] {
  const out: MenuNavItem[] = [];
  for (const item of items) {
    if (item.separator) continue;
    const node: MenuNavItem = { id: item.id };
    if (item.children?.length) {
      node.children = walkNavItems(item.children);
    }
    out.push(node);
  }
  return out;
}

export function buildMenuNav(menus: TopMenuDef[]): MenuNavMenu[] {
  return menus.map((m) => ({
    id: m.id,
    accessKey: m.accessKey,
    items: walkNavItems(m.items),
  }));
}

function itemsAtPath(menu: MenuNavMenu, path: number[]): MenuNavItem[] {
  let list = menu.items;
  for (let i = 0; i < path.length - 1; i++) {
    const node = list[path[i]];
    if (!node?.children?.length) return list;
    list = node.children;
  }
  return list;
}

function nodeAtPath(menu: MenuNavMenu, path: number[]): MenuNavItem | null {
  if (path.length === 0) return null;
  let list = menu.items;
  let node: MenuNavItem | undefined;
  for (let i = 0; i < path.length; i++) {
    node = list[path[i]];
    if (!node) return null;
    if (i < path.length - 1) {
      list = node.children ?? [];
    }
  }
  return node ?? null;
}

function clampIndex(index: number, len: number): number {
  if (len <= 0) return 0;
  if (index < 0) return len - 1;
  if (index >= len) return 0;
  return index;
}

function moveItemIndex(menu: MenuNavMenu, path: number[], delta: number): number[] {
  const parentPath = path.slice(0, -1);
  const list = itemsAtPath(menu, path.length ? path : [0]);
  if (!list.length) return path.length ? path : [0];
  const current = path.length ? path[path.length - 1] : 0;
  const next = clampIndex(current + delta, list.length);
  const nextPath = [...parentPath, next];
  return nextPath;
}

function activatableId(node: MenuNavItem | null): string | null {
  if (!node) return null;
  if (node.children?.length) return null;
  if (node.id.startsWith('_')) return null;
  return node.id;
}

export function reduceMenuKey(
  state: MenuKeyState,
  event: MenuKeyEvent,
  menus: MenuNavMenu[],
): MenuKeyReduceResult {
  const noop = (s: MenuKeyState): MenuKeyReduceResult => ({
    state: s,
    effect: { type: 'none' },
    preventDefault: false,
  });

  if (!menus.length) return noop(state);

  if (event.type === 'keyup' && event.altAlone) {
    return {
      state: { phase: 'menubar', menuIndex: state.menuIndex, path: [] },
      effect: { type: 'close' },
      preventDefault: true,
    };
  }

  if (event.type === 'keyup') return noop(state);

  const key = event.key;
  const lower = key.length === 1 ? key.toLowerCase() : key;

  if (event.altKey && !event.ctrlKey && !event.metaKey && lower.length === 1 && /[a-z0-9]/i.test(lower)) {
    const idx = menus.findIndex((m) => m.accessKey.toLowerCase() === lower);
    if (idx >= 0) {
      const list = menus[idx].items;
      return {
        state: { phase: 'open', menuIndex: idx, path: list.length ? [0] : [] },
        effect: { type: 'none' },
        preventDefault: true,
      };
    }
  }

  if (key === 'Alt' && event.altKey) {
    return { state, effect: { type: 'none' }, preventDefault: true };
  }

  if (state.phase === 'idle') return noop(state);

  const menu = menus[state.menuIndex];
  if (!menu) return noop(state);

  if (state.phase === 'menubar') {
    if (key === 'ArrowLeft') {
      const next = clampIndex(state.menuIndex - 1, menus.length);
      return { state: { ...state, menuIndex: next }, effect: { type: 'none' }, preventDefault: true };
    }
    if (key === 'ArrowRight') {
      const next = clampIndex(state.menuIndex + 1, menus.length);
      return { state: { ...state, menuIndex: next }, effect: { type: 'none' }, preventDefault: true };
    }
    if (key === 'ArrowDown' || key === 'Enter' || key === ' ') {
      const list = menu.items;
      const path = list.length ? [0] : [];
      return {
        state: { phase: 'open', menuIndex: state.menuIndex, path },
        effect: { type: 'none' },
        preventDefault: true,
      };
    }
    if (key === 'Escape') {
      return {
        state: initialMenuKeyState,
        effect: { type: 'close' },
        preventDefault: true,
      };
    }
    return noop(state);
  }

  // phase === 'open'
  if (key === 'ArrowLeft') {
    if (state.path.length > 1) {
      return {
        state: { ...state, path: state.path.slice(0, -1) },
        effect: { type: 'none' },
        preventDefault: true,
      };
    }
    const next = clampIndex(state.menuIndex - 1, menus.length);
    const list = menus[next].items;
    return {
      state: { phase: 'open', menuIndex: next, path: list.length ? [0] : [] },
      effect: { type: 'none' },
      preventDefault: true,
    };
  }

  if (key === 'ArrowRight') {
    const node = nodeAtPath(menu, state.path);
    if (node?.children?.length) {
      return {
        state: { ...state, path: [...state.path, 0] },
        effect: { type: 'none' },
        preventDefault: true,
      };
    }
    const next = clampIndex(state.menuIndex + 1, menus.length);
    const list = menus[next].items;
    return {
      state: { phase: 'open', menuIndex: next, path: list.length ? [0] : [] },
      effect: { type: 'none' },
      preventDefault: true,
    };
  }

  if (key === 'ArrowDown') {
    const nextPath =
      state.path.length === 0
        ? menu.items.length
          ? [0]
          : []
        : moveItemIndex(menu, state.path, 1);
    return { state: { ...state, path: nextPath }, effect: { type: 'none' }, preventDefault: true };
  }

  if (key === 'ArrowUp') {
    const nextPath =
      state.path.length === 0
        ? menu.items.length
          ? [menu.items.length - 1]
          : []
        : moveItemIndex(menu, state.path, -1);
    return { state: { ...state, path: nextPath }, effect: { type: 'none' }, preventDefault: true };
  }

  if (key === 'Escape') {
    if (state.path.length > 1) {
      return {
        state: { ...state, path: state.path.slice(0, -1) },
        effect: { type: 'none' },
        preventDefault: true,
      };
    }
    return {
      state: { phase: 'menubar', menuIndex: state.menuIndex, path: [] },
      effect: { type: 'close' },
      preventDefault: true,
    };
  }

  if (key === 'Enter') {
    const node = nodeAtPath(menu, state.path);
    if (node?.children?.length) {
      return {
        state: { ...state, path: [...state.path, 0] },
        effect: { type: 'none' },
        preventDefault: true,
      };
    }
    const actionId = activatableId(node);
    if (actionId) {
      return {
        state: initialMenuKeyState,
        effect: { type: 'activate', actionId },
        preventDefault: true,
      };
    }
  }

  return noop(state);
}