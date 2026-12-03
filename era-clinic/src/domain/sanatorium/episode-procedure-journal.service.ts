import { prisma } from "@/lib/prisma";

export type EpisodeProcedureJournalActor = {
  id: string;
  fullName: string | null;
  login: string | null;
};

export type EpisodeProcedureJournalRow = {
  id: string;
  at: string;
  kind: string;
  summary: string;
  procedureOrderId: string | null;
  procedureName: string | null;
  procedureCode: string | null;
  ymd: string | null;
  actor: EpisodeProcedureJournalActor | null;
};

/** Episode-level audit actions that belong on the SA procedure feed. */
export const EPISODE_PROCEDURE_AUDIT_ACTIONS = [
  "package_assign",
  "package_assign_failed",
  "package_apply",
] as const;

function actorFromUser(
  row: { id: string; fullName: string | null; login: string | null } | null | undefined,
): EpisodeProcedureJournalActor | null {
  if (!row) return null;
  return { id: row.id, fullName: row.fullName ?? null, login: row.login ?? null };
}

function bakuYmd(d: Date | null | undefined): string | null {
  if (!d) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function parseJson(raw: string | null | undefined): Record<string, unknown> {
  try {
    return JSON.parse(raw || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Locale-neutral facts only — UI kind label carries the verb. */
function packageAssignSummary(changes: Record<string, unknown>): string {
  if (typeof changes.summary === "string" && changes.summary.trim()) {
    return changes.summary.trim();
  }
  const placed = Number(changes.placed ?? NaN);
  const missCount = Number(changes.missCount ?? NaN);
  const parts: string[] = [];
  if (Number.isFinite(placed)) parts.push(`${placed}`);
  if (Number.isFinite(missCount)) parts.push(`−${missCount}`);
  return parts.length > 0 ? parts.join(" / ") : "";
}

/**
 * Newest first. Stable on equal timestamps by id.
 * Exported for unit tests.
 */
export function mergeAndLimitJournalRows(
  rows: EpisodeProcedureJournalRow[],
  limit: number,
): EpisodeProcedureJournalRow[] {
  const capped = Math.min(Math.max(limit, 1), 200);
  return [...rows]
    .sort((a, b) => {
      const byAt = b.at.localeCompare(a.at);
      if (byAt !== 0) return byAt;
      return b.id.localeCompare(a.id);
    })
    .slice(0, capped);
}

type OrderLite = {
  id: string;
  procedureCode: string;
  procedureName: string;
  scheduledAt: Date;
  inPackage: boolean;
  assignBatchId: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
  confirmedByUserId: string | null;
  checkedInAt: Date | null;
  checkedInByUserId: string | null;
  completedAt: Date | null;
  completedByUserId: string | null;
  cancelledAt: Date | null;
  cancelledByUserId: string | null;
  cancelReason: string | null;
  noShowAt: Date | null;
  noShowByUserId: string | null;
  paidAt: Date | null;
  paidByUserId: string | null;
};

/** Build synthetic lifecycle rows from order timestamps (no Layer B required). */
export function lifecycleRowsFromOrder(
  order: OrderLite,
  userMap: Map<string, { id: string; fullName: string | null; login: string | null }>,
): EpisodeProcedureJournalRow[] {
  const ymd = bakuYmd(order.scheduledAt);
  const name = order.procedureName;
  const code = order.procedureCode;
  const rows: EpisodeProcedureJournalRow[] = [];

  const base = {
    procedureOrderId: order.id,
    procedureName: name,
    procedureCode: code,
    ymd,
  } as const;

  // Package batch covered by episode package_assign — skip noisy created for in-package.
  const skipCreated = order.inPackage && Boolean(order.assignBatchId);
  if (!skipCreated) {
    rows.push({
      id: `lifecycle:${order.id}:created`,
      at: order.createdAt.toISOString(),
      kind: "order_created",
      summary: "",
      actor: null,
      ...base,
    });
  }
  if (order.confirmedAt) {
    rows.push({
      id: `lifecycle:${order.id}:confirmed`,
      at: order.confirmedAt.toISOString(),
      kind: "confirmed",
      summary: "",
      actor: actorFromUser(userMap.get(order.confirmedByUserId ?? "")),
      ...base,
    });
  }
  if (order.checkedInAt) {
    rows.push({
      id: `lifecycle:${order.id}:checked_in`,
      at: order.checkedInAt.toISOString(),
      kind: "checked_in",
      summary: "",
      actor: actorFromUser(userMap.get(order.checkedInByUserId ?? "")),
      ...base,
    });
  }
  if (order.completedAt) {
    rows.push({
      id: `lifecycle:${order.id}:completed`,
      at: order.completedAt.toISOString(),
      kind: "completed",
      summary: "",
      actor: actorFromUser(userMap.get(order.completedByUserId ?? "")),
      ...base,
    });
  }
  if (order.cancelledAt) {
    rows.push({
      id: `lifecycle:${order.id}:cancelled`,
      at: order.cancelledAt.toISOString(),
      kind: "cancelled",
      summary: order.cancelReason?.trim() || "",
      actor: actorFromUser(userMap.get(order.cancelledByUserId ?? "")),
      ...base,
    });
  }
  if (order.noShowAt) {
    rows.push({
      id: `lifecycle:${order.id}:no_show`,
      at: order.noShowAt.toISOString(),
      kind: "no_show",
      summary: "",
      actor: actorFromUser(userMap.get(order.noShowByUserId ?? "")),
      ...base,
    });
  }
  if (order.paidAt) {
    rows.push({
      id: `lifecycle:${order.id}:paid`,
      at: order.paidAt.toISOString(),
      kind: "paid",
      summary: "",
      actor: actorFromUser(userMap.get(order.paidByUserId ?? "")),
      ...base,
    });
  }
  return rows;
}

export async function listEpisodeProcedureJournal(
  episodeId: string,
  limit = 100,
): Promise<EpisodeProcedureJournalRow[]> {
  const orders = await prisma.procedureOrder.findMany({
    where: { clinicalEpisodeId: episodeId },
    select: {
      id: true,
      procedureCode: true,
      procedureName: true,
      scheduledAt: true,
      inPackage: true,
      assignBatchId: true,
      createdAt: true,
      confirmedAt: true,
      confirmedByUserId: true,
      checkedInAt: true,
      checkedInByUserId: true,
      completedAt: true,
      completedByUserId: true,
      cancelledAt: true,
      cancelledByUserId: true,
      cancelReason: true,
      noShowAt: true,
      noShowByUserId: true,
      paidAt: true,
      paidByUserId: true,
    },
    orderBy: { scheduledAt: "asc" },
  });
  const orderIds = orders.map((o) => o.id);
  const orderById = new Map(orders.map((o) => [o.id, o]));

  const [episodeAudits, orderAudits] = await Promise.all([
    prisma.satelliteAuditLog.findMany({
      where: {
        entityType: "ClinicalEpisode",
        entityId: episodeId,
        action: { in: [...EPISODE_PROCEDURE_AUDIT_ACTIONS] },
      },
      orderBy: { createdAt: "desc" },
      take: 80,
    }),
    orderIds.length === 0
      ? Promise.resolve([])
      : prisma.satelliteAuditLog.findMany({
          where: {
            entityType: "ProcedureOrder",
            entityId: { in: orderIds },
            action: "roster_reseat",
          },
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
  ]);

  const userIds = [
    ...episodeAudits.map((r) => r.userId),
    ...orderAudits.map((r) => r.userId),
    ...orders.flatMap((o) => [
      o.confirmedByUserId,
      o.checkedInByUserId,
      o.completedByUserId,
      o.cancelledByUserId,
      o.noShowByUserId,
      o.paidByUserId,
    ]),
  ];
  const uniqueUserIds = [...new Set(userIds.filter((id): id is string => Boolean(id)))];
  const users =
    uniqueUserIds.length === 0
      ? []
      : await prisma.user.findMany({
          where: { id: { in: uniqueUserIds } },
          select: { id: true, fullName: true, login: true },
        });
  const userMap = new Map(users.map((u) => [u.id, u]));

  const rows: EpisodeProcedureJournalRow[] = [];

  for (const row of episodeAudits) {
    const changes = parseJson(row.changesJson);
    const kind = row.action;
    let summary =
      typeof changes.summary === "string" && changes.summary.trim()
        ? changes.summary.trim()
        : "";
    if (kind === "package_assign" || kind === "package_assign_failed") {
      summary = packageAssignSummary(changes);
    }
    rows.push({
      id: `audit:${row.id}`,
      at: row.createdAt.toISOString(),
      kind,
      summary,
      procedureOrderId: null,
      procedureName: null,
      procedureCode: null,
      ymd: null,
      actor: actorFromUser(userMap.get(row.userId ?? "")),
    });
  }

  for (const row of orderAudits) {
    const order = orderById.get(row.entityId);
    const changes = parseJson(row.changesJson);
    const miss = Boolean(changes.miss);
    const kind = miss ? "roster_reseat_miss" : "roster_reseat";
    const reason =
      typeof changes.missReason === "string" ? changes.missReason.trim() : "";
    rows.push({
      id: `audit:${row.id}`,
      at: row.createdAt.toISOString(),
      kind,
      summary: reason,
      procedureOrderId: order?.id ?? row.entityId,
      procedureName: order?.procedureName ?? null,
      procedureCode: order?.procedureCode ?? null,
      ymd: order ? bakuYmd(order.scheduledAt) : null,
      actor: actorFromUser(userMap.get(row.userId ?? "")),
    });
  }

  for (const order of orders) {
    rows.push(...lifecycleRowsFromOrder(order, userMap));
  }

  return mergeAndLimitJournalRows(rows, limit);
}
