import type { LabOrderStatus } from "@prisma/client";

export const DISTRIBUTOR_OPEN_STATUSES: LabOrderStatus[] = [
  "ORDERED",
  "COLLECTED",
  "IN_PROGRESS",
  "RESULT_READY",
];

type OrderItemShape = {
  id: string;
  sortOrder: number;
  serviceCode: string;
  diagnosticService: {
    code: string | null;
    analytes: Array<{ code: string }>;
  } | null;
  results: Array<{ code: string }>;
};

type OrderShape = {
  id: string;
  createdAt: Date;
  status: LabOrderStatus;
  items: OrderItemShape[];
};

export function findOrderItemForAnalyte(
  order: OrderShape,
  analyteCode: string,
): { item: OrderItemShape | null; ambiguous: boolean } {
  const upper = analyteCode.toUpperCase();
  const eligible = order.items
    .filter(
      (it) =>
        it.diagnosticService?.analytes.some((a) => a.code.toUpperCase() === upper) &&
        !it.results.some((r) => r.code.toUpperCase() === upper),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);
  if (eligible.length === 0) return { item: null, ambiguous: false };
  if (eligible.length === 1) return { item: eligible[0]!, ambiguous: false };
  const first = eligible[0]!;
  const sameSlot = eligible.filter((it) => it.sortOrder === first.sortOrder);
  if (sameSlot.length > 1) return { item: null, ambiguous: true };
  return { item: first, ambiguous: false };
}

export function pickOrderOldestFirst<T extends OrderShape>(
  candidates: T[],
): { order: T | null; ambiguous: boolean } {
  if (candidates.length === 0) return { order: null, ambiguous: false };
  if (candidates.length === 1) return { order: candidates[0]!, ambiguous: false };
  const sorted = [...candidates].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const oldest = sorted[0]!;
  const tieWindow = sorted.filter(
    (o) => Math.abs(o.createdAt.getTime() - oldest.createdAt.getTime()) < 60_000,
  );
  if (tieWindow.length > 1) return { order: null, ambiguous: true };
  return { order: oldest, ambiguous: false };
}

export function instanceNumberForItem(
  itemId: string,
  serviceCode: string,
  instances: Array<{ itemId: string; serviceCode: string; orderCreatedAt: Date; sortOrder: number }>,
): number {
  const same = instances
    .filter((i) => i.serviceCode === serviceCode)
    .sort(
      (a, b) =>
        a.orderCreatedAt.getTime() - b.orderCreatedAt.getTime() || a.sortOrder - b.sortOrder,
    );
  const idx = same.findIndex((i) => i.itemId === itemId);
  return idx >= 0 ? idx + 1 : 1;
}

export type RawAssignRow = {
  id: string;
  analyteCode: string | null;
  deviceCode: string;
  distState: string;
  supersededAt: Date | null;
  valueRaw: string;
  valueNorm: string | null;
  unitRaw: string | null;
  labResultId: string | null;
  observedAt: Date;
  receivedAt: Date;
  ambiguous?: boolean;
};

export type PanelInstanceSlot = {
  orderItemId: string;
  serviceCode: string;
  requiredCodes: string[];
  resultByCode: Map<string, { id: string; value: string; unit: string | null }>;
  assignedRawByCode: Map<string, RawAssignRow>;
};

/** Live raw that is not a sent LabResult and not an explicit ignore. */
const DEAD_SLOT_STATES = new Set(["IGNORED", "CLOSED", "UNMATCHED"]);

export function assignRawsToPanelSlots(
  raws: RawAssignRow[],
  slots: PanelInstanceSlot[],
  slotOrder: PanelInstanceSlot[],
): Map<string, RawAssignRow> {
  const byRawId = new Map<string, RawAssignRow>();
  const active = raws.filter((r) => !r.supersededAt && !r.labResultId);

  for (const raw of active) {
    const code = (raw.analyteCode ?? raw.deviceCode).toUpperCase();
    if (!code || DEAD_SLOT_STATES.has(raw.distState)) continue;

    if (raw.distState === "AMBIGUOUS" || raw.ambiguous) {
      byRawId.set(raw.id, { ...raw, ambiguous: true });
      continue;
    }

    const candidates = slotOrder.filter((slot) => {
      if (!slot.requiredCodes.some((c) => c.toUpperCase() === code)) return false;
      if (slot.resultByCode.has(code)) return false;
      if (slot.assignedRawByCode.has(code)) return false;
      return true;
    });

    if (candidates.length === 0) {
      byRawId.set(raw.id, { ...raw, ambiguous: false });
      continue;
    }

    const ordered = slotOrder.filter((s) =>
      candidates.some((c) => c.orderItemId === s.orderItemId),
    );
    // Same service (a repeat panel) keeps a single oldest empty slot.
    // Different services each receive the value.
    const seenService = new Set<string>();
    for (const slot of ordered) {
      if (seenService.has(slot.serviceCode)) continue;
      seenService.add(slot.serviceCode);
      slot.assignedRawByCode.set(code, raw);
    }
    byRawId.set(raw.id, raw);
  }

  return byRawId;
}