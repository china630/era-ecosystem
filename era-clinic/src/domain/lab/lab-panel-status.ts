import { isLabBoardItem, type LabBoardItemShape } from "@/domain/lab/lab-order-lane";
import {
  assignRawsToPanelSlots,
  type PanelInstanceSlot,
  type RawAssignRow,
} from "@/domain/lab/lab-panel-instance";

export type PanelItemStatusName =
  | "WAITING"
  | "PARTIAL"
  | "READY"
  | "SENT"
  | "SENT_PARTIAL"
  | "NO_DEFINITION";

export type PanelStatusSnapshot = {
  status: PanelItemStatusName;
  expectedCount: number;
  receivedCount: number;
  missingCodes: string[];
};

export type PanelStatusCounts = {
  waiting: number;
  partial: number;
  ready: number;
  sent: number;
};

const DEAD_VALUE_STATES = new Set(["IGNORED", "CLOSED", "UNMATCHED"]);

export function rawCountsAsPanelValue(distState: string): boolean {
  return !DEAD_VALUE_STATES.has(distState);
}

export function parseFulfillRequiredCodes(
  fulfillRequiredCodesJson: string | null | undefined,
  fallback: string[],
): string[] {
  if (!fulfillRequiredCodesJson?.trim()) return fallback;
  try {
    const parsed = JSON.parse(fulfillRequiredCodesJson) as unknown;
    if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string" && x.trim())) {
      return parsed.map((x) => x.trim());
    }
  } catch {
    /* catalog text is not a code list */
  }
  return fallback;
}

/**
 * Panel status from required codes, sent LabResult codes, and codes that already have a value.
 * expectedCount 0 is NO_DEFINITION (catalog has no analyte list), never WAITING.
 */
export function computePanelStatus(
  requiredCodes: string[],
  resultCodes: string[],
  valueCodes: string[],
): PanelStatusSnapshot {
  const required = [...new Set(requiredCodes.map((c) => c.toUpperCase()).filter(Boolean))];
  const sent = new Set(resultCodes.map((c) => c.toUpperCase()).filter(Boolean));
  const valued = new Set(
    [...valueCodes, ...resultCodes].map((c) => c.toUpperCase()).filter(Boolean),
  );
  const expectedCount = required.length;
  if (expectedCount === 0) {
    return { status: "NO_DEFINITION", expectedCount: 0, receivedCount: 0, missingCodes: [] };
  }
  const receivedCount = required.filter((c) => valued.has(c)).length;
  const sentCount = required.filter((c) => sent.has(c)).length;
  const missingCodes = required.filter((c) => !valued.has(c));
  if (sentCount === expectedCount) {
    return { status: "SENT", expectedCount, receivedCount, missingCodes: [] };
  }
  if (sentCount > 0) {
    return { status: "SENT_PARTIAL", expectedCount, receivedCount, missingCodes };
  }
  if (receivedCount === 0) {
    return { status: "WAITING", expectedCount, receivedCount: 0, missingCodes };
  }
  if (receivedCount === expectedCount) {
    return { status: "READY", expectedCount, receivedCount, missingCodes: [] };
  }
  return { status: "PARTIAL", expectedCount, receivedCount, missingCodes };
}

/** String status for callers that only need the badge. */
export function computePanelItemStatus(
  requiredCodes: string[],
  resultCodes: string[],
  pendingAssignedCodes: string[],
): PanelItemStatusName {
  return computePanelStatus(requiredCodes, resultCodes, pendingAssignedCodes).status;
}

export type PlannedOrderItem = Omit<LabBoardItemShape, "results" | "diagnosticService"> & {
  id: string;
  sortOrder: number;
  serviceCode: string;
  results: Array<{ code: string }>;
  diagnosticService: {
    code?: string | null;
    kind?: string | null;
    menuSurface?: string | null;
    fulfillRequiredCodesJson?: string | null;
    modality?: { kind?: string | null } | null;
    analytes?: Array<{ code: string }>;
  } | null;
};

export type PlannedOrder = {
  id: string;
  createdAt: Date;
  status: string;
  patientRefId?: string;
  items: PlannedOrderItem[];
};

export type PlannedPanelSlot = {
  orderId: string;
  orderStatus: string;
  orderCreatedAt: Date;
  itemId: string;
  serviceCode: string;
  sortOrder: number;
  requiredCodes: string[];
  slot: PanelInstanceSlot;
  status: PanelStatusSnapshot;
};

export function requiredCodesForItem(item: PlannedOrderItem): string[] {
  const analytes = item.diagnosticService?.analytes ?? [];
  const all = analytes.map((a) => a.code).filter(Boolean);
  return parseFulfillRequiredCodes(item.diagnosticService?.fulfillRequiredCodesJson, all);
}

/** Shared slot assignment + status for the patient index and the patient detail. */
export function planPanelSlots(orders: PlannedOrder[], raws: RawAssignRow[]): PlannedPanelSlot[] {
  const open = [...orders].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const planned: PlannedPanelSlot[] = [];
  const slots: PanelInstanceSlot[] = [];

  for (const order of open) {
    const items = [...order.items].sort((a, b) => a.sortOrder - b.sortOrder);
    for (const item of items) {
      if (!isLabBoardItem(item)) continue;
      const requiredCodes = requiredCodesForItem(item);
      const slot: PanelInstanceSlot = {
        orderItemId: item.id,
        serviceCode: item.diagnosticService?.code ?? item.serviceCode,
        requiredCodes,
        resultByCode: new Map(
          item.results.map((r) => [r.code.toUpperCase(), { id: r.code, value: "", unit: null }]),
        ),
        assignedRawByCode: new Map(),
      };
      slots.push(slot);
      planned.push({
        orderId: order.id,
        orderStatus: order.status,
        orderCreatedAt: order.createdAt,
        itemId: item.id,
        serviceCode: slot.serviceCode,
        sortOrder: item.sortOrder,
        requiredCodes,
        slot,
        status: computePanelStatus(requiredCodes, [], []),
      });
    }
  }

  assignRawsToPanelSlots(raws, slots, slots);

  for (const row of planned) {
    const resultCodes = row.slot.resultByCode.size
      ? [...row.slot.resultByCode.keys()]
      : [];
    const pending = [...row.slot.assignedRawByCode.entries()]
      .filter(([, raw]) => rawCountsAsPanelValue(raw.distState))
      .map(([code]) => code);
    row.status = computePanelStatus(row.requiredCodes, resultCodes, pending);
  }
  return planned;
}

export function countsFromPlan(plan: PlannedPanelSlot[]): PanelStatusCounts {
  const counts: PanelStatusCounts = { waiting: 0, partial: 0, ready: 0, sent: 0 };
  for (const row of plan) {
    switch (row.status.status) {
      case "WAITING":
        counts.waiting += 1;
        break;
      case "PARTIAL":
      case "SENT_PARTIAL":
        counts.partial += 1;
        break;
      case "READY":
        counts.ready += 1;
        break;
      case "SENT":
        counts.sent += 1;
        break;
      default:
        break;
    }
  }
  return counts;
}

export const LAB_BOARD_SERVER_CAPABILITIES = ["board.panelStatus", "send-panels"] as const;
