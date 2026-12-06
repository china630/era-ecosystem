import { describe, expect, it } from 'vitest';
import { hasSendablePanels, panelsReadyToSend, panelsPartial, sendAllPlan, sortPanels, type BoardPanel } from './boardPanels';

describe('boardPanels', () => {
  const panels: BoardPanel[] = [
    { key: 'a', itemStatus: 'PARTIAL', orderCreatedAt: '2026-01-02T00:00:00Z' },
    { key: 'b', itemStatus: 'READY', orderCreatedAt: '2026-01-01T00:00:00Z', sendable: true, analytes: [{ rawResultId: 'r1' }] },
  ];

  it('sorts ready before partial', () => {
    const sorted = sortPanels(panels);
    expect(sorted[0].key).toBe('b');
  });

  it('bulk ready excludes partial unless opted in', () => {
    expect(panelsReadyToSend(panels)).toHaveLength(1);
    expect(panelsPartial(panels)).toHaveLength(1);
    const ready: BoardPanel = {
      key: 'b',
      itemStatus: 'READY',
      orderItemId: 'item-b',
      sendable: true,
      analytes: [{ rawResultId: 'r1' }],
    };
    const partial: BoardPanel = {
      key: 'c',
      itemStatus: 'PARTIAL',
      orderItemId: 'item-c',
      sendable: true,
      missingCodes: ['HGB'],
      analytes: [{ rawResultId: 'r9' }],
    };
    expect(sendAllPlan([ready, partial], false).items).toEqual([
      { labOrderItemId: 'item-b', rawResultIds: ['r1'] },
    ]);
    expect(sendAllPlan([ready, partial], true).items).toHaveLength(2);
    expect(hasSendablePanels([ready, partial])).toBe(true);
  });
});