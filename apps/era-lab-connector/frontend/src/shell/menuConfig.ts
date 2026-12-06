import {
  Activity,
  AlertTriangle,
  Archive,
  CircleHelp,
  Cpu,
  Download,
  Eye,
  File,
  FileCode,
  FileSpreadsheet,
  FolderClock,
  FolderOpen,
  GitMerge,
  Globe,
  Inbox,
  Info,
  Keyboard,
  Languages,
  ListOrdered,
  LogOut,
  Maximize,
  Package,
  Power,
  Printer,
  Radio,
  RefreshCcw,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Send,
  Settings,
  Settings2,
  Shield,
  Users,
  Wrench,
  ZoomIn,
  ClipboardList,
  type LucideIcon,
} from 'lucide-react';
import type { MsgKey } from '../i18n';

export type MenuItemDef = {
  id: string;
  key: MsgKey;
  accel?: string;
  shortcut?: string;
  separator?: boolean;
  toggle?: boolean;
  radio?: boolean;
  icon?: LucideIcon;
  children?: MenuItemDef[];
};

export type TopMenuDef = {
  id: string;
  titleKey: MsgKey;
  accessKey: string;
  icon: LucideIcon;
  items: MenuItemDef[];
};

const SEP: MenuItemDef = { separator: true, id: '_sep', key: 'menu.file' as MsgKey };

export const MENUS: TopMenuDef[] = [
  {
    id: 'file',
    titleKey: 'menu.file',
    accessKey: 'f',
    icon: File,
    items: [
      { id: 'file.exportCsv', key: 'menu.file.exportCsv', icon: FileSpreadsheet },
      { id: 'file.print', key: 'menu.file.print', icon: Printer, shortcut: 'Ctrl+P' },
      SEP,
      { id: 'file.openData', key: 'menu.file.openData', icon: FolderOpen },
      { id: 'file.openLogs', key: 'menu.file.openLogs', icon: FolderClock },
      { id: 'file.diagnostics', key: 'menu.file.diagnostics', icon: Package },
      { id: 'file.logout', key: 'menu.file.logout', icon: LogOut },
      SEP,
      { id: 'file.quit', key: 'menu.file.quit', icon: Power, shortcut: 'Alt+F4' },
    ],
  },
  {
    id: 'view',
    titleKey: 'menu.view',
    accessKey: 'g',
    icon: Eye,
    items: [
      { id: 'view.refresh', key: 'menu.view.refresh', icon: RefreshCw, accel: 'y', shortcut: 'F5' },
      SEP,
      { id: 'view.tab.board', key: 'menu.view.board', icon: Users, shortcut: 'Ctrl+1', radio: true },
      { id: 'view.tab.unmatched', key: 'menu.view.unmatched', icon: AlertTriangle, shortcut: 'Ctrl+2', radio: true },
      { id: 'view.tab.incoming', key: 'menu.view.incoming', icon: Inbox, shortcut: 'Ctrl+3', radio: true },
      SEP,
      {
        id: '_view_lang',
        key: 'menu.view.language',
        icon: Languages,
        children: [
          { id: 'view.lang.az', key: 'menu.lang.az', radio: true },
          { id: 'view.lang.ru', key: 'menu.lang.ru', radio: true },
          { id: 'view.lang.en', key: 'menu.lang.en', radio: true },
        ],
      },
      {
        id: '_view_scale',
        key: 'menu.view.scale',
        icon: ZoomIn,
        children: [
          { id: 'view.scale.100', key: 'menu.scale.100', radio: true },
          { id: 'view.scale.125', key: 'menu.scale.125', radio: true },
          { id: 'view.scale.150', key: 'menu.scale.150', radio: true },
        ],
      },
      { id: 'view.fullscreen', key: 'menu.view.fullscreen', icon: Maximize, shortcut: 'F11', toggle: true },
    ],
  },
  {
    id: 'devices',
    titleKey: 'menu.devices',
    accessKey: 'c',
    icon: Cpu,
    items: [
      { id: 'devices.portStatus', key: 'menu.devices.portStatus', icon: Radio },
      { id: 'devices.testConnection', key: 'menu.devices.testConnection', icon: Activity },
      { id: 'devices.restart', key: 'menu.devices.restart', icon: RotateCcw },
      { id: 'devices.testmap', key: 'menu.devices.testmap', icon: GitMerge },
      { id: 'devices.releaseMode', key: 'menu.devices.releaseMode', icon: Send },
    ],
  },
  {
    id: 'tools',
    titleKey: 'menu.tools',
    accessKey: 'a',
    icon: Wrench,
    items: [
      { id: 'tools.techMode', key: 'menu.tools.techMode', icon: Shield, toggle: true },
      SEP,
      { id: 'tools.eventLog', key: 'menu.tools.eventLog', icon: ScrollText },
      { id: 'tools.packets', key: 'menu.tools.packets', icon: FileCode },
      { id: 'tools.queue', key: 'menu.tools.queue', icon: ListOrdered },
      { id: 'tools.audit', key: 'menu.tools.audit', icon: ClipboardList },
      { id: 'tools.resync', key: 'menu.tools.resync', icon: RefreshCcw },
    ],
  },
  {
    id: 'settings',
    titleKey: 'menu.settings',
    accessKey: 'p',
    icon: Settings,
    items: [
      { id: 'settings.program', key: 'menu.settings.program', icon: Settings2 },
      { id: 'settings.connection', key: 'menu.settings.connection', icon: Globe },
      { id: 'settings.export', key: 'menu.settings.export', icon: Archive },
    ],
  },
  {
    id: 'help',
    titleKey: 'menu.help',
    accessKey: 'k',
    icon: CircleHelp,
    items: [
      { id: 'help.about', key: 'menu.help.about', icon: Info },
      { id: 'help.checkUpdate', key: 'menu.help.checkUpdate', icon: Download },
      { id: 'help.shortcuts', key: 'menu.help.shortcuts', icon: Keyboard },
      { id: 'file.diagnostics', key: 'menu.file.diagnostics', icon: Package },
    ],
  },
];

function collectActionIds(menus: TopMenuDef[]): string[] {
  const ids: string[] = [];
  const walk = (items: MenuItemDef[]) => {
    for (const item of items) {
      if (item.separator) continue;
      if (item.children?.length) {
        walk(item.children);
        continue;
      }
      if (!item.id.startsWith('_')) ids.push(item.id);
    }
  };
  for (const m of menus) walk(m.items);
  return [...new Set(ids)];
}

export const ACTION_IDS = collectActionIds(MENUS);