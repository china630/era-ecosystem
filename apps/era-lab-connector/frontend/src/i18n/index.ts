import az from './az';
import ru from './ru';
import en from './en';
export type Lang = 'az' | 'ru' | 'en';
const dict = { az, ru, en } as const;
export type MsgKey = keyof typeof az;
export function t(lang: Lang, key: MsgKey): string {
  return (dict[lang][key] ?? dict.en[key] ?? String(key)) as string;
}
