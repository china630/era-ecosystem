import type { MsgKey } from '../i18n';

const REASON_KEYS: Record<string, MsgKey> = {
  no_id: 'reason_no_id',
  bad_format: 'reason_bad_format',
  bad_id: 'reason_bad_id',
  no_patient_orders: 'reason_no_patient_orders',
  no_order: 'reason_no_patient_orders',
  not_collected: 'reason_not_collected',
  no_matching_service: 'reason_no_matching_service',
  ambiguous_order: 'reason_ambiguous_order',
  waiting_session: 'reason_waiting_session',
  waiting_network: 'reason_waiting_network',
  waiting_approval: 'reason_waiting_approval',
  rejected_code: 'reason_rejected_code',
  unknown_test: 'reason_unknown_test',
  send_failed: 'reason_send_failed',
  crc_bad: 'reason_crc_bad',
  held: 'reason_held',
};

export function formatUnmatchedReason(
  reason: string,
  rawName: string | undefined,
  tr: (k: MsgKey) => string,
): string {
  const code = (reason || '').trim();
  const key = REASON_KEYS[code];
  if (key) {
    let text = tr(key);
    if ((code === 'unknown_test' || code === 'rejected_code') && rawName) {
      text = `${text}: ${rawName}`;
    }
    return text;
  }
  return tr('reason_unknown').replace('{code}', code || '?');
}

export function mapLabOrdersError(error: string | undefined, tr: (k: MsgKey) => string, offline?: boolean, cachedAt?: string): string {
  if (!error) return '';
  const low = error.toLowerCase();
  if (low.includes('401') || low.includes('unauthorized')) return tr('errLogin');
  if (low.includes('403') || low.includes('forbidden')) return tr('errForbidden');
  if (offline && cachedAt) return `${tr('offlineBanner')} ${cachedAt}`;
  if (low.includes('network') || low.includes('timeout') || low.includes('dial') || low.includes('eof')) return tr('errNetwork');
  return error;
}