/** Patient board panel send helpers (v0.4.6). */

export type PanelItemStatus = 'WAITING' | 'PARTIAL' | 'READY' | 'SENT' | 'SENT_PARTIAL' | 'NO_DEFINITION';

export const BOARD_PANEL_STATUS_CAP = 'board.panelStatus';

export type BoardAnalyteRow = {
  code?: string;
  labelAz?: string;
  labelRu?: string;
  labelEn?: string;
  value?: string | null;
  valueRaw?: string | null;
  unitDisplay?: string | null;
  distState?: string | null;
  rawResultId?: string | null;
  labResultId?: string | null;
  ambiguous?: boolean;
  valueType?: string | null;
  refText?: string | null;
  refRaw?: string | null;
  decimals?: number | null;
  conflict?: false | { incoming?: { rawResultId?: string } };
};

export type BoardPanel = {
  key?: string;
  serviceCode?: string;
  titleAz?: string;
  titleRu?: string;
  titleEn?: string;
  orderId?: string | null;
  orderStatus?: string | null;
  orderItemId?: string | null;
  orderCreatedAt?: string | null;
  instanceNo?: number;
  isRepeat?: boolean;
  itemStatus?: PanelItemStatus | string;
  sendable?: boolean;
  missingCodes?: string[];
  expectedCount?: number;
  receivedCount?: number;
  laneKind?: string;
  catalogUndefined?: boolean;
  sampleNotMarked?: boolean;
  ambiguous?: boolean;
  analytes?: BoardAnalyteRow[];
};

export type BoardDetailCaps = {
  serverCapabilities?: string[];
};

export function panelTitle(panel: BoardPanel, lang: 'az' | 'ru' | 'en'): string {
  if (lang === 'az' && panel.titleAz) return panel.titleAz;
  if (lang === 'ru' && panel.titleRu) return panel.titleRu;
  return panel.titleEn || panel.serviceCode || panel.key || '—';
}

export function panelSortRank(status: string | undefined): number {
  switch (status) {
    case 'READY':
      return 0;
    case 'PARTIAL':
    case 'SENT_PARTIAL':
      return 1;
    case 'WAITING':
      return 2;
    case 'SENT':
      return 3;
    default:
      return 4;
  }
}

export function sortPanels(panels: BoardPanel[]): BoardPanel[] {
  return [...panels].sort((a, b) => {
    const ra = panelSortRank(String(a.itemStatus || ''));
    const rb = panelSortRank(String(b.itemStatus || ''));
    if (ra !== rb) return ra - rb;
    const ta = a.orderCreatedAt ? Date.parse(a.orderCreatedAt) : 0;
    const tb = b.orderCreatedAt ? Date.parse(b.orderCreatedAt) : 0;
    return ta - tb;
  });
}

export function boardSupportsPanelStatus(board: BoardDetailCaps | null | undefined): boolean {
  return Boolean(board?.serverCapabilities?.includes(BOARD_PANEL_STATUS_CAP));
}

/** Server counts. Old payloads without the fields show an em dash, not a client guess. */
export function panelFraction(panel: BoardPanel): string {
  if (typeof panel.expectedCount === 'number' && typeof panel.receivedCount === 'number') {
    return `${panel.receivedCount}/${panel.expectedCount}`;
  }
  return '—';
}

export function collectSendableRawIds(panel: BoardPanel): string[] {
  const out: string[] = [];
  for (const a of panel.analytes || []) {
    if (a.labResultId) continue;
    if (a.rawResultId) out.push(a.rawResultId);
  }
  return out;
}

export function panelsReadyToSend(panels: BoardPanel[]): BoardPanel[] {
  return panels.filter((p) => p.itemStatus === 'READY' && (p.sendable || collectSendableRawIds(p).length > 0));
}

export function panelsPartial(panels: BoardPanel[]): BoardPanel[] {
  return panels.filter((p) => p.itemStatus === 'PARTIAL' || p.itemStatus === 'SENT_PARTIAL');
}

export function canSendPanel(panel: BoardPanel, serverReady = true): boolean {
  if (!serverReady) return false;
  const st = panel.itemStatus;
  if (!st || st === 'WAITING' || st === 'SENT' || st === 'NO_DEFINITION') return false;
  return Boolean(panel.sendable || st === 'READY' || st === 'PARTIAL' || st === 'SENT_PARTIAL');
}

export function sendAllPlan(panels: BoardPanel[], allowPartial: boolean): {
  ready: BoardPanel[];
  partial: BoardPanel[];
  items: Array<{ labOrderItemId: string; rawResultIds: string[] }>;
} {
  const ready = panelsReadyToSend(panels);
  const partial = panelsPartial(panels).filter((p) => collectSendableRawIds(p).length > 0);
  const chosen = allowPartial ? [...ready, ...partial] : ready;
  const items = chosen
    .map((p) => ({
      labOrderItemId: String(p.orderItemId || ''),
      rawResultIds: collectSendableRawIds(p),
    }))
    .filter((it) => it.labOrderItemId && it.rawResultIds.length > 0);
  return { ready, partial, items };
}

export function hasSendablePanels(panels: BoardPanel[]): boolean {
  return panels.some((p) => canSendPanel(p) && collectSendableRawIds(p).length > 0);
}