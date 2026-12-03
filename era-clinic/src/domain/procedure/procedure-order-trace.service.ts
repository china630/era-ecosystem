import { prisma } from "@/lib/prisma";

export type ProcedureOrderTraceActor = {
  id: string;
  fullName: string | null;
  login: string | null;
};

export type ProcedureOrderTraceEvent = {
  at: string;
  kind: string;
  label: string;
  actor: ProcedureOrderTraceActor | null;
  detail: Record<string, unknown> | null;
};

export type ProcedureOrderSeatMiss = {
  ymd: string;
  procedureCode: string;
  procedureName: string | null;
  reason: string;
};

export type ProcedureOrderTrace = {
  orderId: string;
  provenance: {
    createdAt: string;
    confirmedAt: string | null;
    confirmedBy: ProcedureOrderTraceActor | null;
    prescribedBy: { id: string; fullName: string; code: string | null } | null;
    source: "package" | "paid_extra" | "unknown";
    inPackage: boolean;
    packageQuotaCode: string | null;
    assignBatchId: string | null;
    batchSiblingCount: number | null;
    batchIndex: number | null;
  };
  seating: {
    cabinCode: string | null;
    cabinName: string | null;
    staffName: string | null;
    staffAssigned: boolean;
    preferredPractitionerName: string | null;
    seatTone: "green" | "yellow" | "red";
  };
  assignOutcome: {
    at: string | null;
    actor: ProcedureOrderTraceActor | null;
    placed: number | null;
    missCount: number | null;
    startHour: number | null;
    lineCount: number | null;
    misses: ProcedureOrderSeatMiss[];
    thisOrderPlaced: boolean | null;
    thisYmdMiss: ProcedureOrderSeatMiss | null;
  } | null;
  lifecycle: {
    status: string;
    checkedInAt: string | null;
    checkedInBy: ProcedureOrderTraceActor | null;
    completedAt: string | null;
    completedBy: ProcedureOrderTraceActor | null;
    cancelledAt: string | null;
    cancelledBy: ProcedureOrderTraceActor | null;
    cancelReason: string | null;
    noShowAt: string | null;
    noShowBy: ProcedureOrderTraceActor | null;
    paidAt: string | null;
    paidBy: ProcedureOrderTraceActor | null;
  };
  events: ProcedureOrderTraceEvent[];
};

function actorFromUser(
  row: { id: string; fullName: string | null; login: string | null } | null | undefined,
): ProcedureOrderTraceActor | null {
  if (!row) return null;
  return { id: row.id, fullName: row.fullName ?? null, login: row.login ?? null };
}

function usersByIds(ids: Array<string | null | undefined>) {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) {
    return Promise.resolve(new Map<string, { id: string; fullName: string | null; login: string | null }>());
  }
  return prisma.user
    .findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true, login: true },
    })
    .then((rows) => new Map(rows.map((row) => [row.id, row])));
}

function parseMisses(raw: unknown): ProcedureOrderSeatMiss[] {
  if (!Array.isArray(raw)) return [];
  const out: ProcedureOrderSeatMiss[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const ymd = typeof r.ymd === "string" ? r.ymd : "";
    const procedureCode = typeof r.procedureCode === "string" ? r.procedureCode : "";
    if (!ymd && !procedureCode) continue;
    out.push({
      ymd,
      procedureCode,
      procedureName: typeof r.procedureName === "string" ? r.procedureName : null,
      reason: typeof r.reason === "string" ? r.reason : "unknown",
    });
  }
  return out;
}

function eventLabel(kind: string, detail: Record<string, unknown> | null): string {
  switch (kind) {
    case "created":
      return "Order created";
    case "confirmed":
      return "Confirmed / Saxla";
    case "package_assign":
      return "Package assign";
    case "roster_reseat":
      return "Roster reseat";
    case "roster_reseat_miss":
      return "Roster reseat miss";
    case "checked_in":
      return "Check-in";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    case "no_show":
      return "No-show";
    case "paid":
      return "Paid";
    case "http":
      return typeof detail?.action === "string" ? `HTTP ${detail.action}` : "HTTP mutation";
    default:
      return kind;
  }
}

