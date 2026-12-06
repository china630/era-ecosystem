import az from './az';
import ru from './ru';
import en from './en';
export type Lang = 'az' | 'ru' | 'en';
const dict = { az, ru, en } as const;
export type MsgKey = keyof typeof az;

export function hasMsg(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(dict.az, key)
    || Object.prototype.hasOwnProperty.call(dict.en, key)
    || Object.prototype.hasOwnProperty.call(dict.ru, key);
}
export function t(lang: Lang, key: MsgKey): string {
  const primary = dict[lang][key];
  if (typeof primary === 'string' && primary.length > 0) return primary;
  const en = dict.en[key];
  if (typeof en === 'string' && en.length > 0) return en;
  const az = dict.az[key];
  if (typeof az === 'string' && az.length > 0) return az;
  if (import.meta.env?.DEV || import.meta.env?.MODE === 'test') {
    console.error(`i18n missing: ${String(key)}`);
  }
  return '…';
}
