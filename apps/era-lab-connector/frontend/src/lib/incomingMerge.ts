import type { PacketMeta, UnmatchedRow } from '../../bindings/era/lab-connector/internal/core/capture';
import type { IncomingRow, IncomingStatus } from '../screens/IncomingScreen';

const OPERATOR_UNMATCHED = new Set([
  'no_id',
  'bad_id',
  'bad_format',
  'no_codes',
  'rejected_code',
  'unknown_test',
  'crc_bad',
]);

export function isOperatorUnmatchedReason(reason: string | undefined | null): boolean {
  return OPERATOR_UNMATCHED.has(String(reason || '').trim());
}

function inferStatusFromUnmatched(u: UnmatchedRow): IncomingStatus {
  if (u.autoArchived || u.status === 'archived' || u.closeReason === 'moved_to_board') return 'archive';
  if (u.closeReason && u.closeReason !== 'moved_to_board') return 'archive';
  if (u.deliveredEra) return 'sent';
  if (!isOperatorUnmatchedReason(u.reason)) return 'buffer';
  return 'unmatched';
}

function previewFromUnmatched(u: UnmatchedRow, testsLabel: string): string {
  const parts: string[] = [];
  if (u.rawName) parts.push(u.rawName);
  if (u.count > 0) parts.push(`${u.count} ${testsLabel}`);
  return parts.join(' · ') || u.reason || '—';
}

function mapUnmatched(u: UnmatchedRow, testsLabel: string): IncomingRow {
  const pid = u.pidCurrent || u.patientRaw || '';
  return {
    id: u.itemId || u.packetId,
    packetId: u.packetId,
    receivedAt: u.receivedAt,
    device: u.device,
    deviceDisplayName: u.device,
    patientId: pid,
    patientRaw: u.patientRaw,
    status: inferStatusFromUnmatched(u),
    preview: previewFromUnmatched(u, testsLabel),
    pipeline: {
      receivedAt: u.receivedAt,
      parsedAt: u.receivedAt,
      stopReason: u.reason,
    },
  };
}

function mapPacket(p: PacketMeta): IncomingRow | null {
  if (p.kind && p.kind !== 'result' && p.kind !== '') return null;
  const pid = p.patientId || p.patientRaw || p.notes?.patientId || '';
  let status: IncomingStatus = 'buffer';
  if (p.idStatus === 'bad' || isOperatorUnmatchedReason(p.idReason)) status = 'unmatched';
  else if (!p.complete) status = 'pending';
  const previewParts = [p.notes?.testName, p.notes?.screenValue].filter(Boolean);
  return {
    id: p.id,
    packetId: p.id,
    receivedAt: p.receivedAt,
    device: p.device || p.listener,
    deviceDisplayName: p.device || p.listener,
    patientId: pid,
    patientRaw: p.patientRaw,
    status,
    preview: previewParts.join(' · ') || (p.complete ? 'OK' : '…'),
    pipeline: {
      receivedAt: p.receivedAt,
      parsedAt: p.receivedAt,
    },
  };
}

/** Merge unmatched queue rows with capture packets; one row per packetId (unmatched wins fields). */
export function mergeRows(unmatched: UnmatchedRow[], packets: PacketMeta[], testsLabel: string): IncomingRow[] {
  const byPacket = new Map<string, IncomingRow>();
  for (const p of packets) {
    const row = mapPacket(p);
    if (row) byPacket.set(row.packetId, row);
  }
  for (const u of unmatched) {
    const row = mapUnmatched(u, testsLabel);
    const existing = byPacket.get(row.packetId);
    if (existing) {
      byPacket.set(row.packetId, {
        ...existing,
        ...row,
        preview: row.preview || existing.preview,
        pipeline: { ...existing.pipeline, ...row.pipeline },
      });
    } else {
      byPacket.set(row.packetId, row);
    }
  }
  return [...byPacket.values()].sort(
    (a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime(),
  );
}