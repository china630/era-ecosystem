import type { LabOrderStatus, LabResultFlag, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { labCollectDenied, labResultsDenied } from "@/lib/lab-order-status-gates";
import { enrichResultLines } from "@/lib/lab-result-flags";

export type ApplyRawInput = {
  organizationId: string;
  raw: {
    id: string;
    valueRaw: string;
    valueNorm: string;
    unitRaw: string | null;
    source: string;
    lisDeviceId: string | null;
    enteredByUserId: string | null;
    observedAt: Date;
  };
  labOrderItemId: string;
  analyteCode: string;
};

export type ApplyRawResult =
  | { outcome: "created"; labResultId: string }
  | { outcome: "noop"; labResultId: string }
  | { outcome: "conflict"; labResultId: string };

export type LabApplyTx = {
  labResult: typeof prisma.labResult;
  labRawResult: typeof prisma.labRawResult;
};

export async function applyRawToItem(
  tx: LabApplyTx,
  input: ApplyRawInput,
): Promise<ApplyRawResult> {
  const existing = await tx.labResult.findUnique({
    where: {
      labOrderItemId_code: { labOrderItemId: input.labOrderItemId, code: input.analyteCode },
    },
  });
  if (existing) {
    if (existing.value === input.raw.valueNorm) {
      await tx.labRawResult.update({
        where: { id: input.raw.id },
        data: {
          analyteCode: input.analyteCode,
          valueNorm: input.raw.valueNorm,
          distState: "DISTRIBUTED",
          labResultId: existing.id,
          distributedAt: new Date(),
        },
      });
      return { outcome: "noop", labResultId: existing.id };
    }
    await tx.labRawResult.update({
      where: { id: input.raw.id },
      data: {
        analyteCode: input.analyteCode,
        valueNorm: input.raw.valueNorm,
        distState: "CONFLICT",
        conflictLabResultId: existing.id,
      },
    });
    return { outcome: "conflict", labResultId: existing.id };
  }

  const flag: LabResultFlag = "NORMAL";
  const created = await tx.labResult.create({
    data: {
      organizationId: input.organizationId,
      labOrderItemId: input.labOrderItemId,
      code: input.analyteCode,
      value: input.raw.valueNorm,
      valueRaw: input.raw.valueRaw,
      rawResultId: input.raw.id,
      unit: input.raw.unitRaw,
      flag,
      entrySource: input.raw.source === "MANUAL" ? "MANUAL" : "LIS",
      lisDeviceId: input.raw.lisDeviceId,
      enteredByUserId: input.raw.enteredByUserId,
    },
  });

  await tx.labRawResult.update({
    where: { id: input.raw.id },
    data: {
      analyteCode: input.analyteCode,
      valueNorm: input.raw.valueNorm,
      distState: "DISTRIBUTED",
      labResultId: created.id,
      distributedAt: new Date(),
    },
  });

  return { outcome: "created", labResultId: created.id };
}

type OrderWithItems = Prisma.LabOrderGetPayload<{
  include: {
    items: {
      include: {
        diagnosticService: { include: { analytes: true } };
        results: true;
      };
    };
  };
}>;

export { computePanelItemStatus } from "@/domain/lab/lab-panel-status";

/** Advance order status after LabResult rows change (manual send or auto distribute). */
export async function syncOrderStatusAfterResults(
  orderId: string,
  tx?: Prisma.TransactionClient,
): Promise<LabOrderStatus | null> {
  const db = tx ?? prisma;
  const order = await db.labOrder.findFirst({
    where: { id: orderId },
    include: {
      items: {
        include: {
          diagnosticService: { include: { analytes: true } },
          results: true,
        },
      },
    },
  });
  if (!order) return null;

  let anyResult = false;
  let allItemsComplete = true;
  for (const item of order.items) {
    const required = item.diagnosticService?.analytes.map((a) => a.code) ?? [];
    if (required.length === 0) continue;
    const have = new Set(item.results.map((r) => r.code.toUpperCase()));
    if (have.size > 0) anyResult = true;
    if (!required.every((c) => have.has(c.toUpperCase()))) {
      allItemsComplete = false;
    }
  }

  if (!anyResult) return order.status;

  let nextStatus: LabOrderStatus = order.status;
  if (allItemsComplete) {
    nextStatus = "RESULT_READY";
  } else if (order.status === "ORDERED" || order.status === "COLLECTED") {
    nextStatus = "IN_PROGRESS";
  } else if (order.status === "RESULT_READY" && !allItemsComplete) {
    nextStatus = "IN_PROGRESS";
  }

  if (order.status === "ORDERED" && !labCollectDenied(order.status)) {
    await db.labOrder.update({
      where: { id: order.id },
      data: { status: "COLLECTED", collectedAt: order.collectedAt ?? new Date() },
    });
  }

  const lines = order.items.flatMap((it) =>
    it.results.map((r) => ({ code: r.code, value: r.value, flag: r.flag })),
  );
  const resultJson =
    nextStatus === "RESULT_READY" || order.resultJson
      ? JSON.stringify(enrichResultLines(lines))
      : order.resultJson;

  if (nextStatus !== order.status || (nextStatus === "RESULT_READY" && !labResultsDenied(nextStatus))) {
    await db.labOrder.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        ...(nextStatus === "RESULT_READY" ? { resultJson } : {}),
      },
    });
  }

  return nextStatus;
}

export async function loadOrderWithItems(orderId: string): Promise<OrderWithItems | null> {
  return prisma.labOrder.findFirst({
    where: { id: orderId },
    include: {
      items: {
        include: {
          diagnosticService: { include: { analytes: true } },
          results: true,
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  });
}