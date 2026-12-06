/** Mirror of internal/core/rules send-mode softness (AUTO < TECH_REVIEW < CAPTURE_ONLY). */

export type SendModeCode = 'AUTO_SEND' | 'TECH_REVIEW' | 'CAPTURE_ONLY';

const ORDER: SendModeCode[] = ['AUTO_SEND', 'TECH_REVIEW', 'CAPTURE_ONLY'];

export function normalizeSendMode(raw: string | undefined | null): SendModeCode {
  const m = String(raw || '').trim().toUpperCase();
  if (!m) return 'TECH_REVIEW';
  if (/AUTO|AUTO_SEND|AUTO_PUBLISH/.test(m)) return 'AUTO_SEND';
  if (/CAPTURE|RECEIVE_ONLY|YALNIZ/.test(m)) return 'CAPTURE_ONLY';
  if (/MANUAL|TECH_REVIEW/.test(m)) return 'TECH_REVIEW';
  return 'TECH_REVIEW';
}

export function softness(m: SendModeCode): number {
  return ORDER.indexOf(m);
}

export function effectiveSendMode(server: string | undefined | null, local: string | undefined | null): SendModeCode {
  const sRaw = String(server || '').trim();
  const lRaw = String(local || '').trim();
  if (!sRaw) {
    return lRaw ? normalizeSendMode(lRaw) : 'TECH_REVIEW';
  }
  const s = normalizeSendMode(sRaw);
  if (!lRaw) return s;
  const l = normalizeSendMode(lRaw);
  return softness(l) > softness(s) ? l : s;
}

/** Local may only tighten vs server; empty server allows any. CAPTURE only when includeCapture (tech mode). */
export function allowedLocalModes(server: string | undefined | null, includeCapture: boolean): SendModeCode[] {
  const sRaw = String(server || '').trim();
  const floor = sRaw ? softness(normalizeSendMode(sRaw)) : softness('AUTO_SEND');
  const out = ORDER.filter((m) => {
    if (softness(m) < floor) return false;
    if (m === 'CAPTURE_ONLY' && !includeCapture) return false;
    return true;
  });
  return out.length ? out : [normalizeSendMode(sRaw)];
}

export function sendModesMismatch(server: string | undefined | null, local: string | undefined | null): boolean {
  const sRaw = String(server || '').trim();
  const lRaw = String(local || '').trim();
  if (!sRaw || !lRaw) return false;
  return normalizeSendMode(sRaw) !== normalizeSendMode(lRaw);
}
