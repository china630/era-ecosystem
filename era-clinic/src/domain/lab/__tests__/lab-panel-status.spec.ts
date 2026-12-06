import { assignRawsToPanelSlots, type PanelInstanceSlot, type RawAssignRow } from "@/domain/lab/lab-panel-instance";
import {
  computePanelStatus,
  countsFromPlan,
  planPanelSlots,
  type PlannedOrder,
} from "@/domain/lab/lab-panel-status";

function raw(partial: Partial<RawAssignRow> & Pick<RawAssignRow, "id" | "distState" | "analyteCode">): RawAssignRow {
  return {
    deviceCode: partial.analyteCode ?? "X",
    supersededAt: null,
    valueRaw: "1",
    valueNorm: "1",
    unitRaw: null,
    labResultId: null,
    observedAt: new Date("2026-12-06T10:00:00Z"),
    receivedAt: new Date("2026-12-06T10:00:00Z"),
    ...partial,
  };
}

function codes(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `A${String(i + 1).padStart(2, "0")}`);
}

describe("computePanelStatus", () => {
  const required = codes(28);

  it("marks a full unsent panel READY, including STORED rows", () => {
    const snap = computePanelStatus(required, [], required);
    expect(snap.status).toBe("READY");
    expect(snap.receivedCount).toBe(28);
    expect(snap.expectedCount).toBe(28);
  });

  it("marks 27 of 28 PARTIAL", () => {
    const snap = computePanelStatus(required, [], required.slice(0, 27));
    expect(snap.status).toBe("PARTIAL");
    expect(snap.receivedCount).toBe(27);
    expect(snap.missingCodes).toEqual(["A28"]);
  });

  it("marks every required result SENT", () => {
    const snap = computePanelStatus(required, required, required);
    expect(snap.status).toBe("SENT");
  });

  it("marks an empty catalog NO_DEFINITION", () => {
    expect(computePanelStatus([], [], []).status).toBe("NO_DEFINITION");
  });
});

describe("planPanelSlots", () => {
  it("does not copy one raw onto a repeat of the same panel", () => {
    const slot = (id: string): PanelInstanceSlot => ({
      orderItemId: id,
      serviceCode: "CBC",
      requiredCodes: ["WBC"],
      resultByCode: new Map(),
      assignedRawByCode: new Map(),
    });
    const first = slot("item-1");
    const second = slot("item-2");
    assignRawsToPanelSlots(
      [raw({ id: "raw-a", analyteCode: "WBC", distState: "STORED", valueRaw: "4" })],
      [first, second],
      [first, second],
    );
    expect(first.assignedRawByCode.get("WBC")?.id).toBe("raw-a");
    expect(second.assignedRawByCode.has("WBC")).toBe(false);
  });

  it("copies one analyte onto every distinct ordered panel and keeps index counts aligned", () => {
    const orders: PlannedOrder[] = [
      {
        id: "o1",
        createdAt: new Date("2026-12-06T08:00:00Z"),
        status: "ORDERED",
        items: [
          {
            id: "bio",
            sortOrder: 1,
            serviceCode: "QAN-BIO",
            results: [],
            diagnosticService: {
              code: "QAN-BIO",
              kind: "lab_panel",
              menuSurface: "LAB",
              analytes: [{ code: "ALT" }],
            },
          },
          {
            id: "inf",
            sortOrder: 2,
            serviceCode: "QAN-INF",
            results: [],
            diagnosticService: {
              code: "QAN-INF",
              kind: "lab_panel",
              menuSurface: "LAB",
              analytes: [{ code: "ALT" }, { code: "CRP" }],
            },
          },
        ],
      },
    ];
    const plan = planPanelSlots(orders, [
      raw({ id: "alt", analyteCode: "ALT", distState: "AWAITING_SEND", valueRaw: "40" }),
    ]);
    expect(plan.find((p) => p.itemId === "bio")?.slot.assignedRawByCode.get("ALT")?.valueRaw).toBe("40");
    expect(plan.find((p) => p.itemId === "inf")?.slot.assignedRawByCode.get("ALT")?.valueRaw).toBe("40");
    expect(plan.find((p) => p.itemId === "bio")?.status).toMatchObject({
      status: "READY",
      receivedCount: 1,
      expectedCount: 1,
    });
    expect(plan.find((p) => p.itemId === "inf")?.status.status).toBe("PARTIAL");
    const counts = countsFromPlan(plan);
    expect(counts).toEqual({ waiting: 0, partial: 1, ready: 1, sent: 0 });
    expect(counts.ready).toBe(plan.filter((p) => p.status.status === "READY").length);
  });

  it("accepts STORED and PENDING as received values", () => {
    const required = ["WBC", "HGB"];
    const snap = computePanelStatus(required, [], ["WBC", "HGB"]);
    expect(snap).toMatchObject({ status: "READY", receivedCount: 2, expectedCount: 2 });
  });
});
