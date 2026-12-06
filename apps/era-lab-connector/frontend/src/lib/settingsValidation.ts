/** Client-side gate for settings Ok/Apply (mirrors appconfig.Validate essentials). */
export function settingsFieldsValid(settings: unknown): boolean {
  if (!settings || typeof settings !== 'object') return false;
  const s = settings as Record<string, any>;
  const digits = Number(s.idRule?.digits ?? 6);
  if (!Number.isFinite(digits) || digits < 4 || digits > 12) return false;
  const url = String(s.era?.apiUrl || '').trim();
  if (!url) return true;
  try {
    const u = new URL(url);
    if (!u.hostname) return false;
    if (u.protocol === 'https:') return true;
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true;
    return false;
  } catch {
    return false;
  }
}

export function stableSettingsJSON(settings: unknown): string {
  if (!settings) return '';
  try {
    return JSON.stringify(settings);
  } catch {
    return '';
  }
}