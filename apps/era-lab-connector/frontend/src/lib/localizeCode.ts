import { hasMsg, type MsgKey } from '../i18n';

const CODE_KEYS: Record<string, MsgKey> = {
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
  reviewed_changed: 'audit.event.reviewed_changed',
  ITEM_NOT_FOUND: 'code.ITEM_NOT_FOUND',
  RAW_NOT_FOUND: 'code.RAW_NOT_FOUND',
  ANALYTE_NOT_IN_PANEL: 'code.ANALYTE_NOT_IN_PANEL',
  AWAITING_PAYMENT: 'code.AWAITING_PAYMENT',
  PARTIAL_REQUIRES_CONFIRM: 'code.PARTIAL_REQUIRES_CONFIRM',
  RESULT_CONFLICT: 'code.RESULT_CONFLICT',
  NO_DEFINITION: 'board.itemStatus.noDefinition',
};

/** Human text for a server or connector code. The raw code is only a parenthetical fallback. */
export function localizeCode(
  _kind: string,
  code: string | undefined | null,
  tr: (k: MsgKey) => string,
): string {
  const raw = String(code || '').trim();
  if (!raw) return '';
  const invalid = raw.match(/^INVALID_STATE_(.+)$/);
  if (invalid) {
    return tr('code.INVALID_STATE' as MsgKey).replace('{state}', invalid[1] || '');
  }
  const key = CODE_KEYS[raw];
  if (key) {
    const text = tr(key);
    if (text && text !== key) return text;
  }
  for (const prefix of ['queue.status.', 'distState.', 'audit.event.']) {
    const candidate = `${prefix}${raw}`;
    if (!hasMsg(candidate)) continue;
    const text = tr(candidate as MsgKey);
    if (text && text !== candidate) return text;
  }
  return tr('code.unknown' as MsgKey).replace('{code}', raw);
}
