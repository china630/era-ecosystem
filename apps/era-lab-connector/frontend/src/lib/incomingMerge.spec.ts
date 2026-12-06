import { describe, expect, it } from 'vitest';
import type { PacketMeta, UnmatchedRow } from '../../bindings/era/lab-connector/internal/core/capture';
import { mergeRows } from './incomingMerge';

describe('mergeRows packetId dedupe', () => {
  it('keeps one row per packetId and prefers unmatched overlay', () => {
    const packetId = 'pkt-shared';
    const packets: PacketMeta[] = [
      {
        id: packetId,
        listener: 'lis-1',
        device: 'dev-a',
        transport: 'tcp',
        remoteIp: '127.0.0.1',
        size: 100,
        protocol: 'hl7',
        receivedAt: '2026-12-06T10:00:00.000Z',
        notes: {},
        complete: true,
        patientRaw: 'OLD',
      },
    ];
    const unmatched: UnmatchedRow[] = [
      {
        packetId,
        itemId: 'u-1',
        device: 'dev-b',
        receivedAt: '2026-12-06T11:00:00.000Z',
        reason: 'bad_id',
        patientRaw: 'P-123456',
        count: 2,
      },
    ];
    const rows = mergeRows(unmatched, packets, 'tests');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.packetId).toBe(packetId);
    expect(rows[0]?.status).toBe('unmatched');
    expect(rows[0]?.patientId).toBe('P-123456');
  });

  it('dedupes when only unmatched and packet lists share ids', () => {
    const unmatched: UnmatchedRow[] = [
      { packetId: 'a', itemId: '1', device: 'd', receivedAt: '2026-12-06T09:00:00.000Z', reason: 'x', count: 1 },
    ];
    const packets: PacketMeta[] = [
      {
        id: 'a',
        listener: 'l',
        device: 'd',
        transport: 'tcp',
        remoteIp: '1.1.1.1',
        size: 1,
        protocol: 'raw',
        receivedAt: '2026-12-06T08:00:00.000Z',
        notes: {},
        complete: false,
      },
      {
        id: 'b',
        listener: 'l',
        device: 'd',
        transport: 'tcp',
        remoteIp: '1.1.1.1',
        size: 1,
        protocol: 'raw',
        receivedAt: '2026-12-06T07:00:00.000Z',
        notes: {},
        complete: true,
      },
    ];
    const rows = mergeRows(unmatched, packets, 'tests');
    expect(rows.map((r) => r.packetId).sort()).toEqual(['a', 'b']);
  });

  it('does not mark a buffered packet as unmatched just because an id reason is set', () => {
    const packets: PacketMeta[] = [
      {
        id: 'buf',
        listener: 'l',
        device: 'd',
        transport: 'tcp',
        remoteIp: '127.0.0.1',
        size: 10,
        protocol: 'hl7',
        receivedAt: '2026-12-06T10:00:00.000Z',
        notes: {},
        complete: true,
        idReason: 'not_collected',
      },
    ];
    const rows = mergeRows([], packets, 'tests');
    expect(rows[0]?.status).toBe('buffer');
  });
});