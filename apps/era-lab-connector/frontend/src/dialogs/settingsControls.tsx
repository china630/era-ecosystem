import type { ReactNode } from 'react';

/** Field kinds that must not render as bare text inputs (U3 guard). */
export type SettingsFieldKind =
  | 'tz'
  | 'number'
  | 'duration'
  | 'enum'
  | 'bool'
  | 'url'
  | 'path'
  | 'text'
  | 'pin';

export type SettingsFieldDef = {
  id: string;
  kind: SettingsFieldKind;
};

/** Declared settings schema for guard tests — keep in sync with settings dialogs. */
export const SETTINGS_FIELD_SCHEMA: SettingsFieldDef[] = [
  { id: 'language', kind: 'enum' },
  { id: 'timezone', kind: 'tz' },
  { id: 'scale', kind: 'enum' },
  { id: 'autostart', kind: 'bool' },
  { id: 'startMinimized', kind: 'bool' },
  { id: 'idDigits', kind: 'number' },
  { id: 'acceptPrefix', kind: 'bool' },
  { id: 'pin', kind: 'pin' },
  { id: 'eraApiUrl', kind: 'url' },
  { id: 'orgNo', kind: 'text' },
  { id: 'archiveHours', kind: 'duration' },
  { id: 'retainDays', kind: 'duration' },
  { id: 'checkoutGraceHours', kind: 'duration' },
  { id: 'exportDir', kind: 'path' },
  { id: 'logDir', kind: 'path' },
  { id: 'sendMode', kind: 'enum' },
];

export function controlTagForKind(kind: SettingsFieldKind): 'select' | 'input' | 'checkbox' | 'password' {
  switch (kind) {
    case 'tz':
    case 'enum':
      return 'select';
    case 'bool':
      return 'checkbox';
    case 'pin':
      return 'password';
    case 'number':
    case 'duration':
    case 'url':
    case 'path':
    case 'text':
    default:
      return 'input';
  }
}

export function inputTypeForKind(kind: SettingsFieldKind): string | undefined {
  switch (kind) {
    case 'number':
    case 'duration':
      return 'number';
    case 'url':
      return 'url';
    case 'pin':
      return 'password';
    case 'bool':
      return 'checkbox';
    default:
      return undefined;
  }
}

/** Forbidden: typed catalog fields rendered as generic text. */
export function isForbiddenTextControl(kind: SettingsFieldKind, tag: string, inputType?: string): boolean {
  if (kind === 'text') return false;
  if (kind === 'tz' || kind === 'enum') return tag !== 'select';
  if (kind === 'bool') return tag !== 'input' || inputType !== 'checkbox';
  if (kind === 'number' || kind === 'duration') return tag !== 'input' || inputType !== 'number';
  if (kind === 'url') return tag !== 'input' || (inputType !== 'url' && inputType !== 'text');
  if (kind === 'path') return tag !== 'input';
  if (kind === 'pin') return tag !== 'input' || inputType !== 'password';
  return false;
}

export function SettingsLabeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="settings-field">
      <span className="settings-field__label">{label}</span>
      <span className="settings-field__control">{children}</span>
    </label>
  );
}