export async function getProcedureOrderTrace(
  orderId: string,
): Promise<ProcedureOrderTrace | null> {
  const order = await prisma.procedureOrder.findUnique({
    where: { id: orderId },
    include: {
      resource: { select: { code: true, name: true } },
      prescribedByPractitioner: { select: { id: true, fullName: true, code: true } },
      preferredPractitioner: { select: { fullName: true } },
      allocations: {
        where: { role: "STAFF" },
        select: { practitionerId: true, practitioner: { select: { fullName: true } } },
        take: 1,
      },
    },
  });
  if (!order) return null;

  const staffAlloc = order.allocations[0];
  const staffName = staffAlloc?.practitioner?.fullName?.trim() || null;
  const staffAssigned = Boolean(staffAlloc?.practitionerId);
  const cabinCode = order.resource?.code ?? null;
  const cabinName = order.resource?.name ?? null;
  let seatTone: "green" | "yellow" | "red" = "green";
  if (!cabinCode && !staffAssigned) seatTone = "red";
  else if (!staffAssigned || !cabinCode) seatTone = "yellow";

  let batchSiblingCount: number | null = null;
  let batchIndex: number | null = null;
  if (order.assignBatchId) {
    const siblings = await prisma.procedureOrder.findMany({
      where: { assignBatchId: order.assignBatchId },
      select: { id: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
    batchSiblingCount = siblings.length;
    const idx = siblings.findIndex((row) => row.id === order.id);
    batchIndex = idx >= 0 ? idx + 1 : null;
  }

  const userMap = await usersByIds([
    order.confirmedByUserId,
    order.checkedInByUserId,
    order.completedByUserId,
    order.cancelledByUserId,
    order.noShowByUserId,
    order.paidByUserId,
  ]);

  const episodeId = order.clinicalEpisodeId;
  const auditRows = await prisma.satelliteAuditLog.findMany({
    where: {
      OR: [
        { entityType: "ProcedureOrder", entityId: order.id },
        ...(episodeId
          ? [
              {
                entityType: "ClinicalEpisode" as const,
                entityId: episodeId,
                action: { in: ["package_assign", "package_assign_failed"] },
              },
            ]
          : []),
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 120,
  });

  const auditUserMap = await usersByIds(auditRows.map((row) => row.userId));

  let assignOutcome: ProcedureOrderTrace["assignOutcome"] = null;
  const packageAssigns = auditRows.filter(
    (row) => row.entityType === "ClinicalEpisode" && row.action === "package_assign",
  );
  const matchingAssign =
    packageAssigns
      .slice()
      .reverse()
      .find((row) => {
        try {
          const changes = JSON.parse(row.changesJson || "{}") as Record<string, unknown>;
          const misses = parseMisses(changes.misses);
          if (order.assignBatchId && typeof changes.assignBatchId === "string") {
            return changes.assignBatchId === order.assignBatchId;
          }
          if (misses.some((m) => m.procedureCode === order.procedureCode)) return true;
          const placed = Number(changes.placed ?? 0);
          return placed > 0 && order.inPackage;
        } catch {
          return false;
        }
      }) ?? packageAssigns[packageAssigns.length - 1];

  if (matchingAssign) {
    let changes: Record<string, unknown> = {};
    try {
      changes = JSON.parse(matchingAssign.changesJson || "{}") as Record<string, unknown>;
    } catch {
      changes = {};
    }
    const misses = parseMisses(changes.misses).filter(
      (m) => !m.procedureCode || m.procedureCode === order.procedureCode,
    );
    const ymd = order.scheduledAt
      ? new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Baku",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(order.scheduledAt)
      : null;
    const thisYmdMiss =
      ymd != null ? misses.find((m) => m.ymd === ymd) ?? null : null;
    assignOutcome = {
      at: matchingAssign.createdAt.toISOString(),
      actor: actorFromUser(auditUserMap.get(matchingAssign.userId ?? "")),
      placed: typeof changes.placed === "number" ? changes.placed : Number(changes.placed ?? NaN) || null,
      missCount:
        typeof changes.missCount === "number"
          ? changes.missCount
          : Number(changes.missCount ?? NaN) || misses.length || null,
      startHour:
        typeof changes.startHour === "number"
          ? changes.startHour
          : Number(changes.startHour ?? NaN) || null,
      lineCount:
        typeof changes.lineCount === "number"
          ? changes.lineCount
          : Number(changes.lineCount ?? NaN) || null,
      misses,
      thisOrderPlaced: order.status !== "PROPOSED" && Boolean(order.resourceId || order.scheduledAt),
      thisYmdMiss,
    };
  }

  const events: ProcedureOrderTraceEvent[] = [];
  events.push({
    at: order.createdAt.toISOString(),
    kind: "created",
    label: eventLabel("created", null),
    actor: actorFromUser(userMap.get(order.confirmedByUserId ?? "")),
    detail: {
      procedureCode: order.procedureCode,
      assignBatchId: order.assignBatchId,
      inPackage: order.inPackage,
    },
  });
  if (order.confirmedAt) {
    events.push({
      at: order.confirmedAt.toISOString(),
      kind: "confirmed",
      label: eventLabel("confirmed", null),
      actor: actorFromUser(userMap.get(order.confirmedByUserId ?? "")),
      detail: null,
    });
  }
  for (const row of auditRows) {
    let changes: Record<string, unknown> = {};
    try {
      changes = JSON.parse(row.changesJson || "{}") as Record<string, unknown>;
    } catch {
      changes = {};
    }
    if (row.entityType === "ClinicalEpisode" && row.action === "package_assign") {
      // Keep only the assign that drove this order's outcome (avoid episode noise).
      if (!matchingAssign || row.id !== matchingAssign.id) continue;
    }
    if (row.entityType === "ClinicalEpisode" && row.action === "package_assign_failed") {
      const misses = parseMisses(changes.misses);
      if (
        order.procedureCode &&
        misses.length > 0 &&
        !misses.some((m) => m.procedureCode === order.procedureCode)
      ) {
        continue;
      }
    }
    if (row.entityType === "ProcedureOrder" && row.action === "roster_reseat") {
      events.push({
        at: row.createdAt.toISOString(),
        kind: changes.miss ? "roster_reseat_miss" : "roster_reseat",
        label: eventLabel(changes.miss ? "roster_reseat_miss" : "roster_reseat", changes),
        actor: actorFromUser(auditUserMap.get(row.userId ?? "")),
        detail: changes,
      });
      continue;
    }
    events.push({
      at: row.createdAt.toISOString(),
      kind: row.action,
      label: eventLabel(row.action, changes),
      actor: actorFromUser(auditUserMap.get(row.userId ?? "")),
      detail: changes,
    });
  }
  if (order.checkedInAt) {
    events.push({
      at: order.checkedInAt.toISOString(),
      kind: "checked_in",
      label: eventLabel("checked_in", null),
      actor: actorFromUser(userMap.get(order.checkedInByUserId ?? "")),
      detail: { channel: order.checkInChannel },
    });
  }
  if (order.completedAt) {
    events.push({
      at: order.completedAt.toISOString(),
      kind: "completed",
      label: eventLabel("completed", null),
      actor: actorFromUser(userMap.get(order.completedByUserId ?? "")),
      detail: null,
    });
  }
  if (order.cancelledAt) {
    events.push({
      at: order.cancelledAt.toISOString(),
      kind: "cancelled",
      label: eventLabel("cancelled", null),
      actor: actorFromUser(userMap.get(order.cancelledByUserId ?? "")),
      detail: { reason: order.cancelReason },
    });
  }
  if (order.noShowAt) {
    events.push({
      at: order.noShowAt.toISOString(),
      kind: "no_show",
      label: eventLabel("no_show", null),
      actor: actorFromUser(userMap.get(order.noShowByUserId ?? "")),
      detail: null,
    });
  }
  if (order.paidAt) {
    events.push({
      at: order.paidAt.toISOString(),
      kind: "paid",
      label: eventLabel("paid", null),
      actor: actorFromUser(userMap.get(order.paidByUserId ?? "")),
      detail: null,
    });
  }

  events.sort((a, b) => a.at.localeCompare(b.at));

  return {
    orderId: order.id,
    provenance: {
      createdAt: order.createdAt.toISOString(),
      confirmedAt: order.confirmedAt?.toISOString() ?? null,
      confirmedBy: actorFromUser(userMap.get(order.confirmedByUserId ?? "")),
      prescribedBy: order.prescribedByPractitioner
        ? {
            id: order.prescribedByPractitioner.id,
            fullName: order.prescribedByPractitioner.fullName,
            code: order.prescribedByPractitioner.code,
          }
        : null,
      source: order.inPackage ? "package" : order.amountNet && Number(order.amountNet) > 0 ? "paid_extra" : "unknown",
      inPackage: order.inPackage,
      packageQuotaCode: order.packageQuotaCode,
      assignBatchId: order.assignBatchId,
      batchSiblingCount,
      batchIndex,
    },
    seating: {
      cabinCode,
      cabinName,
      staffName,
      staffAssigned,
      preferredPractitionerName: order.preferredPractitioner?.fullName ?? null,
      seatTone,
    },
    assignOutcome,
    lifecycle: {
      status: order.status,
      checkedInAt: order.checkedInAt?.toISOString() ?? null,
      checkedInBy: actorFromUser(userMap.get(order.checkedInByUserId ?? "")),
      completedAt: order.completedAt?.toISOString() ?? null,
      completedBy: actorFromUser(userMap.get(order.completedByUserId ?? "")),
      cancelledAt: order.cancelledAt?.toISOString() ?? null,
      cancelledBy: actorFromUser(userMap.get(order.cancelledByUserId ?? "")),
      cancelReason: order.cancelReason,
      noShowAt: order.noShowAt?.toISOString() ?? null,
      noShowBy: actorFromUser(userMap.get(order.noShowByUserId ?? "")),
      paidAt: order.paidAt?.toISOString() ?? null,
      paidBy: actorFromUser(userMap.get(order.paidByUserId ?? "")),
    },
    events,
  };
}
