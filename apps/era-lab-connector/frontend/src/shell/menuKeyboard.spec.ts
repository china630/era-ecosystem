import { describe, expect, it } from 'vitest';
import {
  buildMenuNav,
  initialMenuKeyState,
  reduceMenuKey,
  type MenuKeyEvent,
  type MenuNavMenu,
} from './menuKeyboard';

const SAMPLE: MenuNavMenu[] = [
  {
    id: 'file',
    accessKey: 'f',
    items: [
      { id: 'file.a' },
      { id: 'file.b' },
    ],
  },
  {
    id: 'view',
    accessKey: 'g',
    items: [
      { id: 'view.a' },
      {
        id: '_sub',
        children: [
          { id: 'view.child1' },
          { id: 'view.child2' },
        ],
      },
    ],
  },
];

function keydown(partial: Partial<MenuKeyEvent> & Pick<MenuKeyEvent, 'key'>): MenuKeyEvent {
  return {
    type: 'keydown',
    altKey: false,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
    ...partial,
  };
}

function keyup(partial: Partial<MenuKeyEvent> & Pick<MenuKeyEvent, 'key'>): MenuKeyEvent {
  return {
    type: 'keyup',
    altKey: false,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
    ...partial,
  };
}

describe('reduceMenuKey', () => {
  it('Alt alone on keyup enters menubar mode', () => {
    const r = reduceMenuKey(initialMenuKeyState, keyup({ key: 'Alt', altAlone: true }), SAMPLE);
    expect(r.state.phase).toBe('menubar');
    expect(r.preventDefault).toBe(true);
  });

  it('Alt+letter opens menu by accessKey', () => {
    const r = reduceMenuKey(
      initialMenuKeyState,
      keydown({ key: 'g', altKey: true }),
      SAMPLE,
    );
    expect(r.state.phase).toBe('open');
    expect(r.state.menuIndex).toBe(1);
    expect(r.state.path).toEqual([0]);
    expect(r.preventDefault).toBe(true);
  });

  it('ArrowLeft/Right cycle top menus in menubar mode', () => {
    let s = { phase: 'menubar' as const, menuIndex: 0, path: [] as number[] };
    const right = reduceMenuKey(s, keydown({ key: 'ArrowRight' }), SAMPLE);
    expect(right.state.menuIndex).toBe(1);
    s = right.state;
    const left = reduceMenuKey(s, keydown({ key: 'ArrowLeft' }), SAMPLE);
    expect(left.state.menuIndex).toBe(0);
  });

  it('ArrowDown skips to first item when menu open', () => {
    const s = { phase: 'open' as const, menuIndex: 0, path: [0] };
    const r = reduceMenuKey(s, keydown({ key: 'ArrowDown' }), SAMPLE);
    expect(r.state.path).toEqual([1]);
  });

  it('Enter activates leaf item', () => {
    const s = { phase: 'open' as const, menuIndex: 0, path: [1] };
    const r = reduceMenuKey(s, keydown({ key: 'Enter' }), SAMPLE);
    expect(r.effect).toEqual({ type: 'activate', actionId: 'file.b' });
    expect(r.state.phase).toBe('idle');
  });

  it('ArrowRight enters submenu; Esc steps back', () => {
    let s = { phase: 'open' as const, menuIndex: 1, path: [1] };
    let r = reduceMenuKey(s, keydown({ key: 'ArrowRight' }), SAMPLE);
    expect(r.state.path).toEqual([1, 0]);
    s = r.state;
    r = reduceMenuKey(s, keydown({ key: 'Escape' }), SAMPLE);
    expect(r.state.path).toEqual([1]);
  });
});

describe('buildMenuNav', () => {
  it('omits separators from navigable items', () => {
    const nav = buildMenuNav([
      {
        id: 't',
        titleKey: 'menu.file',
        accessKey: 'f',
        icon: {} as never,
        items: [
          { id: 'a', key: 'menu.file' },
          { separator: true, id: '_s', key: 'menu.file' },
          { id: 'b', key: 'menu.file' },
        ],
      },
    ]);
    expect(nav[0].items.map((i) => i.id)).toEqual(['a', 'b']);
  });
});